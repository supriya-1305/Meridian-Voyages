import express from 'express';
import type { Request, Response } from 'express';
import fs from 'node:fs';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';

const PORT = Number(process.env.PORT || 3000);
const ROOT_DIR = process.cwd();
const PYTHON_DIR = path.join(ROOT_DIR, 'python_project');
const PYTHON_SCRIPT_PATH = path.join(PYTHON_DIR, 'travel_agency_manager.py');
const DB_PATH = path.join(PYTHON_DIR, 'travel_agency.db');

if (!fs.existsSync(PYTHON_DIR)) {
  fs.mkdirSync(PYTHON_DIR, { recursive: true });
}

const db = new DatabaseSync(DB_PATH);
db.exec('PRAGMA foreign_keys = ON;');

function ensureSchemaAndSeed(): void {
  db.exec(`
    CREATE TABLE IF NOT EXISTS packages (
      package_id    INTEGER PRIMARY KEY AUTOINCREMENT,
      dest_name     TEXT NOT NULL UNIQUE,
      days_nights   TEXT NOT NULL,
      base_price_pp REAL NOT NULL CHECK(base_price_pp > 0),
      highlights    TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS customers (
      cust_id     INTEGER PRIMARY KEY AUTOINCREMENT,
      name        TEXT NOT NULL,
      phone       TEXT NOT NULL,
      email       TEXT NOT NULL UNIQUE,
      passport_no TEXT NOT NULL UNIQUE
    );

    CREATE TABLE IF NOT EXISTS bookings (
      booking_id      INTEGER PRIMARY KEY AUTOINCREMENT,
      package_id      INTEGER NOT NULL,
      cust_id         INTEGER NOT NULL,
      travel_date     TEXT NOT NULL,
      adults          INTEGER NOT NULL CHECK(adults >= 1),
      children        INTEGER NOT NULL CHECK(children >= 0),
      total_fare      REAL NOT NULL CHECK(total_fare >= 0),
      advance_paid    REAL NOT NULL CHECK(advance_paid >= 0),
      balance         REAL NOT NULL,
      status          TEXT NOT NULL,
      hotel_rating    TEXT NOT NULL DEFAULT '4-Star Deluxe',
      flight_included INTEGER NOT NULL DEFAULT 0,
      visa_assistance INTEGER NOT NULL DEFAULT 0,
      FOREIGN KEY (package_id) REFERENCES packages(package_id) ON DELETE RESTRICT,
      FOREIGN KEY (cust_id)    REFERENCES customers(cust_id) ON DELETE RESTRICT
    );
  `);

  const pkgCountRow = db.prepare('SELECT COUNT(*) AS cnt FROM packages').get() as { cnt: number };
  if (pkgCountRow.cnt === 0) {
    const insertPkg = db.prepare(
      'INSERT INTO packages (dest_name, days_nights, base_price_pp, highlights) VALUES (?, ?, ?, ?)'
    );
    const seedPackages: Array<[string, string, number, string]> = [
      ['Kerala Backwaters & Munnar', '5 Days / 4 Nights', 18500, 'Alleppey houseboat stay, Munnar tea estates, Kathakali cultural show'],
      ['Kashmir Alpine Valley', '6 Days / 5 Nights', 24000, 'Dal Lake shikara ride, Gulmarg gondola, Pahalgam river valley'],
      ['Rajasthan Royal Heritage', '7 Days / 6 Nights', 26500, 'Jaipur Amber Fort, Udaipur Lake Pichola, Jaisalmer desert camp'],
      ['Goa Coastal Retreat', '4 Days / 3 Nights', 14000, 'North & South Goa beaches, Dudhsagar falls, sunset river cruise'],
      ['Singapore & Sentosa Explorer', '5 Days / 4 Nights', 46000, 'Marina Bay Sands skydeck, Universal Studios, Gardens by the Bay'],
      ['Bali Island Escape', '6 Days / 5 Nights', 42000, 'Ubud rice terraces, Tanah Lot temple, Nusa Penida island tour'],
    ];
    for (const row of seedPackages) {
      insertPkg.run(...row);
    }
  }

  const custCountRow = db.prepare('SELECT COUNT(*) AS cnt FROM customers').get() as { cnt: number };
  if (custCountRow.cnt === 0) {
    const insertCust = db.prepare(
      'INSERT INTO customers (name, phone, email, passport_no) VALUES (?, ?, ?, ?)'
    );
    const seedCustomers: Array<[string, string, string, string]> = [
      ['Ananya Sharma', '+91 9845011223', 'ananya.sharma@example.com', 'P4829104'],
      ['Vikramaditya Rao', '+91 9900234567', 'vikram.rao@example.com', 'N7310492'],
      ['Meera Nair', '+91 9741558899', 'meera.nair@example.com', 'L9042188'],
      ['Rohan Deshmukh', '+91 9880445566', 'rohan.d@example.com', 'K5518290'],
    ];
    for (const row of seedCustomers) {
      insertCust.run(...row);
    }
  }

  const bkgCountRow = db.prepare('SELECT COUNT(*) AS cnt FROM bookings').get() as { cnt: number };
  if (bkgCountRow.cnt === 0) {
    const insertBkg = db.prepare(
      `INSERT INTO bookings (
        package_id, cust_id, travel_date, adults, children,
        total_fare, advance_paid, balance, status,
        hotel_rating, flight_included, visa_assistance
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    );
    const seedBookings: Array<[number, number, string, number, number, number, number, number, string, string, number, number]> = [
      [1, 1, '2026-12-15', 2, 1, 79511.25, 40000, 39511.25, 'Partial Paid', '4-Star Deluxe', 1, 0],
      [5, 2, '2027-01-10', 2, 0, 179760, 179760, 0, 'Confirmed', '5-Star Luxury', 1, 1],
      [4, 3, '2026-12-22', 4, 2, 80010, 25000, 55010, 'Partial Paid', '3-Star Standard', 0, 0],
    ];
    for (const row of seedBookings) {
      insertBkg.run(...row);
    }
  }
}

ensureSchemaAndSeed();

const EMAIL_REGEX = /^[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}$/;
const PHONE_REGEX = /^\+?[0-9\s\-]{10,15}$/;
const PASSPORT_REGEX = /^[A-Z0-9]{6,12}$/;
const DATE_REGEX = /^\d{4}-\d{2}-\d{2}$/;

const HOTEL_MULTIPLIERS: Record<string, number> = {
  '3-Star Standard': 1.0,
  '4-Star Deluxe': 1.25,
  '5-Star Luxury': 1.6,
};

function computeFare(
  basePricePp: number,
  hotelRating: string,
  adults: number,
  children: number,
  flightIncluded: boolean,
  visaAssistance: boolean
): number {
  const mult = HOTEL_MULTIPLIERS[hotelRating] ?? 1.0;
  const adjustedPp = basePricePp * mult;
  const adultCost = adjustedPp * adults;
  const childCost = adjustedPp * 0.7 * children;
  const pax = adults + children;
  const flightCost = flightIncluded ? 8500 * pax : 0;
  const visaCost = visaAssistance ? 3500 * pax : 0;
  const subtotal = adultCost + childCost + flightCost + visaCost;
  const gst = subtotal * 0.05;
  return Math.round((subtotal + gst) * 100) / 100;
}

function mapSqliteError(err: unknown, fallback: string): { status: number; message: string } {
  const msg = err instanceof Error ? err.message : String(err);
  if (msg.includes('UNIQUE constraint failed')) {
    return { status: 409, message: 'A record with the same unique identifier (destination, email, or passport) already exists.' };
  }
  if (msg.includes('FOREIGN KEY constraint failed')) {
    return { status: 409, message: 'Cannot delete this record because it is referenced by existing bookings.' };
  }
  return { status: 500, message: `${fallback}: ${msg}` };
}

async function startServer(): Promise<void> {
  const app = express();
  app.use(express.json());

  // -------------------- Packages Routes --------------------
  app.get('/api/packages', (_req: Request, res: Response) => {
    const rows = db
      .prepare('SELECT package_id, dest_name, days_nights, base_price_pp, highlights FROM packages ORDER BY dest_name ASC')
      .all();
    res.json(rows);
  });

  app.post('/api/packages', (req: Request, res: Response) => {
    const { dest_name, days_nights, base_price_pp, highlights } = req.body ?? {};
    if (!dest_name?.trim() || !days_nights?.trim() || !highlights?.trim()) {
      res.status(400).json({ error: 'Destination, duration, and highlights are required.' });
      return;
    }
    const price = Number(base_price_pp);
    if (!Number.isFinite(price) || price <= 0) {
      res.status(400).json({ error: 'Base price per person must be a positive number.' });
      return;
    }
    try {
      const result = db
        .prepare('INSERT INTO packages (dest_name, days_nights, base_price_pp, highlights) VALUES (?, ?, ?, ?)')
        .run(dest_name.trim(), days_nights.trim(), Math.round(price * 100) / 100, highlights.trim());
      const created = db.prepare('SELECT * FROM packages WHERE package_id = ?').get(result.lastInsertRowid);
      res.status(201).json(created);
    } catch (err) {
      const mapped = mapSqliteError(err, 'Failed to create package');
      res.status(mapped.status).json({ error: mapped.message });
    }
  });

  app.put('/api/packages/:id', (req: Request, res: Response) => {
    const packageId = Number(req.params.id);
    if (!Number.isInteger(packageId) || packageId <= 0) {
      res.status(400).json({ error: 'Invalid package ID.' });
      return;
    }
    const { dest_name, days_nights, base_price_pp, highlights } = req.body ?? {};
    if (!dest_name?.trim() || !days_nights?.trim() || !highlights?.trim()) {
      res.status(400).json({ error: 'Destination, duration, and highlights are required.' });
      return;
    }
    const price = Number(base_price_pp);
    if (!Number.isFinite(price) || price <= 0) {
      res.status(400).json({ error: 'Base price per person must be a positive number.' });
      return;
    }
    try {
      const info = db
        .prepare('UPDATE packages SET dest_name = ?, days_nights = ?, base_price_pp = ?, highlights = ? WHERE package_id = ?')
        .run(dest_name.trim(), days_nights.trim(), Math.round(price * 100) / 100, highlights.trim(), packageId);
      if (info.changes === 0) {
        res.status(404).json({ error: 'Package not found.' });
        return;
      }
      const updated = db.prepare('SELECT * FROM packages WHERE package_id = ?').get(packageId);
      res.json(updated);
    } catch (err) {
      const mapped = mapSqliteError(err, 'Failed to update package');
      res.status(mapped.status).json({ error: mapped.message });
    }
  });

  app.delete('/api/packages/:id', (req: Request, res: Response) => {
    const packageId = Number(req.params.id);
    if (!Number.isInteger(packageId) || packageId <= 0) {
      res.status(400).json({ error: 'Invalid package ID.' });
      return;
    }
    try {
      const info = db.prepare('DELETE FROM packages WHERE package_id = ?').run(packageId);
      if (info.changes === 0) {
        res.status(404).json({ error: 'Package not found.' });
        return;
      }
      res.json({ deleted: true, package_id: packageId });
    } catch (err) {
      const mapped = mapSqliteError(err, 'Failed to delete package');
      res.status(mapped.status).json({ error: mapped.message });
    }
  });

  // -------------------- Customers Routes --------------------
  app.get('/api/customers', (_req: Request, res: Response) => {
    const rows = db
      .prepare('SELECT cust_id, name, phone, email, passport_no FROM customers ORDER BY cust_id DESC')
      .all();
    res.json(rows);
  });

  app.post('/api/customers', (req: Request, res: Response) => {
    const { name, phone, email, passport_no } = req.body ?? {};
    const cleanName = String(name ?? '').trim();
    const cleanPhone = String(phone ?? '').trim();
    const cleanEmail = String(email ?? '').trim().toLowerCase();
    const cleanPassport = String(passport_no ?? '').trim().toUpperCase();

    if (cleanName.length < 2) {
      res.status(400).json({ error: 'Customer name must be at least 2 characters.' });
      return;
    }
    const digitCount = cleanPhone.replace(/\D/g, '').length;
    if (!PHONE_REGEX.test(cleanPhone) || digitCount < 10) {
      res.status(400).json({ error: 'Invalid phone number. Provide 10-15 digits.' });
      return;
    }
    if (!EMAIL_REGEX.test(cleanEmail)) {
      res.status(400).json({ error: 'Invalid email address format.' });
      return;
    }
    if (!PASSPORT_REGEX.test(cleanPassport)) {
      res.status(400).json({ error: 'Invalid passport number (6-12 uppercase alphanumeric characters).' });
      return;
    }

    try {
      const result = db
        .prepare('INSERT INTO customers (name, phone, email, passport_no) VALUES (?, ?, ?, ?)')
        .run(cleanName, cleanPhone, cleanEmail, cleanPassport);
      const created = db.prepare('SELECT * FROM customers WHERE cust_id = ?').get(result.lastInsertRowid);
      res.status(201).json(created);
    } catch (err) {
      const mapped = mapSqliteError(err, 'Failed to create customer');
      res.status(mapped.status).json({ error: mapped.message });
    }
  });

  app.put('/api/customers/:id', (req: Request, res: Response) => {
    const custId = Number(req.params.id);
    if (!Number.isInteger(custId) || custId <= 0) {
      res.status(400).json({ error: 'Invalid customer ID.' });
      return;
    }
    const { name, phone, email, passport_no } = req.body ?? {};
    const cleanName = String(name ?? '').trim();
    const cleanPhone = String(phone ?? '').trim();
    const cleanEmail = String(email ?? '').trim().toLowerCase();
    const cleanPassport = String(passport_no ?? '').trim().toUpperCase();

    if (cleanName.length < 2) {
      res.status(400).json({ error: 'Customer name must be at least 2 characters.' });
      return;
    }
    if (!PHONE_REGEX.test(cleanPhone) || cleanPhone.replace(/\D/g, '').length < 10) {
      res.status(400).json({ error: 'Invalid phone number. Provide 10-15 digits.' });
      return;
    }
    if (!EMAIL_REGEX.test(cleanEmail)) {
      res.status(400).json({ error: 'Invalid email address format.' });
      return;
    }
    if (!PASSPORT_REGEX.test(cleanPassport)) {
      res.status(400).json({ error: 'Invalid passport number (6-12 uppercase alphanumeric characters).' });
      return;
    }

    try {
      const info = db
        .prepare('UPDATE customers SET name = ?, phone = ?, email = ?, passport_no = ? WHERE cust_id = ?')
        .run(cleanName, cleanPhone, cleanEmail, cleanPassport, custId);
      if (info.changes === 0) {
        res.status(404).json({ error: 'Customer not found.' });
        return;
      }
      const updated = db.prepare('SELECT * FROM customers WHERE cust_id = ?').get(custId);
      res.json(updated);
    } catch (err) {
      const mapped = mapSqliteError(err, 'Failed to update customer');
      res.status(mapped.status).json({ error: mapped.message });
    }
  });

  app.delete('/api/customers/:id', (req: Request, res: Response) => {
    const custId = Number(req.params.id);
    if (!Number.isInteger(custId) || custId <= 0) {
      res.status(400).json({ error: 'Invalid customer ID.' });
      return;
    }
    try {
      const info = db.prepare('DELETE FROM customers WHERE cust_id = ?').run(custId);
      if (info.changes === 0) {
        res.status(404).json({ error: 'Customer not found.' });
        return;
      }
      res.json({ deleted: true, cust_id: custId });
    } catch (err) {
      const mapped = mapSqliteError(err, 'Failed to delete customer');
      res.status(mapped.status).json({ error: mapped.message });
    }
  });

  // -------------------- Bookings Routes --------------------
  app.get('/api/bookings', (req: Request, res: Response) => {
    const search = String(req.query.search ?? '').trim();
    const status = String(req.query.status ?? 'All').trim();

    let sql = `
      SELECT
        b.booking_id,
        b.package_id,
        p.dest_name,
        p.days_nights,
        p.base_price_pp,
        p.highlights,
        b.cust_id,
        c.name AS customer_name,
        c.phone AS customer_phone,
        c.email AS customer_email,
        c.passport_no,
        b.travel_date,
        b.adults,
        b.children,
        b.total_fare,
        b.advance_paid,
        b.balance,
        b.status,
        b.hotel_rating,
        b.flight_included,
        b.visa_assistance
      FROM bookings b
      INNER JOIN packages p ON b.package_id = p.package_id
      INNER JOIN customers c ON b.cust_id = c.cust_id
      WHERE 1 = 1
    `;
    const params: Array<string | number> = [];

    if (search) {
      const like = `%${search}%`;
      sql += ' AND (p.dest_name LIKE ? OR c.name LIKE ? OR c.passport_no LIKE ? OR CAST(b.booking_id AS TEXT) LIKE ?)';
      params.push(like, like, like, like);
    }
    if (status && status !== 'All') {
      sql += ' AND b.status = ?';
      params.push(status);
    }
    sql += ' ORDER BY b.booking_id DESC';

    const rows = db.prepare(sql).all(...params);
    res.json(rows);
  });

  app.post('/api/bookings', (req: Request, res: Response) => {
    const {
      package_id,
      cust_id,
      travel_date,
      adults,
      children,
      advance_paid,
      status,
      hotel_rating,
      flight_included,
      visa_assistance,
    } = req.body ?? {};

    const pkgId = Number(package_id);
    const custId = Number(cust_id);
    const numAdults = Number(adults);
    const numChildren = Number(children ?? 0);
    const adv = Math.round(Number(advance_paid ?? 0) * 100) / 100;
    const cleanDate = String(travel_date ?? '').trim();
    const cleanHotel = String(hotel_rating ?? '4-Star Deluxe');
    const hasFlight = Boolean(flight_included);
    const hasVisa = Boolean(visa_assistance);

    if (!Number.isInteger(pkgId) || !Number.isInteger(custId)) {
      res.status(400).json({ error: 'Valid package and customer selections are required.' });
      return;
    }
    if (!DATE_REGEX.test(cleanDate) || Number.isNaN(Date.parse(cleanDate))) {
      res.status(400).json({ error: 'Valid travel date in YYYY-MM-DD format is required.' });
      return;
    }
    if (!Number.isInteger(numAdults) || numAdults < 1 || !Number.isInteger(numChildren) || numChildren < 0) {
      res.status(400).json({ error: 'Adults must be >= 1 and children must be >= 0.' });
      return;
    }
    if (!Number.isFinite(adv) || adv < 0) {
      res.status(400).json({ error: 'Advance paid must be a non-negative amount.' });
      return;
    }

    const pkg = db.prepare('SELECT base_price_pp FROM packages WHERE package_id = ?').get(pkgId) as
      | { base_price_pp: number }
      | undefined;
    if (!pkg) {
      res.status(404).json({ error: 'Selected package does not exist.' });
      return;
    }

    const totalFare = computeFare(pkg.base_price_pp, cleanHotel, numAdults, numChildren, hasFlight, hasVisa);
    if (adv > totalFare) {
      res.status(400).json({ error: 'Advance paid cannot exceed total calculated fare.' });
      return;
    }
    const balance = Math.round((totalFare - adv) * 100) / 100;
    let finalStatus = String(status ?? 'Partial Paid');
    if (balance === 0 && finalStatus === 'Partial Paid') {
      finalStatus = 'Confirmed';
    }

    try {
      const result = db
        .prepare(
          `INSERT INTO bookings (
            package_id, cust_id, travel_date, adults, children,
            total_fare, advance_paid, balance, status,
            hotel_rating, flight_included, visa_assistance
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
        )
        .run(
          pkgId,
          custId,
          cleanDate,
          numAdults,
          numChildren,
          totalFare,
          adv,
          balance,
          finalStatus,
          cleanHotel,
          hasFlight ? 1 : 0,
          hasVisa ? 1 : 0
        );
      res.status(201).json({ booking_id: result.lastInsertRowid, total_fare: totalFare, balance });
    } catch (err) {
      const mapped = mapSqliteError(err, 'Failed to create booking');
      res.status(mapped.status).json({ error: mapped.message });
    }
  });

  app.put('/api/bookings/:id', (req: Request, res: Response) => {
    const bookingId = Number(req.params.id);
    if (!Number.isInteger(bookingId) || bookingId <= 0) {
      res.status(400).json({ error: 'Invalid booking ID.' });
      return;
    }

    const {
      package_id,
      cust_id,
      travel_date,
      adults,
      children,
      advance_paid,
      status,
      hotel_rating,
      flight_included,
      visa_assistance,
    } = req.body ?? {};

    const pkgId = Number(package_id);
    const custId = Number(cust_id);
    const numAdults = Number(adults);
    const numChildren = Number(children ?? 0);
    const adv = Math.round(Number(advance_paid ?? 0) * 100) / 100;
    const cleanDate = String(travel_date ?? '').trim();
    const cleanHotel = String(hotel_rating ?? '4-Star Deluxe');
    const hasFlight = Boolean(flight_included);
    const hasVisa = Boolean(visa_assistance);

    if (!DATE_REGEX.test(cleanDate) || Number.isNaN(Date.parse(cleanDate))) {
      res.status(400).json({ error: 'Valid travel date in YYYY-MM-DD format is required.' });
      return;
    }
    if (!Number.isInteger(numAdults) || numAdults < 1 || !Number.isInteger(numChildren) || numChildren < 0) {
      res.status(400).json({ error: 'Adults must be >= 1 and children must be >= 0.' });
      return;
    }
    if (!Number.isFinite(adv) || adv < 0) {
      res.status(400).json({ error: 'Advance paid must be a non-negative amount.' });
      return;
    }

    const pkg = db.prepare('SELECT base_price_pp FROM packages WHERE package_id = ?').get(pkgId) as
      | { base_price_pp: number }
      | undefined;
    if (!pkg) {
      res.status(404).json({ error: 'Selected package does not exist.' });
      return;
    }

    const totalFare = computeFare(pkg.base_price_pp, cleanHotel, numAdults, numChildren, hasFlight, hasVisa);
    if (adv > totalFare) {
      res.status(400).json({ error: 'Advance paid cannot exceed total calculated fare.' });
      return;
    }
    const balance = Math.round((totalFare - adv) * 100) / 100;
    let finalStatus = String(status ?? 'Partial Paid');
    if (balance === 0 && finalStatus === 'Partial Paid') {
      finalStatus = 'Confirmed';
    }

    try {
      const info = db
        .prepare(
          `UPDATE bookings
           SET package_id = ?, cust_id = ?, travel_date = ?, adults = ?, children = ?,
               total_fare = ?, advance_paid = ?, balance = ?, status = ?,
               hotel_rating = ?, flight_included = ?, visa_assistance = ?
           WHERE booking_id = ?`
        )
        .run(
          pkgId,
          custId,
          cleanDate,
          numAdults,
          numChildren,
          totalFare,
          adv,
          balance,
          finalStatus,
          cleanHotel,
          hasFlight ? 1 : 0,
          hasVisa ? 1 : 0,
          bookingId
        );
      if (info.changes === 0) {
        res.status(404).json({ error: 'Booking not found.' });
        return;
      }
      res.json({ booking_id: bookingId, total_fare: totalFare, balance });
    } catch (err) {
      const mapped = mapSqliteError(err, 'Failed to update booking');
      res.status(mapped.status).json({ error: mapped.message });
    }
  });

  app.delete('/api/bookings/:id', (req: Request, res: Response) => {
    const bookingId = Number(req.params.id);
    if (!Number.isInteger(bookingId) || bookingId <= 0) {
      res.status(400).json({ error: 'Invalid booking ID.' });
      return;
    }
    try {
      const info = db.prepare('DELETE FROM bookings WHERE booking_id = ?').run(bookingId);
      if (info.changes === 0) {
        res.status(404).json({ error: 'Booking not found.' });
        return;
      }
      res.json({ deleted: true, booking_id: bookingId });
    } catch (err) {
      const mapped = mapSqliteError(err, 'Failed to delete booking');
      res.status(mapped.status).json({ error: mapped.message });
    }
  });

  // -------------------- Deliverables Routes --------------------
  app.get('/api/deliverables/info', (_req: Request, res: Response) => {
    const sourceCode = fs.existsSync(PYTHON_SCRIPT_PATH)
      ? fs.readFileSync(PYTHON_SCRIPT_PATH, 'utf-8')
      : '';
    const schemaRows = db
      .prepare("SELECT name, sql FROM sqlite_master WHERE type = 'table' AND name NOT LIKE 'sqlite_%' ORDER BY name")
      .all();
    const counts = {
      packages: (db.prepare('SELECT COUNT(*) AS c FROM packages').get() as { c: number }).c,
      customers: (db.prepare('SELECT COUNT(*) AS c FROM customers').get() as { c: number }).c,
      bookings: (db.prepare('SELECT COUNT(*) AS c FROM bookings').get() as { c: number }).c,
    };
    const dbBytes = fs.existsSync(DB_PATH) ? fs.statSync(DB_PATH).size : 0;
    res.json({ sourceCode, schema: schemaRows, counts, dbBytes });
  });

  app.get('/api/deliverables/python', (_req: Request, res: Response) => {
    if (!fs.existsSync(PYTHON_SCRIPT_PATH)) {
      res.status(404).json({ error: 'Python source file not found.' });
      return;
    }
    res.download(PYTHON_SCRIPT_PATH, 'travel_agency_manager.py');
  });

  app.get('/api/deliverables/database', (_req: Request, res: Response) => {
    if (!fs.existsSync(DB_PATH)) {
      res.status(404).json({ error: 'SQLite database file not found.' });
      return;
    }
    res.download(DB_PATH, 'travel_agency.db');
  });

  // -------------------- Vite / Static Middleware --------------------
  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.join(ROOT_DIR, 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req: Request, res: Response) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Meridian Voyages server listening on http://localhost:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
