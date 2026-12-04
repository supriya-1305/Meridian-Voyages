"""
================================================================================
Meridian Voyages — Tour Package Booking & Invoice Manager
Standalone Pure-Python Desktop Application (Tkinter + SQLite3)

Student Name : R Supuriya
Reg. No.     : 25PG00185 (Sl. No. 32)
Course       : MCA III Semester (2026-27) — Python Programming Lab
Architecture : Pure Python Standard Library (`tkinter`, `ttk`, `sqlite3`, `re`)
               Zero HTML, CSS, or TypeScript dependencies.

Database Schema (SQLite3 with PRAGMA foreign_keys = ON):
  1. packages(package_id PK, dest_name, days_nights, base_price_pp, highlights)
  2. customers(cust_id PK, name, phone, email, passport_no)
  3. bookings(booking_id PK, package_id FK, cust_id FK, travel_date,
              adults, children, total_fare, advance_paid, balance, status,
              hotel_rating, flight_included, visa_assistance)

Theme Palette (Default: Coral Pink & Teal):
  - Coral Pink Background : #F2A49B / #F6B6AE / #FFF7F6 / #FBE0DD
  - Primary Teal Accent   : #039196 / #027A7E / #027478
  - Includes live Coral / Dark / Light theme switcher in the sidebar.
================================================================================
"""

from __future__ import annotations

import os
import re
import shutil
import sqlite3
import sys
from datetime import datetime

try:
    import tkinter as tk
    from tkinter import filedialog, messagebox, ttk
    TK_AVAILABLE = True
except ImportError:
    tk = None  # type: ignore
    ttk = None  # type: ignore
    messagebox = None  # type: ignore
    filedialog = None  # type: ignore
    TK_AVAILABLE = False


# ------------------------------------------------------------------------------
# Configuration, Pricing Rules & Regex Patterns
# ------------------------------------------------------------------------------
DB_FILE = os.path.join(os.path.dirname(os.path.abspath(__file__)), "travel_agency.db")

HOTEL_TIERS: dict[str, tuple[float, str]] = {
    "3-Star Standard": (1.00, "Standard comfort"),
    "4-Star Deluxe": (1.25, "+25% room upgrade"),
    "5-Star Luxury": (1.60, "+60% resort tier"),
}

FLIGHT_FEE_PER_TRAVELER = 8500.00
VISA_FEE_PER_TRAVELER = 3500.00
CHILD_FARE_RATIO = 0.70
GST_RATE = 0.05

BOOKING_STATUSES = ("Confirmed", "Partial Paid", "Pending", "Cancelled")

# Compiled Regular Expressions for strict input validation
EMAIL_REGEX = re.compile(r"^[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}$")
PHONE_REGEX = re.compile(r"^\+?[0-9\s\-]{10,15}$")
PASSPORT_REGEX = re.compile(r"^[A-Z0-9]{6,12}$")
DATE_REGEX = re.compile(r"^\d{4}-\d{2}-\d{2}$")

# Semantic Theme Palettes matching Coral Pink (#F2A49B) & Teal (#039196) UI
THEMES: dict[str, dict[str, str]] = {
    "coral": {
        "name": "Coral",
        "bg_canvas": "#F2A49B",
        "bg_sidebar": "#F6B6AE",
        "bg_topbar": "#F6B6AE",
        "bg_surface": "#FFF7F6",
        "bg_input": "#FFFFFF",
        "bg_subtle": "#FBE0DD",
        "bg_row_hover": "#FCECE9",
        "bg_row_selected": "#D9F2F3",
        "border_color": "#E08C82",
        "border_subtle": "#F2C5BF",
        "text_primary": "#1E1413",
        "text_secondary": "#543936",
        "text_muted": "#6E4B47",
        "accent": "#039196",
        "accent_hover": "#027A7E",
        "accent_text": "#027478",
        "secondary_btn": "#1E293B",
        "danger_fg": "#B91C1C",
        "success_fg": "#15803D",
        "warning_fg": "#B45309",
    },
    "dark": {
        "name": "Dark",
        "bg_canvas": "#020617",
        "bg_sidebar": "#0F172A",
        "bg_topbar": "#0F172A",
        "bg_surface": "#0F172A",
        "bg_input": "#020617",
        "bg_subtle": "#1E293B",
        "bg_row_hover": "#1E293B",
        "bg_row_selected": "#083344",
        "border_color": "#1E293B",
        "border_subtle": "#1E293B",
        "text_primary": "#F8FAFC",
        "text_secondary": "#CBD5E1",
        "text_muted": "#94A3B8",
        "accent": "#039196",
        "accent_hover": "#04A6AC",
        "accent_text": "#2DD4BF",
        "secondary_btn": "#334155",
        "danger_fg": "#F87171",
        "success_fg": "#34D399",
        "warning_fg": "#FBBF24",
    },
    "light": {
        "name": "Light",
        "bg_canvas": "#F8FAFC",
        "bg_sidebar": "#FFFFFF",
        "bg_topbar": "#FFFFFF",
        "bg_surface": "#FFFFFF",
        "bg_input": "#FFFFFF",
        "bg_subtle": "#F1F5F9",
        "bg_row_hover": "#F8FAFC",
        "bg_row_selected": "#E6F7F7",
        "border_color": "#E2E8F0",
        "border_subtle": "#F1F5F9",
        "text_primary": "#0F172A",
        "text_secondary": "#475569",
        "text_muted": "#64748B",
        "accent": "#039196",
        "accent_hover": "#027A7E",
        "accent_text": "#027478",
        "secondary_btn": "#1E293B",
        "danger_fg": "#B91C1C",
        "success_fg": "#15803D",
        "warning_fg": "#B45309",
    },
}


def format_inr(amount: float) -> str:
    """Formats a numeric amount in Indian Rupee grouping style."""
    negative = amount < 0
    val = abs(amount)
    whole, dec = f"{val:.2f}".split(".")
    if len(whole) > 3:
        last3 = whole[-3:]
        rest = whole[:-3]
        groups = []
        while len(rest) > 2:
            groups.append(rest[-2:])
            rest = rest[:-2]
        if rest:
            groups.append(rest)
        grouped = ",".join(reversed(groups)) + "," + last3
    else:
        grouped = whole
    prefix = "-₹" if negative else "₹"
    return f"{prefix}{grouped}.{dec}"


# ------------------------------------------------------------------------------
# Database Layer (SQLite3 with Parameterized Queries)
# ------------------------------------------------------------------------------
class TravelDatabase:
    """Encapsulates SQLite schema creation, sample seeding, and parameterized CRUD."""

    def __init__(self, db_path: str = DB_FILE):
        self.db_path = db_path
        self.init_schema()
        self.seed_sample_data()

    def _connect(self) -> sqlite3.Connection:
        """Opens a SQLite connection with Foreign Key enforcement enabled."""
        conn = sqlite3.connect(self.db_path)
        conn.row_factory = sqlite3.Row
        conn.execute("PRAGMA foreign_keys = ON;")
        return conn

    def init_schema(self) -> None:
        """Creates normalized packages, customers, and bookings tables."""
        with self._connect() as conn:
            conn.execute("""
                CREATE TABLE IF NOT EXISTS packages (
                    package_id    INTEGER PRIMARY KEY AUTOINCREMENT,
                    dest_name     TEXT NOT NULL UNIQUE,
                    days_nights   TEXT NOT NULL,
                    base_price_pp REAL NOT NULL CHECK(base_price_pp > 0),
                    highlights    TEXT NOT NULL
                );
            """)

            conn.execute("""
                CREATE TABLE IF NOT EXISTS customers (
                    cust_id     INTEGER PRIMARY KEY AUTOINCREMENT,
                    name        TEXT NOT NULL,
                    phone       TEXT NOT NULL,
                    email       TEXT NOT NULL UNIQUE,
                    passport_no TEXT NOT NULL UNIQUE
                );
            """)

            conn.execute("""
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
            """)
            conn.commit()

    def seed_sample_data(self) -> None:
        """Populates starter rows only when tables are empty."""
        with self._connect() as conn:
            if conn.execute("SELECT COUNT(*) FROM packages").fetchone()[0] == 0:
                sample_packages = [
                    ("Kerala Backwaters & Munnar", "5 Days / 4 Nights", 18500.0,
                     "Alleppey houseboat stay, Munnar tea estates, Kathakali cultural show"),
                    ("Kashmir Alpine Valley", "6 Days / 5 Nights", 24000.0,
                     "Dal Lake shikara ride, Gulmarg gondola, Pahalgam river valley"),
                    ("Rajasthan Royal Heritage", "7 Days / 6 Nights", 26500.0,
                     "Jaipur Amber Fort, Udaipur Lake Pichola, Jaisalmer desert camp"),
                    ("Goa Coastal Retreat", "4 Days / 3 Nights", 14000.0,
                     "North & South Goa beaches, Dudhsagar falls, sunset river cruise"),
                    ("Singapore & Sentosa Explorer", "5 Days / 4 Nights", 46000.0,
                     "Marina Bay Sands skydeck, Universal Studios, Gardens by the Bay"),
                    ("Bali Island Escape", "6 Days / 5 Nights", 42000.0,
                     "Ubud rice terraces, Tanah Lot temple, Nusa Penida island tour"),
                ]
                conn.executemany(
                    "INSERT INTO packages (dest_name, days_nights, base_price_pp, highlights) VALUES (?, ?, ?, ?)",
                    sample_packages,
                )

            if conn.execute("SELECT COUNT(*) FROM customers").fetchone()[0] == 0:
                sample_customers = [
                    ("Ananya Sharma", "+91 9845011223", "ananya.sharma@example.com", "P4829104"),
                    ("Vikramaditya Rao", "+91 9900234567", "vikram.rao@example.com", "N7310492"),
                    ("Meera Nair", "+91 9741558899", "meera.nair@example.com", "L9042188"),
                    ("Rohan Deshmukh", "+91 9880445566", "rohan.d@example.com", "K5518290"),
                ]
                conn.executemany(
                    "INSERT INTO customers (name, phone, email, passport_no) VALUES (?, ?, ?, ?)",
                    sample_customers,
                )

            if conn.execute("SELECT COUNT(*) FROM bookings").fetchone()[0] == 0:
                sample_bookings = [
                    (1, 1, "2026-12-15", 2, 1, 79511.25, 40000.00, 39511.25, "Partial Paid", "4-Star Deluxe", 1, 0),
                    (5, 2, "2027-01-10", 2, 0, 179760.00, 179760.00, 0.00, "Confirmed", "5-Star Luxury", 1, 1),
                    (4, 3, "2026-12-22", 4, 2, 80010.00, 25000.00, 55010.00, "Partial Paid", "3-Star Standard", 0, 0),
                ]
                conn.executemany(
                    """
                    INSERT INTO bookings (
                        package_id, cust_id, travel_date, adults, children,
                        total_fare, advance_paid, balance, status,
                        hotel_rating, flight_included, visa_assistance
                    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
                    """,
                    sample_bookings,
                )
            conn.commit()

    # -------------------- Packages CRUD --------------------
    def get_all_packages(self) -> list[sqlite3.Row]:
        with self._connect() as conn:
            return conn.execute(
                "SELECT package_id, dest_name, days_nights, base_price_pp, highlights FROM packages ORDER BY dest_name ASC"
            ).fetchall()

    def create_package(self, dest_name: str, days_nights: str, base_price_pp: float, highlights: str) -> int:
        with self._connect() as conn:
            cur = conn.execute(
                "INSERT INTO packages (dest_name, days_nights, base_price_pp, highlights) VALUES (?, ?, ?, ?)",
                (dest_name.strip(), days_nights.strip(), round(base_price_pp, 2), highlights.strip()),
            )
            conn.commit()
            return cur.lastrowid

    def update_package(self, package_id: int, dest_name: str, days_nights: str, base_price_pp: float, highlights: str) -> None:
        with self._connect() as conn:
            conn.execute(
                """
                UPDATE packages
                SET dest_name = ?, days_nights = ?, base_price_pp = ?, highlights = ?
                WHERE package_id = ?
                """,
                (dest_name.strip(), days_nights.strip(), round(base_price_pp, 2), highlights.strip(), package_id),
            )
            conn.commit()

    def delete_package(self, package_id: int) -> None:
        with self._connect() as conn:
            conn.execute("DELETE FROM packages WHERE package_id = ?", (package_id,))
            conn.commit()

    # -------------------- Customers CRUD --------------------
    def get_all_customers(self) -> list[sqlite3.Row]:
        with self._connect() as conn:
            return conn.execute(
                "SELECT cust_id, name, phone, email, passport_no FROM customers ORDER BY cust_id DESC"
            ).fetchall()

    def create_customer(self, name: str, phone: str, email: str, passport_no: str) -> int:
        with self._connect() as conn:
            cur = conn.execute(
                "INSERT INTO customers (name, phone, email, passport_no) VALUES (?, ?, ?, ?)",
                (name.strip(), phone.strip(), email.strip().lower(), passport_no.strip().upper()),
            )
            conn.commit()
            return cur.lastrowid

    def update_customer(self, cust_id: int, name: str, phone: str, email: str, passport_no: str) -> None:
        with self._connect() as conn:
            conn.execute(
                """
                UPDATE customers
                SET name = ?, phone = ?, email = ?, passport_no = ?
                WHERE cust_id = ?
                """,
                (name.strip(), phone.strip(), email.strip().lower(), passport_no.strip().upper(), cust_id),
            )
            conn.commit()

    def delete_customer(self, cust_id: int) -> None:
        with self._connect() as conn:
            conn.execute("DELETE FROM customers WHERE cust_id = ?", (cust_id,))
            conn.commit()

    # -------------------- Bookings CRUD --------------------
    def get_all_bookings(self, search_term: str = "", status_filter: str = "All") -> list[sqlite3.Row]:
        query = """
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
        """
        params: list = []

        if search_term.strip():
            like = f"%{search_term.strip()}%"
            query += (
                " AND (p.dest_name LIKE ? OR c.name LIKE ? OR c.passport_no LIKE ? OR CAST(b.booking_id AS TEXT) LIKE ?)"
            )
            params.extend([like, like, like, like])

        if status_filter and status_filter != "All":
            query += " AND b.status = ?"
            params.append(status_filter)

        query += " ORDER BY b.booking_id DESC"

        with self._connect() as conn:
            return conn.execute(query, params).fetchall()

    def create_booking(
        self,
        package_id: int,
        cust_id: int,
        travel_date: str,
        adults: int,
        children: int,
        total_fare: float,
        advance_paid: float,
        balance: float,
        status: str,
        hotel_rating: str,
        flight_included: int,
        visa_assistance: int,
    ) -> int:
        with self._connect() as conn:
            cur = conn.execute(
                """
                INSERT INTO bookings (
                    package_id, cust_id, travel_date, adults, children,
                    total_fare, advance_paid, balance, status,
                    hotel_rating, flight_included, visa_assistance
                ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
                """,
                (
                    package_id, cust_id, travel_date.strip(), adults, children,
                    total_fare, advance_paid, balance, status,
                    hotel_rating, flight_included, visa_assistance,
                ),
            )
            conn.commit()
            return cur.lastrowid

    def update_booking(
        self,
        booking_id: int,
        package_id: int,
        cust_id: int,
        travel_date: str,
        adults: int,
        children: int,
        total_fare: float,
        advance_paid: float,
        balance: float,
        status: str,
        hotel_rating: str,
        flight_included: int,
        visa_assistance: int,
    ) -> None:
        with self._connect() as conn:
            conn.execute(
                """
                UPDATE bookings
                SET package_id = ?, cust_id = ?, travel_date = ?, adults = ?, children = ?,
                    total_fare = ?, advance_paid = ?, balance = ?, status = ?,
                    hotel_rating = ?, flight_included = ?, visa_assistance = ?
                WHERE booking_id = ?
                """,
                (
                    package_id, cust_id, travel_date.strip(), adults, children,
                    total_fare, advance_paid, balance, status,
                    hotel_rating, flight_included, visa_assistance, booking_id,
                ),
            )
            conn.commit()

    def delete_booking(self, booking_id: int) -> None:
        with self._connect() as conn:
            conn.execute("DELETE FROM bookings WHERE booking_id = ?", (booking_id,))
            conn.commit()

    def get_schema_info(self) -> tuple[list[sqlite3.Row], dict[str, int], int]:
        with self._connect() as conn:
            schema = conn.execute(
                "SELECT name, sql FROM sqlite_master WHERE type = 'table' AND name NOT LIKE 'sqlite_%' ORDER BY name"
            ).fetchall()
            counts = {
                "packages": conn.execute("SELECT COUNT(*) FROM packages").fetchone()[0],
                "customers": conn.execute("SELECT COUNT(*) FROM customers").fetchone()[0],
                "bookings": conn.execute("SELECT COUNT(*) FROM bookings").fetchone()[0],
            }
        db_bytes = os.path.getsize(self.db_path) if os.path.exists(self.db_path) else 0
        return schema, counts, db_bytes


# ------------------------------------------------------------------------------
# Fare Calculation & Regex Validation Helpers
# ------------------------------------------------------------------------------
def calculate_fare_breakdown(
    base_price_pp: float,
    hotel_rating: str,
    adults: int,
    children: int,
    flight_included: bool,
    visa_assistance: bool,
) -> dict[str, float]:
    """Computes itemized package fare, add-ons, 5% GST, and total payable."""
    multiplier = HOTEL_TIERS.get(hotel_rating, (1.0, ""))[0]
    adjusted_pp = round(base_price_pp * multiplier, 2)

    adult_cost = round(adjusted_pp * adults, 2)
    child_cost = round(adjusted_pp * CHILD_FARE_RATIO * children, 2)
    pax_count = adults + children

    flight_cost = round(FLIGHT_FEE_PER_TRAVELER * pax_count, 2) if flight_included else 0.0
    visa_cost = round(VISA_FEE_PER_TRAVELER * pax_count, 2) if visa_assistance else 0.0

    subtotal = round(adult_cost + child_cost + flight_cost + visa_cost, 2)
    gst_amount = round(subtotal * GST_RATE, 2)
    total_fare = round(subtotal + gst_amount, 2)

    return {
        "multiplier": multiplier,
        "adjusted_pp": adjusted_pp,
        "adult_cost": adult_cost,
        "child_cost": child_cost,
        "flight_cost": flight_cost,
        "visa_cost": visa_cost,
        "subtotal": subtotal,
        "gst_amount": gst_amount,
        "total_fare": total_fare,
    }


def validate_customer_fields(name: str, phone: str, email: str, passport_no: str) -> str | None:
    """Validates customer fields using non-empty checks and compiled Regex patterns."""
    if not name.strip() or len(name.strip()) < 2:
        return "Customer Name must be at least 2 characters."

    clean_phone = phone.strip()
    digits_only = re.sub(r"\D", "", clean_phone)
    if not PHONE_REGEX.match(clean_phone) or len(digits_only) < 10:
        return "Invalid Phone Number. Enter 10-15 digits (optional +, spaces, or hyphens)."

    if not EMAIL_REGEX.match(email.strip()):
        return "Invalid Email Address format (e.g., traveler@domain.com)."

    if not PASSPORT_REGEX.match(passport_no.strip().upper()):
        return "Invalid Passport Number. Use 6-12 uppercase alphanumeric characters (e.g., P4829104)."

    return None


def validate_travel_date(date_text: str) -> str | None:
    """Checks YYYY-MM-DD format and calendar validity."""
    clean = date_text.strip()
    if not clean or not DATE_REGEX.match(clean):
        return "Invalid Travel Date. Use YYYY-MM-DD format (e.g., 2026-12-20)."
    try:
        datetime.strptime(clean, "%Y-%m-%d")
        return None
    except ValueError:
        return "Travel Date is not a valid calendar date."


# ------------------------------------------------------------------------------
# Main Tkinter Desktop Application (Mirrors Coral Pink & Teal UI)
# ------------------------------------------------------------------------------
_TkBase = tk.Tk if TK_AVAILABLE else object


class TravelAgencyApp(_TkBase):
    """Pure-Python Tkinter GUI matching the Coral Pink (#F2A49B) & Teal (#039196) workspace."""

    NAV_ITEMS = (
        ("bookings", "Bookings & Fare Desk"),
        ("invoice", "Invoice Studio"),
        ("packages", "Tour Packages"),
        ("customers", "Customers Directory"),
        ("deliverables", "SQLite & Schema"),
    )

    VIEW_TITLES = {
        "bookings": "Bookings & Fare Desk",
        "invoice": "Invoice Studio",
        "packages": "Tour Packages",
        "customers": "Customers Directory",
        "deliverables": "SQLite & Schema",
    }

    def __init__(self, db: TravelDatabase):
        super().__init__()
        self.db = db
        self.title("Meridian Voyages — Tour Package Booking & Invoice Manager")
        self.geometry("1360x820")
        self.minsize(1140, 700)

        self.theme_key = "coral"
        self.active_tab = "bookings"

        # Active selection state
        self.selected_booking_id: int | None = None
        self.selected_package_id: int | None = None
        self.selected_customer_id: int | None = None
        self.invoice_booking_id: int | None = None

        # Lookup maps from SQLite
        self.package_map: dict[str, sqlite3.Row] = {}
        self.customer_map: dict[str, sqlite3.Row] = {}
        self.invoice_map: dict[str, sqlite3.Row] = {}

        # Persistent Tkinter Variables (preserved across view switches & theme toggles)
        self.var_pkg_choice = tk.StringVar()
        self.var_hotel_rating = tk.StringVar(value="4-Star Deluxe (1.25x)")
        self.var_cust_choice = tk.StringVar()
        self.var_travel_date = tk.StringVar(value="2026-12-20")
        self.var_adults = tk.IntVar(value=2)
        self.var_children = tk.IntVar(value=0)
        self.var_flight = tk.BooleanVar(value=False)
        self.var_visa = tk.BooleanVar(value=False)
        self.var_advance = tk.StringVar(value="15000")
        self.var_status = tk.StringVar(value="Partial Paid")
        self.var_search = tk.StringVar()
        self.var_status_filter = tk.StringVar(value="All")

        self.var_pkg_dest = tk.StringVar()
        self.var_pkg_days = tk.StringVar()
        self.var_pkg_price = tk.StringVar()
        self.var_pkg_highlights = tk.StringVar()

        self.var_cust_name = tk.StringVar()
        self.var_cust_phone = tk.StringVar()
        self.var_cust_email = tk.StringVar()
        self.var_cust_passport = tk.StringVar()

        self.var_invoice_choice = tk.StringVar()

        # Live variable traces
        self.var_adults.trace_add("write", lambda *_: self._on_fare_inputs_changed())
        self.var_children.trace_add("write", lambda *_: self._on_fare_inputs_changed())
        self.var_advance.trace_add("write", lambda *_: self._on_fare_inputs_changed())
        self.var_search.trace_add("write", lambda *_: self._safe_load_bookings_table())
        self.var_cust_phone.trace_add("write", lambda *_: self._update_regex_indicators())
        self.var_cust_email.trace_add("write", lambda *_: self._update_regex_indicators())
        self.var_cust_passport.trace_add("write", lambda *_: self._update_regex_indicators())

        # Widget refs (re-populated per render)
        self.root_shell: tk.Frame | None = None
        self.fare_labels: dict[str, tk.Label] = {}
        self.fare_pkg_title_lbl: tk.Label | None = None
        self.fare_pkg_sub_lbl: tk.Label | None = None
        self.tree_bookings: ttk.Treeview | None = None
        self.tree_packages: ttk.Treeview | None = None
        self.tree_customers: ttk.Treeview | None = None
        self.lbl_booking_count: tk.Label | None = None
        self.lbl_phone_valid: tk.Label | None = None
        self.lbl_email_valid: tk.Label | None = None
        self.lbl_passport_valid: tk.Label | None = None
        self.invoice_container: tk.Frame | None = None

        self.style = ttk.Style(self)
        if "clam" in self.style.theme_names():
            self.style.theme_use("clam")

        self._render_shell()

    @property
    def t(self) -> dict[str, str]:
        return THEMES[self.theme_key]

    def _configure_ttk_styles(self) -> None:
        t = self.t
        self.configure(bg=t["bg_canvas"])
        self.style.configure(
            "Treeview",
            background=t["bg_surface"],
            fieldbackground=t["bg_surface"],
            foreground=t["text_primary"],
            rowheight=28,
            font=("Segoe UI", 9),
            borderwidth=0,
        )
        self.style.map(
            "Treeview",
            background=[("selected", t["bg_row_selected"])],
            foreground=[("selected", t["text_primary"])],
        )
        self.style.configure(
            "Treeview.Heading",
            background=t["bg_subtle"],
            foreground=t["text_secondary"],
            font=("Segoe UI", 9, "bold"),
            relief="flat",
        )
        self.style.map("Treeview.Heading", background=[("active", t["bg_row_hover"])])

        self.style.configure(
            "TCombobox",
            fieldbackground=t["bg_input"],
            background=t["bg_subtle"],
            foreground=t["text_primary"],
            arrowcolor=t["text_primary"],
            padding=4,
        )

    def switch_theme(self, theme_key: str) -> None:
        if theme_key in THEMES and theme_key != self.theme_key:
            self.theme_key = theme_key
            self._render_shell()

    def switch_tab(self, tab_id: str) -> None:
        if tab_id in self.VIEW_TITLES:
            self.active_tab = tab_id
            self._render_shell()

    # ==========================================================================
    # MASTER SHELL (240px Sidebar + Top Header Bar + Active View Canvas)
    # ==========================================================================
    def _render_shell(self) -> None:
        self._configure_ttk_styles()
        t = self.t

        if self.root_shell is not None:
            self.root_shell.destroy()

        # Reset transient widget refs
        self.fare_labels = {}
        self.fare_pkg_title_lbl = None
        self.fare_pkg_sub_lbl = None
        self.tree_bookings = None
        self.tree_packages = None
        self.tree_customers = None
        self.lbl_booking_count = None
        self.lbl_phone_valid = None
        self.lbl_email_valid = None
        self.lbl_passport_valid = None
        self.invoice_container = None

        self.root_shell = tk.Frame(self, bg=t["bg_canvas"])
        self.root_shell.pack(fill="both", expand=True)

        # --- Left Sidebar (240px) ---
        sidebar = tk.Frame(
            self.root_shell,
            bg=t["bg_sidebar"],
            width=240,
            highlightbackground=t["border_color"],
            highlightthickness=1,
        )
        sidebar.pack(side="left", fill="y")
        sidebar.pack_propagate(False)

        brand_box = tk.Frame(sidebar, bg=t["bg_sidebar"], height=56, padx=20)
        brand_box.pack(fill="x")
        brand_box.pack_propagate(False)
        tk.Label(
            brand_box,
            text="Meridian Voyages",
            bg=t["bg_sidebar"],
            fg=t["accent_text"],
            font=("Segoe UI", 14, "bold"),
        ).pack(side="left", pady=14)

        tk.Frame(sidebar, bg=t["border_color"], height=1).pack(fill="x")

        nav_wrap = tk.Frame(sidebar, bg=t["bg_sidebar"], padx=12, pady=14)
        nav_wrap.pack(fill="both", expand=True)

        for tab_id, label in self.NAV_ITEMS:
            is_active = self.active_tab == tab_id
            btn = tk.Button(
                nav_wrap,
                text=f"  {label}",
                anchor="w",
                command=lambda tid=tab_id: self.switch_tab(tid),
                bg=t["accent"] if is_active else t["bg_sidebar"],
                fg="#FFFFFF" if is_active else t["text_primary"],
                activebackground=t["accent_hover"] if is_active else t["bg_subtle"],
                activeforeground="#FFFFFF" if is_active else t["text_primary"],
                font=("Segoe UI", 10, "bold" if is_active else "normal"),
                relief="flat",
                bd=0,
                padx=12,
                pady=9,
                cursor="hand2",
            )
            btn.pack(fill="x", pady=2)

        # Theme Switcher Section in Sidebar
        tk.Frame(sidebar, bg=t["border_color"], height=1).pack(fill="x")
        theme_bar = tk.Frame(sidebar, bg=t["bg_sidebar"], padx=14, pady=10)
        theme_bar.pack(fill="x")

        tk.Label(
            theme_bar,
            text="Theme",
            bg=t["bg_sidebar"],
            fg=t["text_secondary"],
            font=("Segoe UI", 9, "bold"),
        ).pack(side="left")

        pill_wrap = tk.Frame(
            theme_bar,
            bg=t["bg_subtle"],
            padx=2,
            pady=2,
            highlightbackground=t["border_color"],
            highlightthickness=1,
        )
        pill_wrap.pack(side="right")

        for key in ("coral", "dark", "light"):
            active_th = self.theme_key == key
            tk.Button(
                pill_wrap,
                text=THEMES[key]["name"],
                command=lambda k=key: self.switch_theme(k),
                bg=t["accent"] if active_th else t["bg_subtle"],
                fg="#FFFFFF" if active_th else t["text_secondary"],
                activebackground=t["accent_hover"],
                activeforeground="#FFFFFF",
                font=("Segoe UI", 8, "bold" if active_th else "normal"),
                relief="flat",
                bd=0,
                padx=7,
                pady=3,
                cursor="hand2",
            ).pack(side="left", padx=1)

        # Sidebar Footer (Agency Operations Desk)
        tk.Frame(sidebar, bg=t["border_color"], height=1).pack(fill="x")
        footer = tk.Frame(sidebar, bg=t["bg_sidebar"], padx=18, pady=12)
        footer.pack(fill="x")
        tk.Label(
            footer,
            text="Bengaluru Operations Desk",
            bg=t["bg_sidebar"],
            fg=t["text_primary"],
            font=("Segoe UI", 9, "bold"),
            anchor="w",
        ).pack(fill="x")
        tk.Label(
            footer,
            text="Tour Bookings & GST Billing",
            bg=t["bg_sidebar"],
            fg=t["text_secondary"],
            font=("Segoe UI", 8),
            anchor="w",
        ).pack(fill="x", pady=(2, 0))

        # --- Right Workspace Column ---
        right_col = tk.Frame(self.root_shell, bg=t["bg_canvas"])
        right_col.pack(side="left", fill="both", expand=True)

        # Top Header Bar
        topbar = tk.Frame(
            right_col,
            bg=t["bg_topbar"],
            height=56,
            padx=22,
            highlightbackground=t["border_color"],
            highlightthickness=1,
        )
        topbar.pack(fill="x")
        topbar.pack_propagate(False)

        crumb = tk.Frame(topbar, bg=t["bg_topbar"])
        crumb.pack(side="left", pady=16)
        tk.Label(
            crumb,
            text="Travel & Tourism  /  ",
            bg=t["bg_topbar"],
            fg=t["text_secondary"],
            font=("Segoe UI", 10),
        ).pack(side="left")
        tk.Label(
            crumb,
            text=self.VIEW_TITLES[self.active_tab],
            bg=t["bg_topbar"],
            fg=t["text_primary"],
            font=("Segoe UI", 10, "bold"),
        ).pack(side="left")

        quick_target = "bookings" if self.active_tab == "deliverables" else "deliverables"
        quick_label = "Open Booking Desk" if self.active_tab == "deliverables" else "SQLite & Schema"
        tk.Button(
            topbar,
            text=quick_label,
            command=lambda: self.switch_tab(quick_target),
            bg=t["accent"],
            fg="#FFFFFF",
            activebackground=t["accent_hover"],
            activeforeground="#FFFFFF",
            font=("Segoe UI", 9, "bold"),
            relief="flat",
            padx=14,
            pady=6,
            cursor="hand2",
        ).pack(side="right", pady=12)

        # Main Viewport Canvas
        main_area = tk.Frame(right_col, bg=t["bg_canvas"], padx=20, pady=18)
        main_area.pack(fill="both", expand=True)

        if self.active_tab == "bookings":
            self._build_bookings_view(main_area)
        elif self.active_tab == "invoice":
            self._build_invoice_view(main_area)
        elif self.active_tab == "packages":
            self._build_packages_view(main_area)
        elif self.active_tab == "customers":
            self._build_customers_view(main_area)
        elif self.active_tab == "deliverables":
            self._build_deliverables_view(main_area)

        self.refresh_all_views()

    def _make_card(self, parent: tk.Misc, pad: int = 16) -> tk.Frame:
        t = self.t
        return tk.Frame(
            parent,
            bg=t["bg_surface"],
            padx=pad,
            pady=pad,
            highlightbackground=t["border_color"],
            highlightthickness=1,
        )

    # ==========================================================================
    # VIEW 1: BOOKINGS & FARE DESK
    # ==========================================================================
    def _build_bookings_view(self, parent: tk.Frame) -> None:
        t = self.t

        top_split = tk.Frame(parent, bg=t["bg_canvas"])
        top_split.pack(fill="x", pady=(0, 14))
        top_split.columnconfigure(0, weight=7)
        top_split.columnconfigure(1, weight=5)

        # --- Left Card: Booking Configuration Form ---
        form_card = self._make_card(top_split, pad=16)
        form_card.grid(row=0, column=0, sticky="nsew", padx=(0, 10))

        hdr = tk.Frame(form_card, bg=t["bg_surface"])
        hdr.pack(fill="x")
        title_txt = (
            f"Edit Booking #{self.selected_booking_id}"
            if self.selected_booking_id
            else "New Tour Package Booking"
        )
        tk.Label(
            hdr,
            text=title_txt,
            bg=t["bg_surface"],
            fg=t["text_primary"],
            font=("Segoe UI", 11, "bold"),
        ).pack(side="left")

        if self.selected_booking_id:
            tk.Button(
                hdr,
                text="Switch to New Booking",
                command=self.clear_booking_form,
                bg=t["bg_surface"],
                fg=t["accent_text"],
                font=("Segoe UI", 9, "underline"),
                relief="flat",
                cursor="hand2",
            ).pack(side="right")

        tk.Label(
            form_card,
            text="Parameterized SQLite CRUD · Comboboxes, Spinboxes, and Add-on Checkbuttons",
            bg=t["bg_surface"],
            fg=t["text_muted"],
            font=("Segoe UI", 8),
            anchor="w",
        ).pack(fill="x", pady=(2, 8))
        tk.Frame(form_card, bg=t["border_subtle"], height=1).pack(fill="x", pady=(0, 10))

        grid = tk.Frame(form_card, bg=t["bg_surface"])
        grid.pack(fill="x")
        grid.columnconfigure(0, weight=1)
        grid.columnconfigure(1, weight=1)

        # Row 0: Package Destination + Hotel Star Rating
        tk.Label(grid, text="Package Destination", bg=t["bg_surface"], fg=t["text_secondary"], font=("Segoe UI", 8, "bold"), anchor="w").grid(row=0, column=0, sticky="w", padx=(0, 10))
        tk.Label(grid, text="Hotel Star Rating", bg=t["bg_surface"], fg=t["text_secondary"], font=("Segoe UI", 8, "bold"), anchor="w").grid(row=0, column=1, sticky="w")

        self.cb_destination = ttk.Combobox(grid, textvariable=self.var_pkg_choice, state="readonly")
        self.cb_destination.grid(row=1, column=0, sticky="ew", padx=(0, 10), pady=(3, 10))
        self.cb_destination.bind("<<ComboboxSelected>>", lambda _e: self.recalculate_live_fare())

        hotel_options = [f"{name} ({note})" for name, (_, note) in HOTEL_TIERS.items()]
        self.cb_hotel = ttk.Combobox(grid, textvariable=self.var_hotel_rating, values=hotel_options, state="readonly")
        if self.var_hotel_rating.get() not in hotel_options:
            self.var_hotel_rating.set(hotel_options[1])
        self.cb_hotel.grid(row=1, column=1, sticky="ew", pady=(3, 10))
        self.cb_hotel.bind("<<ComboboxSelected>>", lambda _e: self.recalculate_live_fare())

        # Row 2: Customer + Travel Date
        cust_lbl_row = tk.Frame(grid, bg=t["bg_surface"])
        cust_lbl_row.grid(row=2, column=0, sticky="ew", padx=(0, 10))
        tk.Label(cust_lbl_row, text="Registered Customer", bg=t["bg_surface"], fg=t["text_secondary"], font=("Segoe UI", 8, "bold")).pack(side="left")
        tk.Button(
            cust_lbl_row,
            text="+ Register New",
            command=lambda: self.switch_tab("customers"),
            bg=t["bg_surface"],
            fg=t["accent_text"],
            font=("Segoe UI", 8, "bold"),
            relief="flat",
            cursor="hand2",
        ).pack(side="right")

        tk.Label(grid, text="Travel Date (YYYY-MM-DD)", bg=t["bg_surface"], fg=t["text_secondary"], font=("Segoe UI", 8, "bold"), anchor="w").grid(row=2, column=1, sticky="w")

        self.cb_customer = ttk.Combobox(grid, textvariable=self.var_cust_choice, state="readonly")
        self.cb_customer.grid(row=3, column=0, sticky="ew", padx=(0, 10), pady=(3, 10))

        self.entry_travel_date = tk.Entry(
            grid,
            textvariable=self.var_travel_date,
            bg=t["bg_input"],
            fg=t["text_primary"],
            insertbackground=t["text_primary"],
            font=("Consolas", 10),
            relief="solid",
            bd=1,
        )
        self.entry_travel_date.grid(row=3, column=1, sticky="ew", ipady=3, pady=(3, 10))

        # Row 4: Spinboxes (Adults & Children)
        tk.Label(grid, text="Adults (12+ yrs)", bg=t["bg_surface"], fg=t["text_secondary"], font=("Segoe UI", 8, "bold"), anchor="w").grid(row=4, column=0, sticky="w", padx=(0, 10))
        tk.Label(grid, text="Children (30% discount)", bg=t["bg_surface"], fg=t["text_secondary"], font=("Segoe UI", 8, "bold"), anchor="w").grid(row=4, column=1, sticky="w")

        self.spin_adults = tk.Spinbox(
            grid,
            from_=1,
            to=20,
            textvariable=self.var_adults,
            command=self.recalculate_live_fare,
            bg=t["bg_input"],
            fg=t["text_primary"],
            font=("Consolas", 10),
            relief="solid",
            bd=1,
        )
        self.spin_adults.grid(row=5, column=0, sticky="ew", padx=(0, 10), ipady=3, pady=(3, 10))

        self.spin_children = tk.Spinbox(
            grid,
            from_=0,
            to=15,
            textvariable=self.var_children,
            command=self.recalculate_live_fare,
            bg=t["bg_input"],
            fg=t["text_primary"],
            font=("Consolas", 10),
            relief="solid",
            bd=1,
        )
        self.spin_children.grid(row=5, column=1, sticky="ew", ipady=3, pady=(3, 10))

        # Row 6: Checkbuttons (Flight Included & Visa Assistance)
        addon_grid = tk.Frame(grid, bg=t["bg_surface"])
        addon_grid.grid(row=6, column=0, columnspan=2, sticky="ew", pady=(2, 10))
        addon_grid.columnconfigure(0, weight=1)
        addon_grid.columnconfigure(1, weight=1)

        flight_box = tk.Frame(addon_grid, bg=t["bg_subtle"], padx=10, pady=6, highlightbackground=t["border_subtle"], highlightthickness=1)
        flight_box.grid(row=0, column=0, sticky="ew", padx=(0, 8))
        tk.Checkbutton(
            flight_box,
            text=f"Flight Included (+{format_inr(FLIGHT_FEE_PER_TRAVELER)}/pax)",
            variable=self.var_flight,
            command=self.recalculate_live_fare,
            bg=t["bg_subtle"],
            fg=t["text_primary"],
            selectcolor=t["bg_input"],
            activebackground=t["bg_subtle"],
            font=("Segoe UI", 9, "bold"),
        ).pack(anchor="w")

        visa_box = tk.Frame(addon_grid, bg=t["bg_subtle"], padx=10, pady=6, highlightbackground=t["border_subtle"], highlightthickness=1)
        visa_box.grid(row=0, column=1, sticky="ew")
        tk.Checkbutton(
            visa_box,
            text=f"Visa Assistance (+{format_inr(VISA_FEE_PER_TRAVELER)}/pax)",
            variable=self.var_visa,
            command=self.recalculate_live_fare,
            bg=t["bg_subtle"],
            fg=t["text_primary"],
            selectcolor=t["bg_input"],
            activebackground=t["bg_subtle"],
            font=("Segoe UI", 9, "bold"),
        ).pack(anchor="w")

        # Row 7: Advance Paid + Booking Status
        tk.Label(grid, text="Advance Paid (INR)", bg=t["bg_surface"], fg=t["text_secondary"], font=("Segoe UI", 8, "bold"), anchor="w").grid(row=7, column=0, sticky="w", padx=(0, 10))
        tk.Label(grid, text="Booking Status", bg=t["bg_surface"], fg=t["text_secondary"], font=("Segoe UI", 8, "bold"), anchor="w").grid(row=7, column=1, sticky="w")

        self.entry_advance = tk.Entry(
            grid,
            textvariable=self.var_advance,
            bg=t["bg_input"],
            fg=t["text_primary"],
            insertbackground=t["text_primary"],
            font=("Consolas", 10),
            relief="solid",
            bd=1,
        )
        self.entry_advance.grid(row=8, column=0, sticky="ew", padx=(0, 10), ipady=3, pady=(3, 6))

        self.cb_status = ttk.Combobox(grid, textvariable=self.var_status, values=BOOKING_STATUSES, state="readonly")
        self.cb_status.grid(row=8, column=1, sticky="ew", pady=(3, 6))

        # Action Buttons
        tk.Frame(form_card, bg=t["border_subtle"], height=1).pack(fill="x", pady=(8, 10))
        btn_row = tk.Frame(form_card, bg=t["bg_surface"])
        btn_row.pack(fill="x")

        tk.Button(
            btn_row, text="Create Booking", command=self.action_create_booking,
            bg=t["accent"], fg="#FFFFFF", activebackground=t["accent_hover"], activeforeground="#FFFFFF",
            font=("Segoe UI", 9, "bold"), padx=14, pady=6, relief="flat", cursor="hand2",
        ).pack(side="left", padx=(0, 6))

        tk.Button(
            btn_row, text="Update Selected", command=self.action_update_booking,
            bg=t["secondary_btn"], fg="#FFFFFF", font=("Segoe UI", 9, "bold"),
            padx=14, pady=6, relief="flat", cursor="hand2",
        ).pack(side="left", padx=(0, 6))

        tk.Button(
            btn_row, text="Delete", command=self.action_delete_booking,
            bg=t["bg_input"], fg=t["danger_fg"], font=("Segoe UI", 9, "bold"),
            padx=12, pady=5, relief="solid", bd=1, cursor="hand2",
        ).pack(side="left", padx=(0, 6))

        if self.selected_booking_id is not None:
            tk.Button(
                btn_row, text="Open Invoice", command=self.action_open_selected_invoice,
                bg=t["bg_input"], fg=t["text_primary"], font=("Segoe UI", 9, "bold"),
                padx=12, pady=5, relief="solid", bd=1, cursor="hand2",
            ).pack(side="left", padx=(0, 6))

        tk.Button(
            btn_row, text="Reset", command=self.clear_booking_form,
            bg=t["bg_input"], fg=t["text_secondary"], font=("Segoe UI", 9),
            padx=12, pady=5, relief="solid", bd=1, cursor="hand2",
        ).pack(side="right")

        # --- Right Card: Live Fare & Invoice Calculation ---
        fare_card = self._make_card(top_split, pad=16)
        fare_card.grid(row=0, column=1, sticky="nsew")

        tk.Label(
            fare_card,
            text="Live Fare & Invoice Calculation",
            bg=t["bg_surface"],
            fg=t["text_primary"],
            font=("Segoe UI", 11, "bold"),
            anchor="w",
        ).pack(fill="x")
        tk.Frame(fare_card, bg=t["border_subtle"], height=1).pack(fill="x", pady=(8, 10))

        self.fare_pkg_title_lbl = tk.Label(
            fare_card, text="—", bg=t["bg_surface"], fg=t["text_primary"],
            font=("Segoe UI", 10, "bold"), anchor="w",
        )
        self.fare_pkg_title_lbl.pack(fill="x")
        self.fare_pkg_sub_lbl = tk.Label(
            fare_card, text="", bg=t["bg_surface"], fg=t["text_muted"],
            font=("Segoe UI", 8), anchor="w", wraplength=380, justify="left",
        )
        self.fare_pkg_sub_lbl.pack(fill="x", pady=(2, 10))

        lines_frame = tk.Frame(fare_card, bg=t["bg_surface"])
        lines_frame.pack(fill="x")
        lines_frame.columnconfigure(0, weight=1)
        lines_frame.columnconfigure(1, weight=1)

        breakdown_rows = [
            ("adjusted_pp", "Adjusted Rate / Person:"),
            ("adult_cost", "Adult Fare:"),
            ("child_cost", "Child Fare (70%):"),
            ("flight_cost", "Flight Add-on:"),
            ("visa_cost", "Visa Assistance:"),
            ("subtotal", "Taxable Subtotal:"),
            ("gst_amount", "Tour Operator GST (5%):"),
        ]
        for idx, (key, title) in enumerate(breakdown_rows):
            tk.Label(
                lines_frame, text=title, bg=t["bg_surface"], fg=t["text_secondary"], font=("Segoe UI", 9), anchor="w"
            ).grid(row=idx, column=0, sticky="w", pady=3)
            val = tk.Label(
                lines_frame, text="₹0.00", bg=t["bg_surface"], fg=t["text_primary"], font=("Consolas", 9), anchor="e"
            )
            val.grid(row=idx, column=1, sticky="e", pady=3)
            self.fare_labels[key] = val

        # Totals Summary Well
        summary_well = tk.Frame(
            fare_card,
            bg=t["bg_subtle"],
            padx=12,
            pady=10,
            highlightbackground=t["border_color"],
            highlightthickness=1,
        )
        summary_well.pack(fill="x", side="bottom", pady=(12, 0))
        summary_well.columnconfigure(0, weight=1)
        summary_well.columnconfigure(1, weight=1)

        tk.Label(summary_well, text="Total Package Fare", bg=t["bg_subtle"], fg=t["text_primary"], font=("Segoe UI", 10, "bold")).grid(row=0, column=0, sticky="w", pady=2)
        self.fare_labels["total_fare"] = tk.Label(summary_well, text="₹0.00", bg=t["bg_subtle"], fg=t["accent_text"], font=("Consolas", 12, "bold"))
        self.fare_labels["total_fare"].grid(row=0, column=1, sticky="e", pady=2)

        tk.Label(summary_well, text="Advance Paid", bg=t["bg_subtle"], fg=t["text_secondary"], font=("Segoe UI", 9)).grid(row=1, column=0, sticky="w", pady=2)
        self.fare_labels["advance_paid"] = tk.Label(summary_well, text="₹0.00", bg=t["bg_subtle"], fg=t["text_primary"], font=("Consolas", 9))
        self.fare_labels["advance_paid"].grid(row=1, column=1, sticky="e", pady=2)

        tk.Frame(summary_well, bg=t["border_color"], height=1).grid(row=2, column=0, columnspan=2, sticky="ew", pady=4)

        tk.Label(summary_well, text="Balance Payable", bg=t["bg_subtle"], fg=t["text_primary"], font=("Segoe UI", 10, "bold")).grid(row=3, column=0, sticky="w", pady=2)
        self.fare_labels["balance"] = tk.Label(summary_well, text="₹0.00", bg=t["bg_subtle"], fg=t["warning_fg"], font=("Consolas", 11, "bold"))
        self.fare_labels["balance"].grid(row=3, column=1, sticky="e", pady=2)

        # --- Bottom Card: Bookings Ledger (ttk.Treeview + Search + Status Filters) ---
        ledger_card = self._make_card(parent, pad=14)
        ledger_card.pack(fill="both", expand=True)

        ledger_top = tk.Frame(ledger_card, bg=t["bg_surface"])
        ledger_top.pack(fill="x", pady=(0, 10))

        left_lbls = tk.Frame(ledger_top, bg=t["bg_surface"])
        left_lbls.pack(side="left")
        tk.Label(left_lbls, text="Bookings Ledger", bg=t["bg_surface"], fg=t["text_primary"], font=("Segoe UI", 11, "bold"), anchor="w").pack(anchor="w")
        self.lbl_booking_count = tk.Label(
            left_lbls,
            text="Select any row to load its details into the editor or open an invoice",
            bg=t["bg_surface"],
            fg=t["text_muted"],
            font=("Segoe UI", 8),
            anchor="w",
        )
        self.lbl_booking_count.pack(anchor="w")

        controls_right = tk.Frame(ledger_top, bg=t["bg_surface"])
        controls_right.pack(side="right")

        tk.Label(controls_right, text="Search:", bg=t["bg_surface"], fg=t["text_secondary"], font=("Segoe UI", 9)).pack(side="left", padx=(0, 6))
        tk.Entry(
            controls_right,
            textvariable=self.var_search,
            width=22,
            bg=t["bg_input"],
            fg=t["text_primary"],
            insertbackground=t["text_primary"],
            relief="solid",
            bd=1,
        ).pack(side="left", padx=(0, 12), ipady=3)

        filter_strip = tk.Frame(controls_right, bg=t["bg_subtle"], padx=2, pady=2)
        filter_strip.pack(side="left")
        for st in ("All",) + BOOKING_STATUSES:
            active_f = self.var_status_filter.get() == st
            tk.Button(
                filter_strip,
                text=st,
                command=lambda s=st: self._set_status_filter(s),
                bg=t["accent"] if active_f else t["bg_subtle"],
                fg="#FFFFFF" if active_f else t["text_secondary"],
                font=("Segoe UI", 8, "bold" if active_f else "normal"),
                relief="flat",
                padx=8,
                pady=3,
                cursor="hand2",
            ).pack(side="left", padx=1)

        tree_wrap = tk.Frame(ledger_card, bg=t["bg_surface"])
        tree_wrap.pack(fill="both", expand=True)

        columns = (
            "booking_id", "dest_name", "customer_name", "travel_date",
            "pax", "hotel_rating", "addons", "total_fare", "advance_paid", "balance", "status"
        )
        self.tree_bookings = ttk.Treeview(tree_wrap, columns=columns, show="headings", selectmode="browse")
        col_specs = {
            "booking_id": ("ID", 52, "center"),
            "dest_name": ("Destination", 185, "w"),
            "customer_name": ("Customer", 145, "w"),
            "travel_date": ("Travel Date", 95, "center"),
            "pax": ("Pax", 75, "center"),
            "hotel_rating": ("Hotel Tier", 115, "center"),
            "addons": ("Add-ons", 105, "center"),
            "total_fare": ("Total Fare", 105, "e"),
            "advance_paid": ("Advance", 95, "e"),
            "balance": ("Balance", 95, "e"),
            "status": ("Status", 95, "center"),
        }
        for col, (label, width, anchor) in col_specs.items():
            self.tree_bookings.heading(col, text=label)
            self.tree_bookings.column(col, width=width, anchor=anchor)

        y_scroll = ttk.Scrollbar(tree_wrap, orient="vertical", command=self.tree_bookings.yview)
        self.tree_bookings.configure(yscrollcommand=y_scroll.set)
        self.tree_bookings.pack(side="left", fill="both", expand=True)
        y_scroll.pack(side="right", fill="y")
        self.tree_bookings.bind("<<TreeviewSelect>>", self.on_booking_select)

    def _set_status_filter(self, status: str) -> None:
        self.var_status_filter.set(status)
        self._render_shell()

    # ==========================================================================
    # VIEW 2: INVOICE STUDIO
    # ==========================================================================
    def _build_invoice_view(self, parent: tk.Frame) -> None:
        t = self.t

        toolbar = self._make_card(parent, pad=14)
        toolbar.pack(fill="x", pady=(0, 14))

        tk.Label(
            toolbar, text="Select Booking:", bg=t["bg_surface"], fg=t["text_secondary"], font=("Segoe UI", 9, "bold")
        ).pack(side="left", padx=(0, 8))

        cb_inv = ttk.Combobox(toolbar, textvariable=self.var_invoice_choice, state="readonly", width=55)
        cb_inv.pack(side="left")
        cb_inv.bind("<<ComboboxSelected>>", lambda _e: self._render_invoice_body())

        tk.Button(
            toolbar,
            text="Export Receipt (.txt)",
            command=self._export_active_invoice_txt,
            bg=t["accent"],
            fg="#FFFFFF",
            activebackground=t["accent_hover"],
            font=("Segoe UI", 9, "bold"),
            padx=14,
            pady=6,
            relief="flat",
            cursor="hand2",
        ).pack(side="right")

        self.invoice_container = self._make_card(parent, pad=22)
        self.invoice_container.pack(fill="both", expand=True)

        bookings = self.db.get_all_bookings()
        self.invoice_map = {
            f"#{b['booking_id']} — {b['customer_name']} · {b['dest_name']} ({b['travel_date']})": b
            for b in bookings
        }
        labels = list(self.invoice_map.keys())
        cb_inv["values"] = labels

        if labels:
            target_label = None
            if self.invoice_booking_id is not None:
                target_label = next(
                    (k for k, v in self.invoice_map.items() if v["booking_id"] == self.invoice_booking_id),
                    None,
                )
            self.var_invoice_choice.set(target_label or labels[0])
        else:
            self.var_invoice_choice.set("")

        self._render_invoice_body()

    def _build_invoice_text(self, record: sqlite3.Row) -> str:
        bd = calculate_fare_breakdown(
            float(record["base_price_pp"]),
            record["hotel_rating"],
            int(record["adults"]),
            int(record["children"]),
            bool(record["flight_included"]),
            bool(record["visa_assistance"]),
        )
        inv_no = f"INV-2026-{record['booking_id']:04d}"
        return (
            f"========================================================================\n"
            f"                    MERIDIAN VOYAGES — TAX INVOICE                      \n"
            f"         Bengaluru Tour Operations Desk · GSTIN 29AABCM4821K1Z5         \n"
            f"========================================================================\n"
            f"Invoice No.   : {inv_no:<24} Booking ID : #{record['booking_id']}\n"
            f"Travel Date   : {record['travel_date']:<24} Status     : {record['status']}\n"
            f"------------------------------------------------------------------------\n"
            f"BILLED TO (TRAVELER)                     TOUR PACKAGE SUMMARY\n"
            f"  Name     : {record['customer_name']:<27} Dest     : {record['dest_name']}\n"
            f"  Phone    : {record['customer_phone']:<27} Duration : {record['days_nights']}\n"
            f"  Email    : {record['customer_email']:<27} Hotel    : {record['hotel_rating']} ({bd['multiplier']:.2f}x)\n"
            f"  Passport : {record['passport_no']:<27} Party    : {record['adults']} Adult(s), {record['children']} Child(ren)\n"
            f"------------------------------------------------------------------------\n"
            f"ITEMIZED FARE BREAKDOWN\n"
            f"  Adult Tour Package ({record['adults']} x {format_inr(bd['adjusted_pp'])})       : {format_inr(bd['adult_cost']):>18}\n"
            f"  Child Tour Package ({record['children']} x 70% rate)            : {format_inr(bd['child_cost']):>18}\n"
            f"  Return Airfare Inclusion ({'Included' if record['flight_included'] else 'Excluded'})       : {format_inr(bd['flight_cost']):>18}\n"
            f"  Visa Processing & Docs   ({'Included' if record['visa_assistance'] else 'Excluded'})       : {format_inr(bd['visa_cost']):>18}\n"
            f"------------------------------------------------------------------------\n"
            f"  Taxable Subtotal                                  : {format_inr(bd['subtotal']):>18}\n"
            f"  Tour Operator GST (5%)                            : {format_inr(bd['gst_amount']):>18}\n"
            f"  TOTAL PACKAGE FARE                                : {format_inr(record['total_fare']):>18}\n"
            f"  ADVANCE PAID                                      : {format_inr(record['advance_paid']):>18}\n"
            f"  BALANCE PAYABLE                                   : {format_inr(record['balance']):>18}\n"
            f"========================================================================\n"
            f"Meridian Voyages · Tour Package Tax Invoice\n"
            f"Authorized Signatory · Bengaluru Operations Desk\n"
        )

    def _render_invoice_body(self) -> None:
        if self.invoice_container is None:
            return
        t = self.t
        for child in self.invoice_container.winfo_children():
            child.destroy()

        record = self.invoice_map.get(self.var_invoice_choice.get())
        if not record:
            tk.Label(
                self.invoice_container,
                text="No bookings available. Create a booking first to view its tax invoice.",
                bg=t["bg_surface"],
                fg=t["text_muted"],
                font=("Segoe UI", 10),
            ).pack(pady=30)
            return

        txt = tk.Text(
            self.invoice_container,
            font=("Consolas", 10),
            bg=t["bg_input"],
            fg=t["text_primary"],
            padx=20,
            pady=18,
            relief="solid",
            bd=1,
        )
        txt.insert("1.0", self._build_invoice_text(record))
        txt.config(state="disabled")
        txt.pack(fill="both", expand=True)

    def _export_active_invoice_txt(self) -> None:
        record = self.invoice_map.get(self.var_invoice_choice.get())
        if not record:
            messagebox.showwarning("No Booking", "Select a booking first.")
            return
        inv_no = f"INV-2026-{record['booking_id']:04d}"
        path = filedialog.asksaveasfilename(
            defaultextension=".txt",
            initialfile=f"{inv_no}.txt",
            filetypes=[("Text Files", "*.txt")],
        )
        if path:
            with open(path, "w", encoding="utf-8") as f:
                f.write(self._build_invoice_text(record))
            messagebox.showinfo("Receipt Exported", f"Tax invoice saved to:\n{path}")

    # ==========================================================================
    # VIEW 3: TOUR PACKAGES CRUD
    # ==========================================================================
    def _build_packages_view(self, parent: tk.Frame) -> None:
        t = self.t

        form_card = self._make_card(parent, pad=16)
        form_card.pack(fill="x", pady=(0, 14))

        tk.Label(
            form_card,
            text=f"Edit Package #{self.selected_package_id}" if self.selected_package_id else "Add Tour Package",
            bg=t["bg_surface"], fg=t["text_primary"], font=("Segoe UI", 11, "bold"), anchor="w",
        ).pack(fill="x")
        tk.Label(
            form_card,
            text="Table: packages(package_id PK, dest_name, days_nights, base_price_pp, highlights)",
            bg=t["bg_surface"], fg=t["text_muted"], font=("Segoe UI", 8), anchor="w",
        ).pack(fill="x", pady=(2, 10))

        grid = tk.Frame(form_card, bg=t["bg_surface"])
        grid.pack(fill="x")
        grid.columnconfigure(0, weight=1)
        grid.columnconfigure(1, weight=1)
        grid.columnconfigure(2, weight=1)

        tk.Label(grid, text="Destination Name", bg=t["bg_surface"], fg=t["text_secondary"], font=("Segoe UI", 8, "bold"), anchor="w").grid(row=0, column=0, sticky="w", padx=(0, 10))
        tk.Label(grid, text="Days / Nights", bg=t["bg_surface"], fg=t["text_secondary"], font=("Segoe UI", 8, "bold"), anchor="w").grid(row=0, column=1, sticky="w", padx=(0, 10))
        tk.Label(grid, text="Base Price / Person (INR)", bg=t["bg_surface"], fg=t["text_secondary"], font=("Segoe UI", 8, "bold"), anchor="w").grid(row=0, column=2, sticky="w")

        tk.Entry(grid, textvariable=self.var_pkg_dest, bg=t["bg_input"], fg=t["text_primary"], insertbackground=t["text_primary"], relief="solid", bd=1).grid(row=1, column=0, sticky="ew", padx=(0, 10), ipady=4, pady=(3, 10))
        tk.Entry(grid, textvariable=self.var_pkg_days, bg=t["bg_input"], fg=t["text_primary"], insertbackground=t["text_primary"], relief="solid", bd=1).grid(row=1, column=1, sticky="ew", padx=(0, 10), ipady=4, pady=(3, 10))
        tk.Entry(grid, textvariable=self.var_pkg_price, bg=t["bg_input"], fg=t["text_primary"], insertbackground=t["text_primary"], font=("Consolas", 10), relief="solid", bd=1).grid(row=1, column=2, sticky="ew", ipady=4, pady=(3, 10))

        tk.Label(grid, text="Package Highlights", bg=t["bg_surface"], fg=t["text_secondary"], font=("Segoe UI", 8, "bold"), anchor="w").grid(row=2, column=0, sticky="w")
        tk.Entry(grid, textvariable=self.var_pkg_highlights, bg=t["bg_input"], fg=t["text_primary"], insertbackground=t["text_primary"], relief="solid", bd=1).grid(row=3, column=0, columnspan=3, sticky="ew", ipady=4, pady=(3, 10))

        btns = tk.Frame(form_card, bg=t["bg_surface"])
        btns.pack(fill="x", pady=(4, 0))
        tk.Button(btns, text="Add Package", command=self.action_create_package, bg=t["accent"], fg="#FFFFFF", font=("Segoe UI", 9, "bold"), padx=14, pady=6, relief="flat", cursor="hand2").pack(side="left", padx=(0, 6))
        tk.Button(btns, text="Update Package", command=self.action_update_package, bg=t["secondary_btn"], fg="#FFFFFF", font=("Segoe UI", 9, "bold"), padx=14, pady=6, relief="flat", cursor="hand2").pack(side="left", padx=(0, 6))
        tk.Button(btns, text="Delete", command=self.action_delete_package, bg=t["bg_input"], fg=t["danger_fg"], font=("Segoe UI", 9, "bold"), padx=12, pady=5, relief="solid", bd=1, cursor="hand2").pack(side="left", padx=(0, 6))
        tk.Button(btns, text="Reset", command=self.clear_package_form, bg=t["bg_input"], fg=t["text_secondary"], font=("Segoe UI", 9), padx=12, pady=5, relief="solid", bd=1, cursor="hand2").pack(side="right")

        table_card = self._make_card(parent, pad=14)
        table_card.pack(fill="both", expand=True)

        tk.Label(table_card, text="Tour Packages Catalog", bg=t["bg_surface"], fg=t["text_primary"], font=("Segoe UI", 11, "bold"), anchor="w").pack(fill="x", pady=(0, 8))

        tree_wrap = tk.Frame(table_card, bg=t["bg_surface"])
        tree_wrap.pack(fill="both", expand=True)
        cols = ("package_id", "dest_name", "days_nights", "base_price_pp", "highlights")
        self.tree_packages = ttk.Treeview(tree_wrap, columns=cols, show="headings", selectmode="browse")
        for col, text, w, anchor in [
            ("package_id", "ID", 60, "center"),
            ("dest_name", "Destination", 220, "w"),
            ("days_nights", "Duration", 150, "center"),
            ("base_price_pp", "Base Price / Person", 150, "e"),
            ("highlights", "Highlights", 440, "w"),
        ]:
            self.tree_packages.heading(col, text=text)
            self.tree_packages.column(col, width=w, anchor=anchor)

        y_scroll = ttk.Scrollbar(tree_wrap, orient="vertical", command=self.tree_packages.yview)
        self.tree_packages.configure(yscrollcommand=y_scroll.set)
        self.tree_packages.pack(side="left", fill="both", expand=True)
        y_scroll.pack(side="right", fill="y")
        self.tree_packages.bind("<<TreeviewSelect>>", self.on_package_select)

    # ==========================================================================
    # VIEW 4: CUSTOMERS DIRECTORY CRUD (WITH LIVE REGEX FEEDBACK)
    # ==========================================================================
    def _build_customers_view(self, parent: tk.Frame) -> None:
        t = self.t

        form_card = self._make_card(parent, pad=16)
        form_card.pack(fill="x", pady=(0, 14))

        tk.Label(
            form_card,
            text=f"Edit Customer #{self.selected_customer_id}" if self.selected_customer_id else "Register Customer",
            bg=t["bg_surface"], fg=t["text_primary"], font=("Segoe UI", 11, "bold"), anchor="w",
        ).pack(fill="x")
        tk.Label(
            form_card,
            text="Table: customers(cust_id PK, name, phone, email, passport_no) · Live Regex Validation",
            bg=t["bg_surface"], fg=t["text_muted"], font=("Segoe UI", 8), anchor="w",
        ).pack(fill="x", pady=(2, 10))

        grid = tk.Frame(form_card, bg=t["bg_surface"])
        grid.pack(fill="x")
        grid.columnconfigure(0, weight=1)
        grid.columnconfigure(1, weight=1)

        tk.Label(grid, text="Full Name", bg=t["bg_surface"], fg=t["text_secondary"], font=("Segoe UI", 8, "bold"), anchor="w").grid(row=0, column=0, sticky="w", padx=(0, 12))

        phone_hdr = tk.Frame(grid, bg=t["bg_surface"])
        phone_hdr.grid(row=0, column=1, sticky="ew")
        tk.Label(phone_hdr, text="Phone Number (10-15 digits)", bg=t["bg_surface"], fg=t["text_secondary"], font=("Segoe UI", 8, "bold")).pack(side="left")
        self.lbl_phone_valid = tk.Label(phone_hdr, text="", bg=t["bg_surface"], font=("Segoe UI", 8, "bold"))
        self.lbl_phone_valid.pack(side="right")

        tk.Entry(grid, textvariable=self.var_cust_name, bg=t["bg_input"], fg=t["text_primary"], insertbackground=t["text_primary"], relief="solid", bd=1).grid(row=1, column=0, sticky="ew", padx=(0, 12), ipady=4, pady=(3, 10))
        tk.Entry(grid, textvariable=self.var_cust_phone, bg=t["bg_input"], fg=t["text_primary"], insertbackground=t["text_primary"], font=("Consolas", 10), relief="solid", bd=1).grid(row=1, column=1, sticky="ew", ipady=4, pady=(3, 10))

        email_hdr = tk.Frame(grid, bg=t["bg_surface"])
        email_hdr.grid(row=2, column=0, sticky="ew", padx=(0, 12))
        tk.Label(email_hdr, text="Email Address", bg=t["bg_surface"], fg=t["text_secondary"], font=("Segoe UI", 8, "bold")).pack(side="left")
        self.lbl_email_valid = tk.Label(email_hdr, text="", bg=t["bg_surface"], font=("Segoe UI", 8, "bold"))
        self.lbl_email_valid.pack(side="right")

        pass_hdr = tk.Frame(grid, bg=t["bg_surface"])
        pass_hdr.grid(row=2, column=1, sticky="ew")
        tk.Label(pass_hdr, text="Passport Number (6-12 alphanumeric)", bg=t["bg_surface"], fg=t["text_secondary"], font=("Segoe UI", 8, "bold")).pack(side="left")
        self.lbl_passport_valid = tk.Label(pass_hdr, text="", bg=t["bg_surface"], font=("Segoe UI", 8, "bold"))
        self.lbl_passport_valid.pack(side="right")

        tk.Entry(grid, textvariable=self.var_cust_email, bg=t["bg_input"], fg=t["text_primary"], insertbackground=t["text_primary"], relief="solid", bd=1).grid(row=3, column=0, sticky="ew", padx=(0, 12), ipady=4, pady=(3, 10))
        tk.Entry(grid, textvariable=self.var_cust_passport, bg=t["bg_input"], fg=t["text_primary"], insertbackground=t["text_primary"], font=("Consolas", 10), relief="solid", bd=1).grid(row=3, column=1, sticky="ew", ipady=4, pady=(3, 10))

        btns = tk.Frame(form_card, bg=t["bg_surface"])
        btns.pack(fill="x", pady=(4, 0))
        tk.Button(btns, text="Add Customer", command=self.action_create_customer, bg=t["accent"], fg="#FFFFFF", font=("Segoe UI", 9, "bold"), padx=14, pady=6, relief="flat", cursor="hand2").pack(side="left", padx=(0, 6))
        tk.Button(btns, text="Update Customer", command=self.action_update_customer, bg=t["secondary_btn"], fg="#FFFFFF", font=("Segoe UI", 9, "bold"), padx=14, pady=6, relief="flat", cursor="hand2").pack(side="left", padx=(0, 6))
        tk.Button(btns, text="Delete", command=self.action_delete_customer, bg=t["bg_input"], fg=t["danger_fg"], font=("Segoe UI", 9, "bold"), padx=12, pady=5, relief="solid", bd=1, cursor="hand2").pack(side="left", padx=(0, 6))
        tk.Button(btns, text="Reset", command=self.clear_customer_form, bg=t["bg_input"], fg=t["text_secondary"], font=("Segoe UI", 9), padx=12, pady=5, relief="solid", bd=1, cursor="hand2").pack(side="right")

        table_card = self._make_card(parent, pad=14)
        table_card.pack(fill="both", expand=True)

        tk.Label(table_card, text="Customers Directory", bg=t["bg_surface"], fg=t["text_primary"], font=("Segoe UI", 11, "bold"), anchor="w").pack(fill="x", pady=(0, 8))

        tree_wrap = tk.Frame(table_card, bg=t["bg_surface"])
        tree_wrap.pack(fill="both", expand=True)
        cols = ("cust_id", "name", "phone", "email", "passport_no")
        self.tree_customers = ttk.Treeview(tree_wrap, columns=cols, show="headings", selectmode="browse")
        for col, text, w, anchor in [
            ("cust_id", "ID", 60, "center"),
            ("name", "Full Name", 240, "w"),
            ("phone", "Phone Number", 180, "center"),
            ("email", "Email Address", 280, "w"),
            ("passport_no", "Passport No.", 160, "center"),
        ]:
            self.tree_customers.heading(col, text=text)
            self.tree_customers.column(col, width=w, anchor=anchor)

        y_scroll = ttk.Scrollbar(tree_wrap, orient="vertical", command=self.tree_customers.yview)
        self.tree_customers.configure(yscrollcommand=y_scroll.set)
        self.tree_customers.pack(side="left", fill="both", expand=True)
        y_scroll.pack(side="right", fill="y")
        self.tree_customers.bind("<<TreeviewSelect>>", self.on_customer_select)

        self._update_regex_indicators()

    def _update_regex_indicators(self) -> None:
        t = self.t
        if self.lbl_phone_valid is not None:
            p = self.var_cust_phone.get().strip()
            if not p:
                self.lbl_phone_valid.config(text="")
            else:
                ok = bool(PHONE_REGEX.match(p)) and len(re.sub(r"\D", "", p)) >= 10
                self.lbl_phone_valid.config(text="Valid phone" if ok else "Invalid format", fg=t["success_fg"] if ok else t["danger_fg"])

        if self.lbl_email_valid is not None:
            em = self.var_cust_email.get().strip()
            if not em:
                self.lbl_email_valid.config(text="")
            else:
                ok = bool(EMAIL_REGEX.match(em))
                self.lbl_email_valid.config(text="Valid email" if ok else "Invalid email", fg=t["success_fg"] if ok else t["danger_fg"])

        if self.lbl_passport_valid is not None:
            pp = self.var_cust_passport.get().strip().upper()
            if not pp:
                self.lbl_passport_valid.config(text="")
            else:
                ok = bool(PASSPORT_REGEX.match(pp))
                self.lbl_passport_valid.config(text="Valid passport" if ok else "Invalid format", fg=t["success_fg"] if ok else t["danger_fg"])

    # ==========================================================================
    # VIEW 5: SQLITE & SCHEMA INSPECTOR
    # ==========================================================================
    def _build_deliverables_view(self, parent: tk.Frame) -> None:
        t = self.t
        schema_rows, counts, db_bytes = self.db.get_schema_info()

        top_card = self._make_card(parent, pad=18)
        top_card.pack(fill="x", pady=(0, 14))

        hdr = tk.Frame(top_card, bg=t["bg_surface"])
        hdr.pack(fill="x")
        left = tk.Frame(hdr, bg=t["bg_surface"])
        left.pack(side="left")
        tk.Label(left, text="Meridian Voyages — Pure-Python SQLite3 Database", bg=t["bg_surface"], fg=t["text_primary"], font=("Segoe UI", 13, "bold"), anchor="w").pack(anchor="w")
        tk.Label(left, text=f"Database Path: {self.db.db_path}", bg=t["bg_surface"], fg=t["text_muted"], font=("Consolas", 9), anchor="w").pack(anchor="w", pady=(2, 0))

        tk.Button(
            hdr,
            text="Export .db Backup",
            command=self._export_db_copy,
            bg=t["accent"],
            fg="#FFFFFF",
            font=("Segoe UI", 9, "bold"),
            padx=14,
            pady=7,
            relief="flat",
            cursor="hand2",
        ).pack(side="right")

        tk.Frame(top_card, bg=t["border_subtle"], height=1).pack(fill="x", pady=12)

        metrics = tk.Frame(top_card, bg=t["bg_surface"])
        metrics.pack(fill="x")
        for idx, (lbl, val) in enumerate([
            ("packages rows", str(counts["packages"])),
            ("customers rows", str(counts["customers"])),
            ("bookings rows", str(counts["bookings"])),
            ("travel_agency.db size", f"{db_bytes / 1024:.1f} KB"),
        ]):
            cell = tk.Frame(metrics, bg=t["bg_surface"])
            cell.pack(side="left", expand=True, fill="x", padx=(0 if idx == 0 else 10, 0))
            tk.Label(cell, text=lbl, bg=t["bg_surface"], fg=t["text_muted"], font=("Segoe UI", 9), anchor="w").pack(anchor="w")
            tk.Label(cell, text=val, bg=t["bg_surface"], fg=t["text_primary"], font=("Consolas", 14, "bold"), anchor="w").pack(anchor="w")

        schema_card = self._make_card(parent, pad=16)
        schema_card.pack(fill="both", expand=True)

        tk.Label(schema_card, text="SQLite Relational Schema (DDL from sqlite_master)", bg=t["bg_surface"], fg=t["text_primary"], font=("Segoe UI", 11, "bold"), anchor="w").pack(fill="x", pady=(0, 10))

        cols_wrap = tk.Frame(schema_card, bg=t["bg_surface"])
        cols_wrap.pack(fill="both", expand=True)
        for idx, row in enumerate(schema_rows):
            cols_wrap.columnconfigure(idx, weight=1)
            box = tk.Frame(cols_wrap, bg=t["bg_subtle"], padx=12, pady=12, highlightbackground=t["border_subtle"], highlightthickness=1)
            box.grid(row=0, column=idx, sticky="nsew", padx=(0 if idx == 0 else 8, 0))
            tk.Label(box, text=f"TABLE {row['name']}", bg=t["bg_subtle"], fg=t["accent_text"], font=("Consolas", 10, "bold"), anchor="w").pack(fill="x")
            tk.Label(
                box,
                text=row["sql"],
                bg=t["bg_subtle"],
                fg=t["text_secondary"],
                font=("Consolas", 8),
                justify="left",
                anchor="nw",
                wraplength=330,
            ).pack(fill="both", expand=True, pady=(6, 0))

    def _export_db_copy(self) -> None:
        dest = filedialog.asksaveasfilename(
            defaultextension=".db",
            initialfile="travel_agency.db",
            filetypes=[("SQLite Database", "*.db")],
        )
        if dest:
            shutil.copy2(self.db.db_path, dest)
            messagebox.showinfo("Database Exported", f"SQLite database copied to:\n{dest}")

    # ==========================================================================
    # DATA REFRESH & LIVE FARE CALCULATION
    # ==========================================================================
    def refresh_all_views(self) -> None:
        self.load_combobox_options()
        self._safe_load_bookings_table()
        self._safe_load_packages_table()
        self._safe_load_customers_table()
        self.recalculate_live_fare()

    def load_combobox_options(self) -> None:
        packages = self.db.get_all_packages()
        self.package_map = {f"{p['dest_name']} ({p['days_nights']})": p for p in packages}
        pkg_labels = list(self.package_map.keys())
        if hasattr(self, "cb_destination") and self.cb_destination.winfo_exists():
            self.cb_destination["values"] = pkg_labels
        if pkg_labels and self.var_pkg_choice.get() not in self.package_map:
            self.var_pkg_choice.set(pkg_labels[0])

        customers = self.db.get_all_customers()
        self.customer_map = {f"{c['name']} ({c['passport_no']})": c for c in customers}
        cust_labels = list(self.customer_map.keys())
        if hasattr(self, "cb_customer") and self.cb_customer.winfo_exists():
            self.cb_customer["values"] = cust_labels
        if cust_labels and self.var_cust_choice.get() not in self.customer_map:
            self.var_cust_choice.set(cust_labels[0])

    def _extract_hotel_tier(self) -> str:
        raw = self.var_hotel_rating.get()
        for tier_name in HOTEL_TIERS:
            if raw.startswith(tier_name):
                return tier_name
        return "4-Star Deluxe"

    def _on_fare_inputs_changed(self) -> None:
        if self.active_tab == "bookings" and self.fare_labels:
            self.recalculate_live_fare()

    def _safe_int(self, var: tk.IntVar, default: int = 0) -> int:
        try:
            return int(var.get())
        except (tk.TclError, ValueError):
            return default

    def _safe_float(self, text: str, default: float = 0.0) -> float:
        try:
            return float(text.strip()) if text.strip() else default
        except ValueError:
            return default

    def recalculate_live_fare(self) -> dict[str, float] | None:
        pkg = self.package_map.get(self.var_pkg_choice.get())
        if not pkg or not self.fare_labels:
            return None

        t = self.t
        hotel_tier = self._extract_hotel_tier()
        adults = max(1, self._safe_int(self.var_adults, 1))
        children = max(0, self._safe_int(self.var_children, 0))
        bd = calculate_fare_breakdown(
            base_price_pp=float(pkg["base_price_pp"]),
            hotel_rating=hotel_tier,
            adults=adults,
            children=children,
            flight_included=bool(self.var_flight.get()),
            visa_assistance=bool(self.var_visa.get()),
        )

        advance = max(0.0, self._safe_float(self.var_advance.get(), 0.0))
        balance = round(bd["total_fare"] - advance, 2)

        if self.fare_pkg_title_lbl is not None:
            self.fare_pkg_title_lbl.config(text=pkg["dest_name"])
        if self.fare_pkg_sub_lbl is not None:
            self.fare_pkg_sub_lbl.config(text=f"{pkg['days_nights']} · {pkg['highlights']}")

        self.fare_labels["adjusted_pp"].config(text=f"{format_inr(bd['adjusted_pp'])} ({bd['multiplier']:.2f}x)")
        self.fare_labels["adult_cost"].config(text=format_inr(bd["adult_cost"]))
        self.fare_labels["child_cost"].config(text=format_inr(bd["child_cost"]))
        self.fare_labels["flight_cost"].config(text=format_inr(bd["flight_cost"]))
        self.fare_labels["visa_cost"].config(text=format_inr(bd["visa_cost"]))
        self.fare_labels["subtotal"].config(text=format_inr(bd["subtotal"]))
        self.fare_labels["gst_amount"].config(text=format_inr(bd["gst_amount"]))
        self.fare_labels["total_fare"].config(text=format_inr(bd["total_fare"]))
        self.fare_labels["advance_paid"].config(text=format_inr(advance))
        self.fare_labels["balance"].config(
            text=format_inr(balance),
            fg=t["success_fg"] if balance <= 0 else t["warning_fg"],
        )
        return bd

    # ==========================================================================
    # BOOKINGS CRUD HANDLERS
    # ==========================================================================
    def _safe_load_bookings_table(self) -> None:
        if self.tree_bookings is None or not self.tree_bookings.winfo_exists():
            return
        for item in self.tree_bookings.get_children():
            self.tree_bookings.delete(item)

        rows = self.db.get_all_bookings(self.var_search.get(), self.var_status_filter.get())
        for r in rows:
            addons = []
            if r["flight_included"]:
                addons.append("Flight")
            if r["visa_assistance"]:
                addons.append("Visa")
            addon_str = " · ".join(addons) if addons else "Land Only"

            self.tree_bookings.insert(
                "",
                "end",
                iid=str(r["booking_id"]),
                values=(
                    f"#{r['booking_id']}",
                    r["dest_name"],
                    r["customer_name"],
                    r["travel_date"],
                    f"{r['adults']}A / {r['children']}C",
                    r["hotel_rating"],
                    addon_str,
                    format_inr(r["total_fare"]),
                    format_inr(r["advance_paid"]),
                    format_inr(r["balance"]),
                    r["status"],
                ),
            )
        if self.lbl_booking_count is not None:
            self.lbl_booking_count.config(
                text=f"{len(rows)} booking(s) · Click a row to edit or open its tax invoice"
            )

    def _validate_booking_inputs(self) -> tuple | None:
        pkg = self.package_map.get(self.var_pkg_choice.get())
        if not pkg:
            messagebox.showwarning("Validation Error", "Please select a valid Package Destination.")
            return None

        cust = self.customer_map.get(self.var_cust_choice.get())
        if not cust:
            messagebox.showwarning("Validation Error", "Please select a registered Customer.")
            return None

        date_err = validate_travel_date(self.var_travel_date.get())
        if date_err:
            messagebox.showwarning("Validation Error", date_err)
            return None

        try:
            adults = int(self.var_adults.get())
            children = int(self.var_children.get())
        except (tk.TclError, ValueError):
            messagebox.showwarning("Validation Error", "Adults and Children must be valid whole numbers.")
            return None

        if adults < 1 or children < 0:
            messagebox.showwarning("Validation Error", "At least 1 Adult is required and Children cannot be negative.")
            return None

        try:
            advance_paid = round(float(self.var_advance.get().strip()), 2)
        except ValueError:
            messagebox.showwarning("Validation Error", "Advance Paid must be a valid numeric amount.")
            return None

        if advance_paid < 0:
            messagebox.showwarning("Validation Error", "Advance Paid cannot be negative.")
            return None

        hotel_tier = self._extract_hotel_tier()
        bd = calculate_fare_breakdown(
            float(pkg["base_price_pp"]),
            hotel_tier,
            adults,
            children,
            bool(self.var_flight.get()),
            bool(self.var_visa.get()),
        )
        total_fare = bd["total_fare"]
        if advance_paid > total_fare:
            messagebox.showwarning(
                "Validation Error",
                f"Advance Paid ({format_inr(advance_paid)}) cannot exceed Total Fare ({format_inr(total_fare)}).",
            )
            return None

        balance = round(total_fare - advance_paid, 2)
        status = self.var_status.get()
        if balance == 0 and status == "Partial Paid":
            status = "Confirmed"

        return (
            pkg["package_id"],
            cust["cust_id"],
            self.var_travel_date.get().strip(),
            adults,
            children,
            total_fare,
            advance_paid,
            balance,
            status,
            hotel_tier,
            1 if self.var_flight.get() else 0,
            1 if self.var_visa.get() else 0,
        )

    def action_create_booking(self) -> None:
        validated = self._validate_booking_inputs()
        if not validated:
            return
        try:
            new_id = self.db.create_booking(*validated)
            self.clear_booking_form()
            messagebox.showinfo("Booking Confirmed", f"Booking #{new_id} created with Total Fare {format_inr(validated[5])}.")
        except sqlite3.Error as exc:
            messagebox.showerror("Database Error", f"Failed to create booking:\n{exc}")

    def action_update_booking(self) -> None:
        if self.selected_booking_id is None:
            messagebox.showwarning("Selection Required", "Select a booking row from the ledger first.")
            return
        validated = self._validate_booking_inputs()
        if not validated:
            return
        try:
            self.db.update_booking(self.selected_booking_id, *validated)
            self._safe_load_bookings_table()
            messagebox.showinfo("Booking Updated", f"Booking #{self.selected_booking_id} updated successfully!")
        except sqlite3.Error as exc:
            messagebox.showerror("Database Error", f"Failed to update booking:\n{exc}")

    def action_delete_booking(self) -> None:
        if self.selected_booking_id is None:
            messagebox.showwarning("Selection Required", "Select a booking row from the ledger to delete.")
            return
        if not messagebox.askyesno("Confirm Deletion", f"Permanently delete Booking #{self.selected_booking_id}?"):
            return
        try:
            self.db.delete_booking(self.selected_booking_id)
            self.clear_booking_form()
            messagebox.showinfo("Deleted", "Booking record deleted successfully.")
        except sqlite3.Error as exc:
            messagebox.showerror("Database Error", f"Failed to delete booking:\n{exc}")

    def on_booking_select(self, _event=None) -> None:
        if self.tree_bookings is None:
            return
        selection = self.tree_bookings.selection()
        if not selection:
            return
        booking_id = int(selection[0])
        if booking_id == self.selected_booking_id:
            return
        rows = self.db.get_all_bookings()
        record = next((r for r in rows if r["booking_id"] == booking_id), None)
        if not record:
            return

        self.selected_booking_id = booking_id
        self.var_pkg_choice.set(f"{record['dest_name']} ({record['days_nights']})")
        self.var_cust_choice.set(f"{record['customer_name']} ({record['passport_no']})")
        note = HOTEL_TIERS.get(record["hotel_rating"], (1.25, "+25% room upgrade"))[1]
        self.var_hotel_rating.set(f"{record['hotel_rating']} ({note})")
        self.var_travel_date.set(record["travel_date"])
        self.var_adults.set(record["adults"])
        self.var_children.set(record["children"])
        self.var_flight.set(bool(record["flight_included"]))
        self.var_visa.set(bool(record["visa_assistance"]))
        self.var_advance.set(f"{record['advance_paid']:.2f}")
        self.var_status.set(record["status"])
        self._render_shell()
        if self.tree_bookings is not None and self.tree_bookings.exists(str(booking_id)):
            self.tree_bookings.selection_set(str(booking_id))

    def clear_booking_form(self) -> None:
        self.selected_booking_id = None
        note = HOTEL_TIERS["4-Star Deluxe"][1]
        self.var_hotel_rating.set(f"4-Star Deluxe ({note})")
        self.var_travel_date.set("2026-12-20")
        self.var_adults.set(2)
        self.var_children.set(0)
        self.var_flight.set(False)
        self.var_visa.set(False)
        self.var_advance.set("15000")
        self.var_status.set("Partial Paid")
        self._render_shell()

    def action_open_selected_invoice(self) -> None:
        if self.selected_booking_id is not None:
            self.invoice_booking_id = self.selected_booking_id
            self.switch_tab("invoice")

    # ==========================================================================
    # PACKAGES CRUD HANDLERS
    # ==========================================================================
    def _safe_load_packages_table(self) -> None:
        if self.tree_packages is None or not self.tree_packages.winfo_exists():
            return
        for item in self.tree_packages.get_children():
            self.tree_packages.delete(item)
        for p in self.db.get_all_packages():
            self.tree_packages.insert(
                "", "end", iid=str(p["package_id"]),
                values=(f"#{p['package_id']}", p["dest_name"], p["days_nights"], format_inr(p["base_price_pp"]), p["highlights"]),
            )

    def on_package_select(self, _event=None) -> None:
        if self.tree_packages is None:
            return
        sel = self.tree_packages.selection()
        if not sel:
            return
        pkg_id = int(sel[0])
        if pkg_id == self.selected_package_id:
            return
        pkg = next((p for p in self.db.get_all_packages() if p["package_id"] == pkg_id), None)
        if pkg:
            self.selected_package_id = pkg_id
            self.var_pkg_dest.set(pkg["dest_name"])
            self.var_pkg_days.set(pkg["days_nights"])
            self.var_pkg_price.set(f"{pkg['base_price_pp']:.2f}")
            self.var_pkg_highlights.set(pkg["highlights"])
            self._render_shell()
            if self.tree_packages is not None and self.tree_packages.exists(str(pkg_id)):
                self.tree_packages.selection_set(str(pkg_id))

    def _validate_package_inputs(self) -> tuple | None:
        dest = self.var_pkg_dest.get().strip()
        days = self.var_pkg_days.get().strip()
        highlights = self.var_pkg_highlights.get().strip()
        if not dest or not days or not highlights:
            messagebox.showwarning("Validation Error", "Destination, Duration, and Highlights are all required.")
            return None
        try:
            price = round(float(self.var_pkg_price.get().strip()), 2)
            if price <= 0:
                raise ValueError
        except ValueError:
            messagebox.showwarning("Validation Error", "Base Price must be a positive number.")
            return None
        return (dest, days, price, highlights)

    def action_create_package(self) -> None:
        data = self._validate_package_inputs()
        if not data:
            return
        try:
            self.db.create_package(*data)
            self.clear_package_form()
            messagebox.showinfo("Package Added", f"Tour package '{data[0]}' created successfully!")
        except sqlite3.IntegrityError:
            messagebox.showerror("Duplicate Package", "A package with that destination name already exists.")
        except sqlite3.Error as exc:
            messagebox.showerror("Database Error", str(exc))

    def action_update_package(self) -> None:
        if self.selected_package_id is None:
            messagebox.showwarning("Selection Required", "Select a package row from the table first.")
            return
        data = self._validate_package_inputs()
        if not data:
            return
        try:
            self.db.update_package(self.selected_package_id, *data)
            self.refresh_all_views()
            messagebox.showinfo("Package Updated", "Package details updated successfully!")
        except sqlite3.Error as exc:
            messagebox.showerror("Database Error", str(exc))

    def action_delete_package(self) -> None:
        if self.selected_package_id is None:
            messagebox.showwarning("Selection Required", "Select a package row to delete.")
            return
        if not messagebox.askyesno("Confirm Deletion", "Delete the selected tour package?"):
            return
        try:
            self.db.delete_package(self.selected_package_id)
            self.clear_package_form()
            messagebox.showinfo("Deleted", "Package deleted successfully.")
        except sqlite3.IntegrityError:
            messagebox.showerror("Cannot Delete", "This package is linked to existing bookings and cannot be deleted.")
        except sqlite3.Error as exc:
            messagebox.showerror("Database Error", str(exc))

    def clear_package_form(self) -> None:
        self.selected_package_id = None
        self.var_pkg_dest.set("")
        self.var_pkg_days.set("")
        self.var_pkg_price.set("")
        self.var_pkg_highlights.set("")
        self._render_shell()

    # ==========================================================================
    # CUSTOMERS CRUD HANDLERS
    # ==========================================================================
    def _safe_load_customers_table(self) -> None:
        if self.tree_customers is None or not self.tree_customers.winfo_exists():
            return
        for item in self.tree_customers.get_children():
            self.tree_customers.delete(item)
        for c in self.db.get_all_customers():
            self.tree_customers.insert(
                "", "end", iid=str(c["cust_id"]),
                values=(f"#{c['cust_id']}", c["name"], c["phone"], c["email"], c["passport_no"]),
            )

    def on_customer_select(self, _event=None) -> None:
        if self.tree_customers is None:
            return
        sel = self.tree_customers.selection()
        if not sel:
            return
        cust_id = int(sel[0])
        if cust_id == self.selected_customer_id:
            return
        cust = next((c for c in self.db.get_all_customers() if c["cust_id"] == cust_id), None)
        if cust:
            self.selected_customer_id = cust_id
            self.var_cust_name.set(cust["name"])
            self.var_cust_phone.set(cust["phone"])
            self.var_cust_email.set(cust["email"])
            self.var_cust_passport.set(cust["passport_no"])
            self._render_shell()
            if self.tree_customers is not None and self.tree_customers.exists(str(cust_id)):
                self.tree_customers.selection_set(str(cust_id))

    def action_create_customer(self) -> None:
        name = self.var_cust_name.get()
        phone = self.var_cust_phone.get()
        email = self.var_cust_email.get()
        passport = self.var_cust_passport.get()
        err = validate_customer_fields(name, phone, email, passport)
        if err:
            messagebox.showwarning("Regex Validation Error", err)
            return
        try:
            self.db.create_customer(name, phone, email, passport)
            self.clear_customer_form()
            messagebox.showinfo("Customer Registered", f"Customer '{name.strip()}' saved to SQLite database!")
        except sqlite3.IntegrityError:
            messagebox.showerror("Duplicate Record", "Email or Passport Number already exists.")
        except sqlite3.Error as exc:
            messagebox.showerror("Database Error", str(exc))

    def action_update_customer(self) -> None:
        if self.selected_customer_id is None:
            messagebox.showwarning("Selection Required", "Select a customer row from the table first.")
            return
        name = self.var_cust_name.get()
        phone = self.var_cust_phone.get()
        email = self.var_cust_email.get()
        passport = self.var_cust_passport.get()
        err = validate_customer_fields(name, phone, email, passport)
        if err:
            messagebox.showwarning("Regex Validation Error", err)
            return
        try:
            self.db.update_customer(self.selected_customer_id, name, phone, email, passport)
            self.refresh_all_views()
            messagebox.showinfo("Customer Updated", "Customer record updated successfully!")
        except sqlite3.IntegrityError:
            messagebox.showerror("Duplicate Record", "Email or Passport Number belongs to another customer.")
        except sqlite3.Error as exc:
            messagebox.showerror("Database Error", str(exc))

    def action_delete_customer(self) -> None:
        if self.selected_customer_id is None:
            messagebox.showwarning("Selection Required", "Select a customer row to delete.")
            return
        if not messagebox.askyesno("Confirm Deletion", "Delete the selected customer?"):
            return
        try:
            self.db.delete_customer(self.selected_customer_id)
            self.clear_customer_form()
            messagebox.showinfo("Deleted", "Customer deleted successfully.")
        except sqlite3.IntegrityError:
            messagebox.showerror("Cannot Delete", "This customer has existing bookings and cannot be deleted.")
        except sqlite3.Error as exc:
            messagebox.showerror("Database Error", str(exc))

    def clear_customer_form(self) -> None:
        self.selected_customer_id = None
        self.var_cust_name.set("")
        self.var_cust_phone.set("")
        self.var_cust_email.set("")
        self.var_cust_passport.set("")
        self._render_shell()


if __name__ == "__main__":
    database = TravelDatabase(DB_FILE)
    if "--init-db" in sys.argv:
        print(f"SQLite database initialized at: {DB_FILE}")
    elif not TK_AVAILABLE:
        raise SystemExit("Tkinter is not available in this headless environment. Run on desktop Python with Tk support.")
    else:
        app = TravelAgencyApp(database)
        app.mainloop()
