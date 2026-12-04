import { useState } from 'react';
import { Trash2 } from 'lucide-react';
import type { AlertDialogState, TourPackage } from '../types';
import { formatINR } from '../utils/fare';

interface PackagesViewProps {
  packages: TourPackage[];
  onRefresh: () => Promise<void>;
  onAlert: (dialog: Omit<AlertDialogState, 'open'>) => void;
}

export function PackagesView({ packages, onRefresh, onAlert }: PackagesViewProps) {
  const [selectedId, setSelectedId] = useState<number | null>(null);
  const [destName, setDestName] = useState('');
  const [daysNights, setDaysNights] = useState('');
  const [basePrice, setBasePrice] = useState('');
  const [highlights, setHighlights] = useState('');
  const [saving, setSaving] = useState(false);

  function clearForm() {
    setSelectedId(null);
    setDestName('');
    setDaysNights('');
    setBasePrice('');
    setHighlights('');
  }

  function selectRow(pkg: TourPackage) {
    setSelectedId(pkg.package_id);
    setDestName(pkg.dest_name);
    setDaysNights(pkg.days_nights);
    setBasePrice(String(pkg.base_price_pp));
    setHighlights(pkg.highlights);
  }

  function validate(): boolean {
    if (!destName.trim() || !daysNights.trim() || !highlights.trim()) {
      onAlert({
        tone: 'warning',
        title: 'Missing Fields',
        message: 'Destination Name, Duration, and Tour Highlights are all required.',
      });
      return false;
    }
    const num = Number(basePrice);
    if (!Number.isFinite(num) || num <= 0) {
      onAlert({
        tone: 'warning',
        title: 'Invalid Base Price',
        message: 'Base Price per person must be a positive numeric amount.',
      });
      return false;
    }
    return true;
  }

  async function handleCreate() {
    if (!validate()) return;
    setSaving(true);
    try {
      const res = await fetch('/api/packages', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          dest_name: destName.trim(),
          days_nights: daysNights.trim(),
          base_price_pp: Number(basePrice),
          highlights: highlights.trim(),
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        onAlert({ tone: 'error', title: 'Create Failed', message: data.error || 'Could not add package.' });
        return;
      }
      clearForm();
      await onRefresh();
      onAlert({ tone: 'info', title: 'Package Added', message: `Tour package "${data.dest_name}" saved.` });
    } finally {
      setSaving(false);
    }
  }

  async function handleUpdate() {
    if (selectedId === null) {
      onAlert({ tone: 'warning', title: 'No Selection', message: 'Click a package row in the table to edit.' });
      return;
    }
    if (!validate()) return;
    setSaving(true);
    try {
      const res = await fetch(`/api/packages/${selectedId}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          dest_name: destName.trim(),
          days_nights: daysNights.trim(),
          base_price_pp: Number(basePrice),
          highlights: highlights.trim(),
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        onAlert({ tone: 'error', title: 'Update Failed', message: data.error || 'Could not update package.' });
        return;
      }
      await onRefresh();
      onAlert({ tone: 'info', title: 'Package Updated', message: `Updated "${data.dest_name}".` });
    } finally {
      setSaving(false);
    }
  }

  function handleDelete() {
    if (selectedId === null) {
      onAlert({ tone: 'warning', title: 'No Selection', message: 'Select a package row to delete.' });
      return;
    }
    const targetId = selectedId;
    onAlert({
      tone: 'confirm',
      title: `Delete Package #${targetId}`,
      message: 'Delete this tour package from the catalog? Packages referenced by bookings are protected.',
      confirmLabel: 'Delete Package',
      onConfirm: async () => {
        const res = await fetch(`/api/packages/${targetId}`, { method: 'DELETE' });
        const data = await res.json();
        if (!res.ok) {
          onAlert({ tone: 'error', title: 'Cannot Delete Package', message: data.error || 'Delete failed.' });
          return;
        }
        clearForm();
        await onRefresh();
      },
    });
  }

  return (
    <div className="space-y-6">
      <section className="rounded-lg border border-[var(--border-color)] bg-[var(--bg-surface)] p-6">
        <div className="flex items-center justify-between pb-4 border-b border-[var(--border-subtle)]">
          <div>
            <h2 className="text-base font-semibold text-[var(--text-primary)]">
              {selectedId ? `Edit Package #${selectedId}` : 'Add Tour Package'}
            </h2>
            <p className="text-xs text-[var(--text-muted)] mt-0.5">
              Table: packages(package_id PK, dest_name, days_nights, base_price_pp, highlights)
            </p>
          </div>
          {selectedId && (
            <button
              type="button"
              onClick={clearForm}
              className="text-xs font-medium text-[var(--accent-text)] hover:underline underline-offset-4"
            >
              Clear Selection
            </button>
          )}
        </div>

        <div className="mt-5 grid grid-cols-1 gap-4 sm:grid-cols-3">
          <div>
            <label htmlFor="pkg-dest" className="block text-xs font-medium text-[var(--text-secondary)] mb-1.5">
              Destination Name
            </label>
            <input
              id="pkg-dest"
              type="text"
              placeholder="e.g. Leh Ladakh Expedition"
              value={destName}
              onChange={(e) => setDestName(e.target.value)}
              className="w-full rounded-md border border-[var(--border-color)] bg-[var(--bg-input)] px-3 py-2 text-sm text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:border-[var(--accent)] focus:outline-none focus:ring-1 focus:ring-[var(--accent)]"
            />
          </div>
          <div>
            <label htmlFor="pkg-days" className="block text-xs font-medium text-[var(--text-secondary)] mb-1.5">
              Days / Nights
            </label>
            <input
              id="pkg-days"
              type="text"
              placeholder="e.g. 6 Days / 5 Nights"
              value={daysNights}
              onChange={(e) => setDaysNights(e.target.value)}
              className="w-full rounded-md border border-[var(--border-color)] bg-[var(--bg-input)] px-3 py-2 text-sm text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:border-[var(--accent)] focus:outline-none focus:ring-1 focus:ring-[var(--accent)]"
            />
          </div>
          <div>
            <label htmlFor="pkg-price" className="block text-xs font-medium text-[var(--text-secondary)] mb-1.5">
              Base Price / Person (INR)
            </label>
            <input
              id="pkg-price"
              type="number"
              min={1}
              step="100"
              placeholder="e.g. 24000"
              value={basePrice}
              onChange={(e) => setBasePrice(e.target.value)}
              className="w-full rounded-md border border-[var(--border-color)] bg-[var(--bg-input)] px-3 py-2 font-mono text-sm text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:border-[var(--accent)] focus:outline-none focus:ring-1 focus:ring-[var(--accent)] tabular-nums"
            />
          </div>
          <div className="sm:col-span-3">
            <label htmlFor="pkg-highlights" className="block text-xs font-medium text-[var(--text-secondary)] mb-1.5">
              Package Highlights
            </label>
            <input
              id="pkg-highlights"
              type="text"
              placeholder="Key attractions, stays, and experiences..."
              value={highlights}
              onChange={(e) => setHighlights(e.target.value)}
              className="w-full rounded-md border border-[var(--border-color)] bg-[var(--bg-input)] px-3 py-2 text-sm text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:border-[var(--accent)] focus:outline-none focus:ring-1 focus:ring-[var(--accent)]"
            />
          </div>
        </div>

        <div className="mt-5 flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            disabled={saving}
            onClick={handleCreate}
            className="rounded-md bg-[var(--accent)] hover:bg-[var(--accent-hover)] px-4 py-2 text-sm font-medium text-white disabled:opacity-50 whitespace-nowrap shrink-0"
          >
            Add Package
          </button>
          <button
            type="button"
            disabled={saving || selectedId === null}
            onClick={handleUpdate}
            className="rounded-md bg-slate-800 hover:bg-slate-900 dark:bg-slate-700 dark:hover:bg-slate-600 px-4 py-2 text-sm font-medium text-white disabled:opacity-40 whitespace-nowrap shrink-0"
          >
            Update Package
          </button>
          <button
            type="button"
            disabled={saving || selectedId === null}
            onClick={handleDelete}
            className="inline-flex items-center gap-1.5 rounded-md border border-red-300 dark:border-red-900/60 bg-[var(--bg-input)] px-3.5 py-2 text-sm font-medium text-red-700 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/40 disabled:opacity-40 whitespace-nowrap shrink-0"
          >
            <Trash2 className="h-4 w-4" />
            Delete
          </button>
          <button
            type="button"
            onClick={clearForm}
            className="ml-auto rounded-md border border-[var(--border-color)] bg-[var(--bg-input)] px-3.5 py-2 text-sm font-medium text-[var(--text-secondary)] hover:bg-[var(--bg-subtle)] whitespace-nowrap shrink-0"
          >
            Reset
          </button>
        </div>
      </section>

      <section className="rounded-lg border border-[var(--border-color)] bg-[var(--bg-surface)]">
        <div className="p-5 border-b border-[var(--border-subtle)] flex items-center justify-between">
          <h2 className="text-base font-semibold text-[var(--text-primary)]">Tour Packages Catalog</h2>
          <span className="text-xs font-mono text-[var(--text-muted)] tabular-nums">
            {packages.length} packages
          </span>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full border-collapse text-left text-sm">
            <thead>
              <tr className="border-b border-[var(--border-subtle)] bg-[var(--bg-subtle)] text-xs font-semibold text-[var(--text-secondary)]">
                <th className="py-2.5 px-4">ID</th>
                <th className="py-2.5 px-4">Destination</th>
                <th className="py-2.5 px-4">Duration</th>
                <th className="py-2.5 px-4 text-right">Base Price / Person</th>
                <th className="py-2.5 px-4">Highlights</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--border-subtle)]">
              {packages.map((p) => (
                <tr
                  key={p.package_id}
                  onClick={() => selectRow(p)}
                  className={`cursor-pointer transition-colors ${
                    p.package_id === selectedId
                      ? 'bg-[var(--bg-row-selected)]'
                      : 'hover:bg-[var(--bg-row-hover)]'
                  }`}
                >
                  <td className="py-2.5 px-4 font-mono text-xs font-semibold text-[var(--text-secondary)] tabular-nums">
                    #{p.package_id}
                  </td>
                  <td className="py-2.5 px-4 font-medium text-[var(--text-primary)]">{p.dest_name}</td>
                  <td className="py-2.5 px-4 text-[var(--text-secondary)] whitespace-nowrap">{p.days_nights}</td>
                  <td className="py-2.5 px-4 text-right font-mono text-xs font-medium text-[var(--text-primary)] tabular-nums whitespace-nowrap">
                    {formatINR(p.base_price_pp)}
                  </td>
                  <td className="py-2.5 px-4 text-[var(--text-secondary)]">{p.highlights}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
