import { useEffect, useMemo, useState } from 'react';
import { FileText, Minus, Plus, Search, Trash2, UserPlus } from 'lucide-react';
import type {
  AlertDialogState,
  Booking,
  BookingStatus,
  Customer,
  HotelTier,
  TourPackage,
} from '../types';
import {
  calculateFareBreakdown,
  FLIGHT_FEE_PER_TRAVELER,
  formatINR,
  HOTEL_TIERS,
  validateTravelDate,
  VISA_FEE_PER_TRAVELER,
} from '../utils/fare';

interface BookingsDeskProps {
  packages: TourPackage[];
  customers: Customer[];
  bookings: Booking[];
  loading: boolean;
  onRefresh: () => Promise<void>;
  onAlert: (dialog: Omit<AlertDialogState, 'open'>) => void;
  onOpenInvoice: (bookingId: number) => void;
  onQuickAddCustomer: () => void;
}

const STATUS_OPTIONS: BookingStatus[] = ['Confirmed', 'Partial Paid', 'Pending', 'Cancelled'];
const FILTER_TABS: Array<'All' | BookingStatus> = ['All', 'Confirmed', 'Partial Paid', 'Pending', 'Cancelled'];

function statusStyle(status: BookingStatus): string {
  switch (status) {
    case 'Confirmed':
      return 'text-emerald-800 bg-emerald-50 border-emerald-200 dark:text-emerald-300 dark:bg-emerald-950/60 dark:border-emerald-800';
    case 'Partial Paid':
      return 'text-amber-800 bg-amber-50 border-amber-200 dark:text-amber-300 dark:bg-amber-950/60 dark:border-amber-800';
    case 'Pending':
      return 'text-[var(--text-secondary)] bg-[var(--bg-subtle)] border-[var(--border-color)]';
    case 'Cancelled':
      return 'text-red-800 bg-red-50 border-red-200 dark:text-red-300 dark:bg-red-950/60 dark:border-red-800';
  }
}

export function BookingsDesk({
  packages,
  customers,
  bookings,
  loading,
  onRefresh,
  onAlert,
  onOpenInvoice,
  onQuickAddCustomer,
}: BookingsDeskProps) {
  const [selectedBookingId, setSelectedBookingId] = useState<number | null>(null);
  const [packageId, setPackageId] = useState<number>(0);
  const [custId, setCustId] = useState<number>(0);
  const [hotelRating, setHotelRating] = useState<HotelTier>('4-Star Deluxe');
  const [travelDate, setTravelDate] = useState<string>('2026-12-20');
  const [adults, setAdults] = useState<number>(2);
  const [children, setChildren] = useState<number>(0);
  const [flightIncluded, setFlightIncluded] = useState<boolean>(false);
  const [visaAssistance, setVisaAssistance] = useState<boolean>(false);
  const [advancePaid, setAdvancePaid] = useState<string>('15000');
  const [status, setStatus] = useState<BookingStatus>('Partial Paid');

  const [searchTerm, setSearchTerm] = useState<string>('');
  const [statusFilter, setStatusFilter] = useState<'All' | BookingStatus>('All');
  const [submitting, setSubmitting] = useState<boolean>(false);

  useEffect(() => {
    if (packages.length > 0 && !packages.some((p) => p.package_id === packageId)) {
      setPackageId(packages[0].package_id);
    }
  }, [packages, packageId]);

  useEffect(() => {
    if (customers.length > 0 && !customers.some((c) => c.cust_id === custId)) {
      setCustId(customers[0].cust_id);
    }
  }, [customers, custId]);

  const activePackage = useMemo(
    () => packages.find((p) => p.package_id === packageId) ?? null,
    [packages, packageId]
  );

  const breakdown = useMemo(() => {
    const base = activePackage ? activePackage.base_price_pp : 0;
    return calculateFareBreakdown(base, hotelRating, adults, children, flightIncluded, visaAssistance);
  }, [activePackage, hotelRating, adults, children, flightIncluded, visaAssistance]);

  const parsedAdvance = useMemo(() => {
    const val = Number(advancePaid);
    return Number.isFinite(val) && val >= 0 ? val : 0;
  }, [advancePaid]);

  const balancePayable = useMemo(
    () => Math.round((breakdown.totalFare - parsedAdvance) * 100) / 100,
    [breakdown.totalFare, parsedAdvance]
  );

  const filteredBookings = useMemo(() => {
    const q = searchTerm.trim().toLowerCase();
    return bookings.filter((b) => {
      if (statusFilter !== 'All' && b.status !== statusFilter) return false;
      if (!q) return true;
      return (
        b.dest_name.toLowerCase().includes(q) ||
        b.customer_name.toLowerCase().includes(q) ||
        b.passport_no.toLowerCase().includes(q) ||
        String(b.booking_id).includes(q)
      );
    });
  }, [bookings, searchTerm, statusFilter]);

  function clearForm() {
    setSelectedBookingId(null);
    if (packages.length > 0) setPackageId(packages[0].package_id);
    if (customers.length > 0) setCustId(customers[0].cust_id);
    setHotelRating('4-Star Deluxe');
    setTravelDate('2026-12-20');
    setAdults(2);
    setChildren(0);
    setFlightIncluded(false);
    setVisaAssistance(false);
    setAdvancePaid('15000');
    setStatus('Partial Paid');
  }

  function loadBookingIntoForm(b: Booking) {
    setSelectedBookingId(b.booking_id);
    setPackageId(b.package_id);
    setCustId(b.cust_id);
    setHotelRating(b.hotel_rating);
    setTravelDate(b.travel_date);
    setAdults(b.adults);
    setChildren(b.children);
    setFlightIncluded(Boolean(b.flight_included));
    setVisaAssistance(Boolean(b.visa_assistance));
    setAdvancePaid(String(b.advance_paid));
    setStatus(b.status);
  }

  function validateForm(): boolean {
    if (!packageId || !activePackage) {
      onAlert({ tone: 'warning', title: 'Package Required', message: 'Please select a Package Destination.' });
      return false;
    }
    if (!custId) {
      onAlert({ tone: 'warning', title: 'Customer Required', message: 'Please select or register a Customer.' });
      return false;
    }
    const dateErr = validateTravelDate(travelDate);
    if (dateErr) {
      onAlert({ tone: 'warning', title: 'Invalid Travel Date', message: dateErr });
      return false;
    }
    if (adults < 1 || children < 0) {
      onAlert({ tone: 'warning', title: 'Invalid Travelers', message: 'At least 1 adult is required.' });
      return false;
    }
    const advNum = Number(advancePaid);
    if (advancePaid.trim() === '' || !Number.isFinite(advNum) || advNum < 0) {
      onAlert({ tone: 'warning', title: 'Invalid Advance Amount', message: 'Advance Paid must be a valid non-negative number.' });
      return false;
    }
    if (advNum > breakdown.totalFare) {
      onAlert({
        tone: 'warning',
        title: 'Advance Exceeds Fare',
        message: `Advance Paid (${formatINR(advNum)}) cannot exceed Total Fare (${formatINR(breakdown.totalFare)}).`,
      });
      return false;
    }
    return true;
  }

  async function handleCreate() {
    if (!validateForm()) return;
    setSubmitting(true);
    try {
      const res = await fetch('/api/bookings', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          package_id: packageId,
          cust_id: custId,
          travel_date: travelDate.trim(),
          adults,
          children,
          advance_paid: Number(advancePaid),
          status,
          hotel_rating: hotelRating,
          flight_included: flightIncluded,
          visa_assistance: visaAssistance,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        onAlert({ tone: 'error', title: 'Booking Failed', message: data.error || 'Could not create booking.' });
        return;
      }
      await onRefresh();
      clearForm();
      onAlert({
        tone: 'info',
        title: 'Booking Confirmed',
        message: `Booking #${data.booking_id} created with Total Fare ${formatINR(data.total_fare)}.`,
      });
    } finally {
      setSubmitting(false);
    }
  }

  async function handleUpdate() {
    if (selectedBookingId === null) {
      onAlert({ tone: 'warning', title: 'No Selection', message: 'Click a booking row in the ledger below to edit it.' });
      return;
    }
    if (!validateForm()) return;
    setSubmitting(true);
    try {
      const res = await fetch(`/api/bookings/${selectedBookingId}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          package_id: packageId,
          cust_id: custId,
          travel_date: travelDate.trim(),
          adults,
          children,
          advance_paid: Number(advancePaid),
          status,
          hotel_rating: hotelRating,
          flight_included: flightIncluded,
          visa_assistance: visaAssistance,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        onAlert({ tone: 'error', title: 'Update Failed', message: data.error || 'Could not update booking.' });
        return;
      }
      await onRefresh();
      onAlert({
        tone: 'info',
        title: 'Booking Updated',
        message: `Booking #${selectedBookingId} updated. Revised Total Fare: ${formatINR(data.total_fare)}.`,
      });
    } finally {
      setSubmitting(false);
    }
  }

  function handleDeletePrompt() {
    if (selectedBookingId === null) {
      onAlert({ tone: 'warning', title: 'No Selection', message: 'Select a booking row in the ledger to delete.' });
      return;
    }
    const targetId = selectedBookingId;
    onAlert({
      tone: 'confirm',
      title: `Delete Booking #${targetId}`,
      message: `Are you sure you want to permanently remove Booking #${targetId} from the SQLite database?`,
      confirmLabel: 'Delete Booking',
      onConfirm: async () => {
        const res = await fetch(`/api/bookings/${targetId}`, { method: 'DELETE' });
        if (!res.ok) {
          const data = await res.json();
          onAlert({ tone: 'error', title: 'Delete Failed', message: data.error || 'Could not delete booking.' });
          return;
        }
        clearForm();
        await onRefresh();
      },
    });
  }

  return (
    <div className="space-y-6">
      {/* Top 2-Column Split: Booking Configuration + Live Fare Summary */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12 items-stretch">
        {/* Left: Form */}
        <section className="lg:col-span-7 rounded-lg border border-[var(--border-color)] bg-[var(--bg-surface)] p-6 flex flex-col justify-between">
          <div>
            <div className="flex flex-wrap items-center justify-between gap-2 pb-4 border-b border-[var(--border-subtle)]">
              <div>
                <h2 className="text-base font-semibold text-[var(--text-primary)]">
                  {selectedBookingId ? `Edit Booking #${selectedBookingId}` : 'New Tour Package Booking'}
                </h2>
                <p className="text-xs text-[var(--text-muted)] mt-0.5">
                  Parameterized SQLite CRUD · Comboboxes, Spinboxes, and Add-on Checkbuttons
                </p>
              </div>
              {selectedBookingId && (
                <button
                  type="button"
                  onClick={clearForm}
                  className="text-xs font-medium text-[var(--accent-text)] hover:underline underline-offset-4 whitespace-nowrap shrink-0"
                >
                  Switch to New Booking
                </button>
              )}
            </div>

            <div className="mt-5 grid grid-cols-1 gap-4 sm:grid-cols-2">
              {/* Package Destination Combobox */}
              <div>
                <label htmlFor="pkg-select" className="block text-xs font-medium text-[var(--text-secondary)] mb-1.5">
                  Package Destination
                </label>
                <select
                  id="pkg-select"
                  value={packageId}
                  onChange={(e) => setPackageId(Number(e.target.value))}
                  className="w-full rounded-md border border-[var(--border-color)] bg-[var(--bg-input)] px-3 py-2 text-sm text-[var(--text-primary)] focus:border-[var(--accent)] focus:outline-none focus:ring-1 focus:ring-[var(--accent)]"
                >
                  {packages.map((p) => (
                    <option key={p.package_id} value={p.package_id}>
                      {p.dest_name} ({p.days_nights})
                    </option>
                  ))}
                </select>
              </div>

              {/* Hotel Star Rating Combobox */}
              <div>
                <label htmlFor="hotel-select" className="block text-xs font-medium text-[var(--text-secondary)] mb-1.5">
                  Hotel Star Rating
                </label>
                <select
                  id="hotel-select"
                  value={hotelRating}
                  onChange={(e) => setHotelRating(e.target.value as HotelTier)}
                  className="w-full rounded-md border border-[var(--border-color)] bg-[var(--bg-input)] px-3 py-2 text-sm text-[var(--text-primary)] focus:border-[var(--accent)] focus:outline-none focus:ring-1 focus:ring-[var(--accent)]"
                >
                  {HOTEL_TIERS.map((tier) => (
                    <option key={tier.label} value={tier.label}>
                      {tier.label} ({tier.note})
                    </option>
                  ))}
                </select>
              </div>

              {/* Customer Selector */}
              <div>
                <div className="flex items-center justify-between mb-1.5">
                  <label htmlFor="cust-select" className="block text-xs font-medium text-[var(--text-secondary)]">
                    Registered Customer
                  </label>
                  <button
                    type="button"
                    onClick={onQuickAddCustomer}
                    className="inline-flex items-center gap-1 text-xs font-medium text-[var(--accent-text)] hover:underline whitespace-nowrap shrink-0"
                  >
                    <UserPlus className="h-3.5 w-3.5" />
                    Register New
                  </button>
                </div>
                <select
                  id="cust-select"
                  value={custId}
                  onChange={(e) => setCustId(Number(e.target.value))}
                  className="w-full rounded-md border border-[var(--border-color)] bg-[var(--bg-input)] px-3 py-2 text-sm text-[var(--text-primary)] focus:border-[var(--accent)] focus:outline-none focus:ring-1 focus:ring-[var(--accent)]"
                >
                  {customers.map((c) => (
                    <option key={c.cust_id} value={c.cust_id}>
                      {c.name} ({c.passport_no})
                    </option>
                  ))}
                </select>
              </div>

              {/* Travel Date */}
              <div>
                <label htmlFor="travel-date" className="block text-xs font-medium text-[var(--text-secondary)] mb-1.5">
                  Travel Date (YYYY-MM-DD)
                </label>
                <input
                  id="travel-date"
                  type="date"
                  value={travelDate}
                  onChange={(e) => setTravelDate(e.target.value)}
                  className="w-full rounded-md border border-[var(--border-color)] bg-[var(--bg-input)] px-3 py-2 font-mono text-sm text-[var(--text-primary)] focus:border-[var(--accent)] focus:outline-none focus:ring-1 focus:ring-[var(--accent)]"
                />
              </div>

              {/* Spinbox: Adults */}
              <div>
                <label className="block text-xs font-medium text-[var(--text-secondary)] mb-1.5">
                  Adults (12+ yrs)
                </label>
                <div className="flex items-center rounded-md border border-[var(--border-color)] bg-[var(--bg-input)]">
                  <button
                    type="button"
                    aria-label="Decrease adults"
                    onClick={() => setAdults((v) => Math.max(1, v - 1))}
                    className="px-3 py-2 text-[var(--text-secondary)] hover:bg-[var(--bg-subtle)] border-r border-[var(--border-subtle)]"
                  >
                    <Minus className="h-4 w-4" />
                  </button>
                  <input
                    type="number"
                    min={1}
                    max={20}
                    value={adults}
                    onChange={(e) => setAdults(Math.max(1, Math.min(20, Number(e.target.value) || 1)))}
                    className="w-full bg-transparent text-center font-mono text-sm font-medium text-[var(--text-primary)] py-2 focus:outline-none tabular-nums"
                  />
                  <button
                    type="button"
                    aria-label="Increase adults"
                    onClick={() => setAdults((v) => Math.min(20, v + 1))}
                    className="px-3 py-2 text-[var(--text-secondary)] hover:bg-[var(--bg-subtle)] border-l border-[var(--border-subtle)]"
                  >
                    <Plus className="h-4 w-4" />
                  </button>
                </div>
              </div>

              {/* Spinbox: Children */}
              <div>
                <label className="block text-xs font-medium text-[var(--text-secondary)] mb-1.5">
                  Children (30% discount)
                </label>
                <div className="flex items-center rounded-md border border-[var(--border-color)] bg-[var(--bg-input)]">
                  <button
                    type="button"
                    aria-label="Decrease children"
                    onClick={() => setChildren((v) => Math.max(0, v - 1))}
                    className="px-3 py-2 text-[var(--text-secondary)] hover:bg-[var(--bg-subtle)] border-r border-[var(--border-subtle)]"
                  >
                    <Minus className="h-4 w-4" />
                  </button>
                  <input
                    type="number"
                    min={0}
                    max={15}
                    value={children}
                    onChange={(e) => setChildren(Math.max(0, Math.min(15, Number(e.target.value) || 0)))}
                    className="w-full bg-transparent text-center font-mono text-sm font-medium text-[var(--text-primary)] py-2 focus:outline-none tabular-nums"
                  />
                  <button
                    type="button"
                    aria-label="Increase children"
                    onClick={() => setChildren((v) => Math.min(15, v + 1))}
                    className="px-3 py-2 text-[var(--text-secondary)] hover:bg-[var(--bg-subtle)] border-l border-[var(--border-subtle)]"
                  >
                    <Plus className="h-4 w-4" />
                  </button>
                </div>
              </div>

              {/* Checkbuttons: Flight Included & Visa Assistance */}
              <div className="sm:col-span-2 grid grid-cols-1 gap-3 sm:grid-cols-2 pt-1">
                <label className="flex items-center gap-3 rounded-md border border-[var(--border-subtle)] bg-[var(--bg-subtle)] px-3.5 py-2.5 cursor-pointer hover:border-[var(--border-color)] transition-colors">
                  <input
                    type="checkbox"
                    checked={flightIncluded}
                    onChange={(e) => setFlightIncluded(e.target.checked)}
                    className="h-4 w-4 rounded border-[var(--border-color)] accent-[var(--accent)]"
                  />
                  <div className="min-w-0">
                    <span className="block text-sm font-medium text-[var(--text-primary)]">Flight Included</span>
                    <span className="block text-xs text-[var(--text-muted)] font-mono tabular-nums">
                      +{formatINR(FLIGHT_FEE_PER_TRAVELER)} / traveler
                    </span>
                  </div>
                </label>

                <label className="flex items-center gap-3 rounded-md border border-[var(--border-subtle)] bg-[var(--bg-subtle)] px-3.5 py-2.5 cursor-pointer hover:border-[var(--border-color)] transition-colors">
                  <input
                    type="checkbox"
                    checked={visaAssistance}
                    onChange={(e) => setVisaAssistance(e.target.checked)}
                    className="h-4 w-4 rounded border-[var(--border-color)] accent-[var(--accent)]"
                  />
                  <div className="min-w-0">
                    <span className="block text-sm font-medium text-[var(--text-primary)]">Visa Assistance</span>
                    <span className="block text-xs text-[var(--text-muted)] font-mono tabular-nums">
                      +{formatINR(VISA_FEE_PER_TRAVELER)} / traveler
                    </span>
                  </div>
                </label>
              </div>

              {/* Advance Paid */}
              <div>
                <label htmlFor="advance-paid" className="block text-xs font-medium text-[var(--text-secondary)] mb-1.5">
                  Advance Paid (INR)
                </label>
                <input
                  id="advance-paid"
                  type="number"
                  min={0}
                  step="100"
                  value={advancePaid}
                  onChange={(e) => setAdvancePaid(e.target.value)}
                  className="w-full rounded-md border border-[var(--border-color)] bg-[var(--bg-input)] px-3 py-2 font-mono text-sm text-[var(--text-primary)] focus:border-[var(--accent)] focus:outline-none focus:ring-1 focus:ring-[var(--accent)] tabular-nums"
                />
              </div>

              {/* Booking Status */}
              <div>
                <label htmlFor="booking-status" className="block text-xs font-medium text-[var(--text-secondary)] mb-1.5">
                  Booking Status
                </label>
                <select
                  id="booking-status"
                  value={status}
                  onChange={(e) => setStatus(e.target.value as BookingStatus)}
                  className="w-full rounded-md border border-[var(--border-color)] bg-[var(--bg-input)] px-3 py-2 text-sm text-[var(--text-primary)] focus:border-[var(--accent)] focus:outline-none focus:ring-1 focus:ring-[var(--accent)]"
                >
                  {STATUS_OPTIONS.map((st) => (
                    <option key={st} value={st}>
                      {st}
                    </option>
                  ))}
                </select>
              </div>
            </div>
          </div>

          {/* CRUD Action Buttons */}
          <div className="mt-6 pt-4 border-t border-[var(--border-subtle)] flex flex-wrap items-center gap-2.5">
            <button
              type="button"
              disabled={submitting}
              onClick={handleCreate}
              className="rounded-md bg-[var(--accent)] hover:bg-[var(--accent-hover)] px-4 py-2 text-sm font-medium text-white disabled:opacity-50 transition-colors whitespace-nowrap shrink-0"
            >
              Create Booking
            </button>
            <button
              type="button"
              disabled={submitting || selectedBookingId === null}
              onClick={handleUpdate}
              className="rounded-md bg-slate-800 hover:bg-slate-900 dark:bg-slate-700 dark:hover:bg-slate-600 px-4 py-2 text-sm font-medium text-white disabled:opacity-40 transition-colors whitespace-nowrap shrink-0"
            >
              Update Selected
            </button>
            <button
              type="button"
              disabled={submitting || selectedBookingId === null}
              onClick={handleDeletePrompt}
              className="inline-flex items-center gap-1.5 rounded-md border border-red-300 dark:border-red-900/60 bg-[var(--bg-input)] px-3.5 py-2 text-sm font-medium text-red-700 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/40 disabled:opacity-40 transition-colors whitespace-nowrap shrink-0"
            >
              <Trash2 className="h-4 w-4" />
              Delete
            </button>
            {selectedBookingId !== null && (
              <button
                type="button"
                onClick={() => onOpenInvoice(selectedBookingId)}
                className="inline-flex items-center gap-1.5 rounded-md border border-[var(--border-color)] bg-[var(--bg-input)] px-3.5 py-2 text-sm font-medium text-[var(--text-primary)] hover:bg-[var(--bg-subtle)] transition-colors whitespace-nowrap shrink-0"
              >
                <FileText className="h-4 w-4" />
                Open Invoice
              </button>
            )}
            <button
              type="button"
              onClick={clearForm}
              className="ml-auto rounded-md border border-[var(--border-color)] bg-[var(--bg-input)] px-3.5 py-2 text-sm font-medium text-[var(--text-secondary)] hover:bg-[var(--bg-subtle)] transition-colors whitespace-nowrap shrink-0"
            >
              Reset
            </button>
          </div>
        </section>

        {/* Right: Live Fare & Balance Breakdown */}
        <aside className="lg:col-span-5 rounded-lg border border-[var(--border-color)] bg-[var(--bg-surface)] p-6 flex flex-col justify-between">
          <div>
            <h2 className="text-base font-semibold text-[var(--text-primary)] pb-4 border-b border-[var(--border-subtle)]">
              Live Fare & Invoice Calculation
            </h2>

            {activePackage ? (
              <div className="mt-4">
                <p className="text-sm font-medium text-[var(--text-primary)]">{activePackage.dest_name}</p>
                <p className="text-xs text-[var(--text-muted)] mt-0.5">
                  {activePackage.days_nights} · {activePackage.highlights}
                </p>
              </div>
            ) : (
              <p className="mt-4 text-sm text-[var(--text-muted)]">Select a package to compute pricing.</p>
            )}

            <dl className="mt-5 space-y-2.5 text-sm">
              <div className="flex items-center justify-between py-1">
                <dt className="text-[var(--text-secondary)]">
                  Adjusted Rate / Person ({hotelRating}, {breakdown.multiplier.toFixed(2)}x)
                </dt>
                <dd className="font-mono font-medium text-[var(--text-primary)] tabular-nums">
                  {formatINR(breakdown.adjustedPp)}
                </dd>
              </div>
              <div className="flex items-center justify-between py-1">
                <dt className="text-[var(--text-secondary)]">
                  Adult Fare ({adults} traveler{adults > 1 ? 's' : ''})
                </dt>
                <dd className="font-mono text-[var(--text-primary)] tabular-nums">
                  {formatINR(breakdown.adultCost)}
                </dd>
              </div>
              <div className="flex items-center justify-between py-1">
                <dt className="text-[var(--text-secondary)]">Child Fare ({children} at 70% rate)</dt>
                <dd className="font-mono text-[var(--text-primary)] tabular-nums">
                  {formatINR(breakdown.childCost)}
                </dd>
              </div>
              <div className="flex items-center justify-between py-1">
                <dt className="text-[var(--text-secondary)]">
                  Flight Add-on ({flightIncluded ? `${adults + children} pax` : 'Excluded'})
                </dt>
                <dd className="font-mono text-[var(--text-primary)] tabular-nums">
                  {formatINR(breakdown.flightCost)}
                </dd>
              </div>
              <div className="flex items-center justify-between py-1">
                <dt className="text-[var(--text-secondary)]">
                  Visa Assistance ({visaAssistance ? `${adults + children} pax` : 'Excluded'})
                </dt>
                <dd className="font-mono text-[var(--text-primary)] tabular-nums">
                  {formatINR(breakdown.visaCost)}
                </dd>
              </div>
              <div className="flex items-center justify-between py-1 border-t border-[var(--border-subtle)] pt-2.5">
                <dt className="text-[var(--text-secondary)]">Taxable Subtotal</dt>
                <dd className="font-mono font-medium text-[var(--text-primary)] tabular-nums">
                  {formatINR(breakdown.subtotal)}
                </dd>
              </div>
              <div className="flex items-center justify-between py-1">
                <dt className="text-[var(--text-secondary)]">Tour Operator GST (5%)</dt>
                <dd className="font-mono text-[var(--text-primary)] tabular-nums">
                  {formatINR(breakdown.gstAmount)}
                </dd>
              </div>
            </dl>
          </div>

          <div className="mt-6 rounded-md border border-[var(--border-color)] bg-[var(--bg-subtle)] p-4 space-y-2.5">
            <div className="flex items-center justify-between">
              <span className="text-sm font-semibold text-[var(--text-primary)]">Total Package Fare</span>
              <span className="font-mono text-lg font-bold text-[var(--accent-text)] tabular-nums">
                {formatINR(breakdown.totalFare)}
              </span>
            </div>
            <div className="flex items-center justify-between text-sm">
              <span className="text-[var(--text-secondary)]">Advance Paid</span>
              <span className="font-mono text-[var(--text-primary)] tabular-nums">
                {formatINR(parsedAdvance)}
              </span>
            </div>
            <div className="flex items-center justify-between pt-2 border-t border-[var(--border-color)]">
              <span className="text-sm font-semibold text-[var(--text-primary)]">Balance Payable</span>
              <span
                className={`font-mono text-base font-bold tabular-nums ${
                  balancePayable <= 0
                    ? 'text-emerald-700 dark:text-emerald-400'
                    : 'text-amber-800 dark:text-amber-400'
                }`}
              >
                {formatINR(balancePayable)}
              </span>
            </div>
          </div>
        </aside>
      </div>

      {/* Bottom: Bookings Ledger Table */}
      <section className="rounded-lg border border-[var(--border-color)] bg-[var(--bg-surface)]">
        <div className="flex flex-col gap-3 p-5 border-b border-[var(--border-subtle)] sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h2 className="text-base font-semibold text-[var(--text-primary)]">Bookings Ledger</h2>
            <p className="text-xs text-[var(--text-muted)] mt-0.5">
              Select any row to load its details into the editor above or generate a tax invoice
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <div className="relative">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--text-muted)]" />
              <input
                type="text"
                placeholder="Search destination, customer, ID..."
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                className="w-64 rounded-md border border-[var(--border-color)] bg-[var(--bg-input)] pl-9 pr-3 py-1.5 text-sm text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:border-[var(--accent)] focus:outline-none focus:ring-1 focus:ring-[var(--accent)]"
              />
            </div>

            <div className="flex items-center gap-1 rounded-md bg-[var(--bg-subtle)] p-1">
              {FILTER_TABS.map((tab) => (
                <button
                  key={tab}
                  type="button"
                  onClick={() => setStatusFilter(tab)}
                  className={`rounded px-2.5 py-1 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                    statusFilter === tab
                      ? 'bg-[var(--accent)] text-white shadow-xs'
                      : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                  }`}
                >
                  {tab}
                </button>
              ))}
            </div>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full border-collapse text-left text-sm">
            <thead>
              <tr className="border-b border-[var(--border-subtle)] bg-[var(--bg-subtle)] text-xs font-semibold text-[var(--text-secondary)]">
                <th className="py-2.5 px-4">ID</th>
                <th className="py-2.5 px-4">Destination</th>
                <th className="py-2.5 px-4">Customer</th>
                <th className="py-2.5 px-4">Travel Date</th>
                <th className="py-2.5 px-4">Pax</th>
                <th className="py-2.5 px-4">Hotel & Add-ons</th>
                <th className="py-2.5 px-4 text-right">Total Fare</th>
                <th className="py-2.5 px-4 text-right">Advance</th>
                <th className="py-2.5 px-4 text-right">Balance</th>
                <th className="py-2.5 px-4">Status</th>
                <th className="py-2.5 px-4 text-right">Invoice</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--border-subtle)]">
              {loading ? (
                <tr>
                  <td colSpan={11} className="py-8 text-center text-sm text-[var(--text-muted)]">
                    Loading bookings from SQLite database...
                  </td>
                </tr>
              ) : filteredBookings.length === 0 ? (
                <tr>
                  <td colSpan={11} className="py-10 text-center">
                    <p className="text-sm font-medium text-[var(--text-primary)]">
                      No bookings match your current filter.
                    </p>
                    <p className="text-xs text-[var(--text-muted)] mt-1">
                      Adjust your search query or create a new tour booking above.
                    </p>
                  </td>
                </tr>
              ) : (
                filteredBookings.map((b) => {
                  const isSelected = b.booking_id === selectedBookingId;
                  const addons: string[] = [];
                  if (b.flight_included) addons.push('Flight');
                  if (b.visa_assistance) addons.push('Visa');
                  return (
                    <tr
                      key={b.booking_id}
                      onClick={() => loadBookingIntoForm(b)}
                      className={`cursor-pointer transition-colors ${
                        isSelected
                          ? 'bg-[var(--bg-row-selected)]'
                          : 'hover:bg-[var(--bg-row-hover)]'
                      }`}
                    >
                      <td className="py-2.5 px-4 font-mono text-xs font-semibold text-[var(--text-secondary)] tabular-nums">
                        #{b.booking_id}
                      </td>
                      <td className="py-2.5 px-4">
                        <div className="font-medium text-[var(--text-primary)]">{b.dest_name}</div>
                        <div className="text-xs text-[var(--text-muted)]">{b.days_nights}</div>
                      </td>
                      <td className="py-2.5 px-4">
                        <div className="font-medium text-[var(--text-primary)]">{b.customer_name}</div>
                        <div className="font-mono text-xs text-[var(--text-muted)]">{b.passport_no}</div>
                      </td>
                      <td className="py-2.5 px-4 font-mono text-xs text-[var(--text-secondary)] tabular-nums">
                        {b.travel_date}
                      </td>
                      <td className="py-2.5 px-4 font-mono text-xs text-[var(--text-secondary)] tabular-nums whitespace-nowrap">
                        {b.adults}A / {b.children}C
                      </td>
                      <td className="py-2.5 px-4 text-xs text-[var(--text-secondary)]">
                        <div>{b.hotel_rating}</div>
                        <div className="text-[var(--text-muted)]">
                          {addons.length > 0 ? addons.join(' · ') : 'Land Only'}
                        </div>
                      </td>
                      <td className="py-2.5 px-4 text-right font-mono text-xs font-medium text-[var(--text-primary)] tabular-nums whitespace-nowrap">
                        {formatINR(b.total_fare)}
                      </td>
                      <td className="py-2.5 px-4 text-right font-mono text-xs text-[var(--text-secondary)] tabular-nums whitespace-nowrap">
                        {formatINR(b.advance_paid)}
                      </td>
                      <td className="py-2.5 px-4 text-right font-mono text-xs font-semibold text-[var(--text-primary)] tabular-nums whitespace-nowrap">
                        {formatINR(b.balance)}
                      </td>
                      <td className="py-2.5 px-4">
                        <span
                          className={`inline-block rounded border px-2 py-0.5 text-xs font-medium whitespace-nowrap ${statusStyle(
                            b.status
                          )}`}
                        >
                          {b.status}
                        </span>
                      </td>
                      <td className="py-2.5 px-4 text-right">
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            onOpenInvoice(b.booking_id);
                          }}
                          className="inline-flex items-center gap-1 rounded border border-[var(--border-color)] bg-[var(--bg-input)] px-2.5 py-1 text-xs font-medium text-[var(--text-primary)] hover:bg-[var(--bg-subtle)] whitespace-nowrap shrink-0"
                        >
                          <FileText className="h-3.5 w-3.5" />
                          Invoice
                        </button>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
