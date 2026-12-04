import { useState } from 'react';
import { Trash2 } from 'lucide-react';
import type { AlertDialogState, Customer } from '../types';
import { EMAIL_REGEX, PASSPORT_REGEX, PHONE_REGEX, validateCustomerInputs } from '../utils/fare';

interface CustomersViewProps {
  customers: Customer[];
  onRefresh: () => Promise<void>;
  onAlert: (dialog: Omit<AlertDialogState, 'open'>) => void;
}

export function CustomersView({ customers, onRefresh, onAlert }: CustomersViewProps) {
  const [selectedId, setSelectedId] = useState<number | null>(null);
  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [email, setEmail] = useState('');
  const [passportNo, setPassportNo] = useState('');
  const [saving, setSaving] = useState(false);

  const phoneValid = phone.trim() === '' ? null : PHONE_REGEX.test(phone.trim()) && phone.replace(/\D/g, '').length >= 10;
  const emailValid = email.trim() === '' ? null : EMAIL_REGEX.test(email.trim());
  const passportValid = passportNo.trim() === '' ? null : PASSPORT_REGEX.test(passportNo.trim().toUpperCase());

  function clearForm() {
    setSelectedId(null);
    setName('');
    setPhone('');
    setEmail('');
    setPassportNo('');
  }

  function selectRow(c: Customer) {
    setSelectedId(c.cust_id);
    setName(c.name);
    setPhone(c.phone);
    setEmail(c.email);
    setPassportNo(c.passport_no);
  }

  async function handleCreate() {
    const err = validateCustomerInputs(name, phone, email, passportNo);
    if (err) {
      onAlert({ tone: 'warning', title: 'Regex Validation Error', message: err });
      return;
    }
    setSaving(true);
    try {
      const res = await fetch('/api/customers', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: name.trim(),
          phone: phone.trim(),
          email: email.trim().toLowerCase(),
          passport_no: passportNo.trim().toUpperCase(),
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        onAlert({ tone: 'error', title: 'Registration Failed', message: data.error || 'Could not add customer.' });
        return;
      }
      clearForm();
      await onRefresh();
      onAlert({ tone: 'info', title: 'Customer Registered', message: `${data.name} saved to SQLite database.` });
    } finally {
      setSaving(false);
    }
  }

  async function handleUpdate() {
    if (selectedId === null) {
      onAlert({ tone: 'warning', title: 'No Selection', message: 'Click a customer row below to edit.' });
      return;
    }
    const err = validateCustomerInputs(name, phone, email, passportNo);
    if (err) {
      onAlert({ tone: 'warning', title: 'Regex Validation Error', message: err });
      return;
    }
    setSaving(true);
    try {
      const res = await fetch(`/api/customers/${selectedId}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: name.trim(),
          phone: phone.trim(),
          email: email.trim().toLowerCase(),
          passport_no: passportNo.trim().toUpperCase(),
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        onAlert({ tone: 'error', title: 'Update Failed', message: data.error || 'Could not update customer.' });
        return;
      }
      await onRefresh();
      onAlert({ tone: 'info', title: 'Customer Updated', message: `Updated details for ${data.name}.` });
    } finally {
      setSaving(false);
    }
  }

  function handleDelete() {
    if (selectedId === null) {
      onAlert({ tone: 'warning', title: 'No Selection', message: 'Select a customer row to delete.' });
      return;
    }
    const targetId = selectedId;
    onAlert({
      tone: 'confirm',
      title: `Delete Customer #${targetId}`,
      message: 'Remove this customer from the directory? Customers with active bookings are protected by foreign keys.',
      confirmLabel: 'Delete Customer',
      onConfirm: async () => {
        const res = await fetch(`/api/customers/${targetId}`, { method: 'DELETE' });
        const data = await res.json();
        if (!res.ok) {
          onAlert({ tone: 'error', title: 'Cannot Delete Customer', message: data.error || 'Delete failed.' });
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
              {selectedId ? `Edit Customer #${selectedId}` : 'Register Customer'}
            </h2>
            <p className="text-xs text-[var(--text-muted)] mt-0.5">
              Table: customers(cust_id PK, name, phone, email, passport_no) · Live Regex Validation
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

        <div className="mt-5 grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div>
            <label htmlFor="cust-name" className="block text-xs font-medium text-[var(--text-secondary)] mb-1.5">
              Full Name
            </label>
            <input
              id="cust-name"
              type="text"
              placeholder="e.g. Priya Venkatesh"
              value={name}
              onChange={(e) => setName(e.target.value)}
              className="w-full rounded-md border border-[var(--border-color)] bg-[var(--bg-input)] px-3 py-2 text-sm text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:border-[var(--accent)] focus:outline-none focus:ring-1 focus:ring-[var(--accent)]"
            />
          </div>

          <div>
            <div className="flex items-center justify-between mb-1.5">
              <label htmlFor="cust-phone" className="block text-xs font-medium text-[var(--text-secondary)]">
                Phone Number (10-15 digits)
              </label>
              {phoneValid !== null && (
                <span
                  className={`text-xs font-medium ${
                    phoneValid ? 'text-emerald-700 dark:text-emerald-400' : 'text-red-700 dark:text-red-400'
                  }`}
                >
                  {phoneValid ? 'Valid phone' : 'Invalid format'}
                </span>
              )}
            </div>
            <input
              id="cust-phone"
              type="text"
              placeholder="+91 9845011223"
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
              className="w-full rounded-md border border-[var(--border-color)] bg-[var(--bg-input)] px-3 py-2 font-mono text-sm text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:border-[var(--accent)] focus:outline-none focus:ring-1 focus:ring-[var(--accent)]"
            />
          </div>

          <div>
            <div className="flex items-center justify-between mb-1.5">
              <label htmlFor="cust-email" className="block text-xs font-medium text-[var(--text-secondary)]">
                Email Address
              </label>
              {emailValid !== null && (
                <span
                  className={`text-xs font-medium ${
                    emailValid ? 'text-emerald-700 dark:text-emerald-400' : 'text-red-700 dark:text-red-400'
                  }`}
                >
                  {emailValid ? 'Valid email' : 'Invalid email'}
                </span>
              )}
            </div>
            <input
              id="cust-email"
              type="email"
              placeholder="traveler@example.com"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              className="w-full rounded-md border border-[var(--border-color)] bg-[var(--bg-input)] px-3 py-2 text-sm text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:border-[var(--accent)] focus:outline-none focus:ring-1 focus:ring-[var(--accent)]"
            />
          </div>

          <div>
            <div className="flex items-center justify-between mb-1.5">
              <label htmlFor="cust-passport" className="block text-xs font-medium text-[var(--text-secondary)]">
                Passport Number (6-12 alphanumeric)
              </label>
              {passportValid !== null && (
                <span
                  className={`text-xs font-medium ${
                    passportValid ? 'text-emerald-700 dark:text-emerald-400' : 'text-red-700 dark:text-red-400'
                  }`}
                >
                  {passportValid ? 'Valid passport' : 'Invalid format'}
                </span>
              )}
            </div>
            <input
              id="cust-passport"
              type="text"
              placeholder="P4829104"
              value={passportNo}
              onChange={(e) => setPassportNo(e.target.value.toUpperCase())}
              className="w-full rounded-md border border-[var(--border-color)] bg-[var(--bg-input)] px-3 py-2 font-mono text-sm uppercase text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:border-[var(--accent)] focus:outline-none focus:ring-1 focus:ring-[var(--accent)]"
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
            Add Customer
          </button>
          <button
            type="button"
            disabled={saving || selectedId === null}
            onClick={handleUpdate}
            className="rounded-md bg-slate-800 hover:bg-slate-900 dark:bg-slate-700 dark:hover:bg-slate-600 px-4 py-2 text-sm font-medium text-white disabled:opacity-40 whitespace-nowrap shrink-0"
          >
            Update Customer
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
          <h2 className="text-base font-semibold text-[var(--text-primary)]">Customers Directory</h2>
          <span className="text-xs font-mono text-[var(--text-muted)] tabular-nums">
            {customers.length} customers
          </span>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full border-collapse text-left text-sm">
            <thead>
              <tr className="border-b border-[var(--border-subtle)] bg-[var(--bg-subtle)] text-xs font-semibold text-[var(--text-secondary)]">
                <th className="py-2.5 px-4">ID</th>
                <th className="py-2.5 px-4">Full Name</th>
                <th className="py-2.5 px-4">Phone Number</th>
                <th className="py-2.5 px-4">Email Address</th>
                <th className="py-2.5 px-4">Passport No.</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--border-subtle)]">
              {customers.map((c) => (
                <tr
                  key={c.cust_id}
                  onClick={() => selectRow(c)}
                  className={`cursor-pointer transition-colors ${
                    c.cust_id === selectedId
                      ? 'bg-[var(--bg-row-selected)]'
                      : 'hover:bg-[var(--bg-row-hover)]'
                  }`}
                >
                  <td className="py-2.5 px-4 font-mono text-xs font-semibold text-[var(--text-secondary)] tabular-nums">
                    #{c.cust_id}
                  </td>
                  <td className="py-2.5 px-4 font-medium text-[var(--text-primary)]">{c.name}</td>
                  <td className="py-2.5 px-4 font-mono text-xs text-[var(--text-secondary)]">{c.phone}</td>
                  <td className="py-2.5 px-4 text-[var(--text-secondary)]">{c.email}</td>
                  <td className="py-2.5 px-4 font-mono text-xs font-medium text-[var(--text-primary)]">
                    {c.passport_no}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
