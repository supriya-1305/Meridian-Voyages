import { Download, Printer } from 'lucide-react';
import type { Booking } from '../types';
import { calculateFareBreakdown, formatINR } from '../utils/fare';

interface InvoiceStudioProps {
  bookings: Booking[];
  selectedBookingId: number | null;
  onSelectBooking: (bookingId: number) => void;
}

export function InvoiceStudio({ bookings, selectedBookingId, onSelectBooking }: InvoiceStudioProps) {
  const activeBooking =
    bookings.find((b) => b.booking_id === selectedBookingId) ?? bookings[0] ?? null;

  if (!activeBooking) {
    return (
      <div className="rounded-lg border border-[var(--border-color)] bg-[var(--bg-surface)] p-10 text-center">
        <h2 className="text-base font-semibold text-[var(--text-primary)]">
          No Bookings Available for Invoicing
        </h2>
        <p className="mt-1 text-sm text-[var(--text-muted)]">
          Create a tour package booking first to generate an itemized tax invoice.
        </p>
      </div>
    );
  }

  const breakdown = calculateFareBreakdown(
    activeBooking.base_price_pp,
    activeBooking.hotel_rating,
    activeBooking.adults,
    activeBooking.children,
    Boolean(activeBooking.flight_included),
    Boolean(activeBooking.visa_assistance)
  );

  const invoiceNo = `INV-2026-${String(activeBooking.booking_id).padStart(4, '0')}`;

  function handleDownloadTxt() {
    if (!activeBooking) return;
    const lines = [
      '================================================================',
      '                 MERIDIAN VOYAGES — TAX INVOICE                 ',
      '================================================================',
      `Invoice No.    : ${invoiceNo}`,
      `Booking ID     : #${activeBooking.booking_id}`,
      `Booking Status : ${activeBooking.status}`,
      '----------------------------------------------------------------',
      'CUSTOMER DETAILS',
      `  Name         : ${activeBooking.customer_name}`,
      `  Phone        : ${activeBooking.customer_phone}`,
      `  Email        : ${activeBooking.customer_email}`,
      `  Passport No. : ${activeBooking.passport_no}`,
      '----------------------------------------------------------------',
      'TOUR PACKAGE DETAILS',
      `  Destination  : ${activeBooking.dest_name} (${activeBooking.days_nights})`,
      `  Travel Date  : ${activeBooking.travel_date}`,
      `  Hotel Tier   : ${activeBooking.hotel_rating} (${breakdown.multiplier.toFixed(2)}x)`,
      `  Travelers    : ${activeBooking.adults} Adult(s), ${activeBooking.children} Child(ren)`,
      `  Flight Inc.  : ${activeBooking.flight_included ? 'Yes' : 'No'}`,
      `  Visa Assist  : ${activeBooking.visa_assistance ? 'Yes' : 'No'}`,
      '----------------------------------------------------------------',
      'ITEMIZED FARE BREAKDOWN',
      `  Adult Fare (${activeBooking.adults} x ${formatINR(breakdown.adjustedPp)}) : ${formatINR(breakdown.adultCost)}`,
      `  Child Fare (${activeBooking.children} x 70%) : ${formatINR(breakdown.childCost)}`,
      `  Flight Add-on : ${formatINR(breakdown.flightCost)}`,
      `  Visa Assistance : ${formatINR(breakdown.visaCost)}`,
      `  Taxable Subtotal : ${formatINR(breakdown.subtotal)}`,
      `  Tour Operator GST (5%) : ${formatINR(breakdown.gstAmount)}`,
      '----------------------------------------------------------------',
      `  TOTAL FARE      : ${formatINR(activeBooking.total_fare)}`,
      `  ADVANCE PAID    : ${formatINR(activeBooking.advance_paid)}`,
      `  BALANCE PAYABLE : ${formatINR(activeBooking.balance)}`,
      '================================================================',
      'Prepared by: R Supuriya (25PG00185) | Meridian Voyages',
    ].join('\n');

    const blob = new Blob([lines], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `${invoiceNo}.txt`;
    link.click();
    URL.revokeObjectURL(url);
  }

  return (
    <div className="space-y-5">
      {/* Toolbar */}
      <div className="no-print flex flex-wrap items-center justify-between gap-4 rounded-lg border border-[var(--border-color)] bg-[var(--bg-surface)] px-5 py-4">
        <div className="flex items-center gap-3">
          <label htmlFor="invoice-booking-picker" className="text-sm font-medium text-[var(--text-secondary)]">
            Select Booking:
          </label>
          <select
            id="invoice-booking-picker"
            value={activeBooking.booking_id}
            onChange={(e) => onSelectBooking(Number(e.target.value))}
            className="rounded-md border border-[var(--border-color)] bg-[var(--bg-input)] px-3 py-1.5 text-sm text-[var(--text-primary)] focus:border-[var(--accent)] focus:outline-none"
          >
            {bookings.map((b) => (
              <option key={b.booking_id} value={b.booking_id}>
                #{b.booking_id} — {b.customer_name} · {b.dest_name} ({b.travel_date})
              </option>
            ))}
          </select>
        </div>

        <div className="flex items-center gap-2.5">
          <button
            type="button"
            onClick={handleDownloadTxt}
            className="inline-flex items-center gap-1.5 rounded-md border border-[var(--border-color)] bg-[var(--bg-input)] px-4 py-2 text-sm font-medium text-[var(--text-primary)] hover:bg-[var(--bg-subtle)] transition-colors whitespace-nowrap shrink-0"
          >
            <Download className="h-4 w-4" />
            Export Receipt (.txt)
          </button>
          <button
            type="button"
            onClick={() => window.print()}
            className="inline-flex items-center gap-1.5 rounded-md bg-[var(--accent)] hover:bg-[var(--accent-hover)] px-4 py-2 text-sm font-medium text-white transition-colors whitespace-nowrap shrink-0"
          >
            <Printer className="h-4 w-4" />
            Print / Save PDF
          </button>
        </div>
      </div>

      {/* Printable Invoice Document */}
      <article className="print-container mx-auto max-w-4xl rounded-lg border border-[var(--border-color)] bg-[var(--bg-surface)] p-8 sm:p-10">
        <header className="flex flex-col gap-4 border-b border-[var(--border-subtle)] pb-6 sm:flex-row sm:items-start sm:justify-between">
          <div>
            <p className="text-xs font-medium text-[var(--text-muted)]">Tax Invoice & Tour Confirmation</p>
            <h1 className="mt-1 text-2xl font-bold tracking-tight text-[var(--accent-text)]">
              Meridian Voyages
            </h1>
            <p className="mt-1 text-sm text-[var(--text-secondary)]">
              Bengaluru Tour Operations Desk · GSTIN 29AABCM4821K1Z5
            </p>
          </div>
          <div className="sm:text-right">
            <div className="font-mono text-lg font-semibold text-[var(--text-primary)]">{invoiceNo}</div>
            <div className="mt-1 text-xs text-[var(--text-muted)]">
              Booking ID #{activeBooking.booking_id} · Status: {activeBooking.status}
            </div>
            <div className="mt-0.5 font-mono text-xs text-[var(--text-muted)]">
              Departure: {activeBooking.travel_date}
            </div>
          </div>
        </header>

        <div className="mt-6 grid grid-cols-1 gap-6 border-b border-[var(--border-subtle)] pb-6 sm:grid-cols-2">
          <div>
            <h2 className="text-xs font-semibold uppercase tracking-wider text-[var(--text-muted)]">
              Billed To (Traveler)
            </h2>
            <p className="mt-2 text-base font-semibold text-[var(--text-primary)]">
              {activeBooking.customer_name}
            </p>
            <p className="mt-1 text-sm text-[var(--text-secondary)]">Phone: {activeBooking.customer_phone}</p>
            <p className="text-sm text-[var(--text-secondary)]">Email: {activeBooking.customer_email}</p>
            <p className="mt-1 font-mono text-xs text-[var(--text-muted)]">
              Passport No: {activeBooking.passport_no}
            </p>
          </div>

          <div>
            <h2 className="text-xs font-semibold uppercase tracking-wider text-[var(--text-muted)]">
              Tour Package Summary
            </h2>
            <p className="mt-2 text-base font-semibold text-[var(--text-primary)]">
              {activeBooking.dest_name}
            </p>
            <p className="mt-1 text-sm text-[var(--text-secondary)]">
              Duration: {activeBooking.days_nights} · Hotel Tier: {activeBooking.hotel_rating}
            </p>
            <p className="text-sm text-[var(--text-secondary)]">
              Party Size: {activeBooking.adults} Adult(s), {activeBooking.children} Child(ren)
            </p>
            <p className="mt-1 text-xs text-[var(--text-muted)]">{activeBooking.highlights}</p>
          </div>
        </div>

        <div className="mt-6 overflow-x-auto">
          <table className="w-full border-collapse text-left text-sm">
            <thead>
              <tr className="border-b border-[var(--border-subtle)] text-xs font-semibold text-[var(--text-secondary)]">
                <th className="py-2.5 pr-4">Line Item Description</th>
                <th className="py-2.5 px-4 text-right">Quantity / Rate</th>
                <th className="py-2.5 pl-4 text-right">Amount (INR)</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--border-subtle)]">
              <tr>
                <td className="py-3 pr-4">
                  <div className="font-medium text-[var(--text-primary)]">
                    Adult Tour Package ({activeBooking.hotel_rating})
                  </div>
                  <div className="text-xs text-[var(--text-muted)]">
                    Base {formatINR(activeBooking.base_price_pp)} × {breakdown.multiplier.toFixed(2)}x hotel tier
                  </div>
                </td>
                <td className="py-3 px-4 text-right font-mono text-xs text-[var(--text-secondary)] tabular-nums">
                  {activeBooking.adults} × {formatINR(breakdown.adjustedPp)}
                </td>
                <td className="py-3 pl-4 text-right font-mono font-medium text-[var(--text-primary)] tabular-nums">
                  {formatINR(breakdown.adultCost)}
                </td>
              </tr>

              <tr>
                <td className="py-3 pr-4">
                  <div className="font-medium text-[var(--text-primary)]">
                    Child Tour Package (30% Discount)
                  </div>
                  <div className="text-xs text-[var(--text-muted)]">
                    Billed at 70% of adjusted per-person rate
                  </div>
                </td>
                <td className="py-3 px-4 text-right font-mono text-xs text-[var(--text-secondary)] tabular-nums">
                  {activeBooking.children} × {formatINR(breakdown.adjustedPp * 0.7)}
                </td>
                <td className="py-3 pl-4 text-right font-mono font-medium text-[var(--text-primary)] tabular-nums">
                  {formatINR(breakdown.childCost)}
                </td>
              </tr>

              <tr>
                <td className="py-3 pr-4">
                  <div className="font-medium text-[var(--text-primary)]">Return Airfare Inclusion</div>
                  <div className="text-xs text-[var(--text-muted)]">
                    {activeBooking.flight_included ? 'Included for all travelers' : 'Not requested'}
                  </div>
                </td>
                <td className="py-3 px-4 text-right font-mono text-xs text-[var(--text-secondary)] tabular-nums">
                  {activeBooking.flight_included ? `${activeBooking.adults + activeBooking.children} pax` : '—'}
                </td>
                <td className="py-3 pl-4 text-right font-mono font-medium text-[var(--text-primary)] tabular-nums">
                  {formatINR(breakdown.flightCost)}
                </td>
              </tr>

              <tr>
                <td className="py-3 pr-4">
                  <div className="font-medium text-[var(--text-primary)]">
                    Visa Processing & Documentation
                  </div>
                  <div className="text-xs text-[var(--text-muted)]">
                    {activeBooking.visa_assistance ? 'Assisted consular filing included' : 'Not requested'}
                  </div>
                </td>
                <td className="py-3 px-4 text-right font-mono text-xs text-[var(--text-secondary)] tabular-nums">
                  {activeBooking.visa_assistance ? `${activeBooking.adults + activeBooking.children} pax` : '—'}
                </td>
                <td className="py-3 pl-4 text-right font-mono font-medium text-[var(--text-primary)] tabular-nums">
                  {formatINR(breakdown.visaCost)}
                </td>
              </tr>
            </tbody>
          </table>
        </div>

        <div className="mt-6 flex justify-end">
          <dl className="w-full max-w-xs space-y-2 text-sm">
            <div className="flex items-center justify-between text-[var(--text-secondary)]">
              <dt>Taxable Subtotal</dt>
              <dd className="font-mono tabular-nums">{formatINR(breakdown.subtotal)}</dd>
            </div>
            <div className="flex items-center justify-between text-[var(--text-secondary)]">
              <dt>Tour Operator GST (5%)</dt>
              <dd className="font-mono tabular-nums">{formatINR(breakdown.gstAmount)}</dd>
            </div>
            <div className="flex items-center justify-between border-t border-[var(--border-subtle)] pt-2 font-semibold text-[var(--text-primary)]">
              <dt>Total Package Fare</dt>
              <dd className="font-mono text-base tabular-nums">{formatINR(activeBooking.total_fare)}</dd>
            </div>
            <div className="flex items-center justify-between text-emerald-700 dark:text-emerald-400">
              <dt>Advance Paid</dt>
              <dd className="font-mono tabular-nums">{formatINR(activeBooking.advance_paid)}</dd>
            </div>
            <div className="flex items-center justify-between border-t border-[var(--border-subtle)] pt-2 font-bold text-[var(--accent-text)]">
              <dt>Balance Payable</dt>
              <dd className="font-mono text-base tabular-nums">{formatINR(activeBooking.balance)}</dd>
            </div>
          </dl>
        </div>

        <footer className="mt-10 border-t border-[var(--border-subtle)] pt-4 text-xs text-[var(--text-muted)] flex flex-wrap items-center justify-between gap-2">
          <span>Meridian Voyages · Tour Package Tax Invoice</span>
          <span>Authorized Signatory · Bengaluru Operations Desk</span>
        </footer>
      </article>
    </div>
  );
}
