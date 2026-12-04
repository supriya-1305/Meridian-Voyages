import { useEffect, useState } from 'react';
import { Check, Copy, Database, Download, FileCode2, Printer } from 'lucide-react';
import type { DeliverablesInfo } from '../types';

export function DeliverablesKit() {
  const [info, setInfo] = useState<DeliverablesInfo | null>(null);
  const [loading, setLoading] = useState<boolean>(true);
  const [copied, setCopied] = useState<boolean>(false);

  useEffect(() => {
    let active = true;
    fetch('/api/deliverables/info')
      .then((res) => res.json())
      .then((data: DeliverablesInfo) => {
        if (active) setInfo(data);
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  async function handleCopyCode() {
    if (!info?.sourceCode) return;
    await navigator.clipboard.writeText(info.sourceCode);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  }

  const rubricItems = [
    {
      guideline: '01. Standalone Desktop Architecture',
      requirement: 'Python Tkinter GUI combined with SQLite3 relational database',
      implementation: 'travel_agency_manager.py uses tkinter, ttk, and built-in sqlite3 with TravelDatabase + TravelAgencyApp classes.',
    },
    {
      guideline: '02. Tkinter GUI Standards',
      requirement: 'Label, Entry, ttk.Combobox (Destination, Hotel Star), Spinbox (Adults, Children), Checkbutton (Flight, Visa), ttk.Treeview (Bookings)',
      implementation: 'All 7 required Tkinter widget families implemented across 5 sidebar views with Coral Pink (#F2A49B) & Teal (#039196) themes and scrollbars.',
    },
    {
      guideline: '03. Parameterized SQLite CRUD',
      requirement: 'packages, customers, and bookings tables with PK/FK constraints and ? placeholders',
      implementation: '100% parameterized SQL queries (?) with PRAGMA foreign_keys = ON and full Create, Read, Update, Delete operations.',
    },
    {
      guideline: '04. Regex Validation & Alerts',
      requirement: 'Regex for emails/phones/passports, non-empty checks, and messagebox dialogs',
      implementation: 'Compiled re patterns validate email, phone, passport, and YYYY-MM-DD dates; messagebox alerts report errors and confirmations.',
    },
    {
      guideline: '05. Submission Deliverables',
      requirement: 'Well-commented .py source, .db database file, execution report, and live demo',
      implementation: 'Downloadable .py and live .db files below, plus printable execution report and itemized invoice generator.',
    },
  ];

  return (
    <div className="space-y-6">
      {/* Header & Download Actions */}
      <section className="print-container rounded-lg border border-[var(--border-color)] bg-[var(--bg-surface)] p-6">
        <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
          <div>
            <p className="text-xs font-medium text-[var(--text-muted)]">
              Chanakya University · School of Engineering · MCA III Semester (2026-27)
            </p>
            <h2 className="mt-1 text-xl font-bold text-[var(--text-primary)]">
              Python Programming Lab — Submission Deliverables
            </h2>
            <p className="mt-1 text-sm text-[var(--text-secondary)]">
              Sl. No. 32 · Reg. No.{' '}
              <span className="font-mono font-medium text-[var(--text-primary)]">25PG00185</span> · Student:{' '}
              <span className="font-medium text-[var(--text-primary)]">R Supuriya</span>
            </p>
          </div>

          <div className="no-print flex flex-wrap items-center gap-2.5">
            <a
              href="/api/deliverables/python"
              download="travel_agency_manager.py"
              className="inline-flex items-center gap-2 rounded-md bg-[var(--accent)] hover:bg-[var(--accent-hover)] px-4 py-2 text-sm font-medium text-white transition-colors whitespace-nowrap shrink-0"
            >
              <Download className="h-4 w-4" />
              Download .py Source
            </a>
            <a
              href="/api/deliverables/database"
              download="travel_agency.db"
              className="inline-flex items-center gap-2 rounded-md bg-slate-800 hover:bg-slate-900 dark:bg-slate-700 dark:hover:bg-slate-600 px-4 py-2 text-sm font-medium text-white transition-colors whitespace-nowrap shrink-0"
            >
              <Database className="h-4 w-4" />
              Download .db File
            </a>
            <button
              type="button"
              onClick={() => window.print()}
              className="inline-flex items-center gap-2 rounded-md border border-[var(--border-color)] bg-[var(--bg-input)] px-4 py-2 text-sm font-medium text-[var(--text-primary)] hover:bg-[var(--bg-subtle)] transition-colors whitespace-nowrap shrink-0"
            >
              <Printer className="h-4 w-4" />
              Print Lab Report
            </button>
          </div>
        </div>

        {/* Live Database Metrics */}
        <div className="mt-6 grid grid-cols-2 gap-4 border-t border-[var(--border-subtle)] pt-5 sm:grid-cols-4">
          <div>
            <p className="text-xs text-[var(--text-muted)]">packages rows</p>
            <p className="mt-1 font-mono text-xl font-bold text-[var(--text-primary)] tabular-nums">
              {info ? info.counts.packages : '—'}
            </p>
          </div>
          <div>
            <p className="text-xs text-[var(--text-muted)]">customers rows</p>
            <p className="mt-1 font-mono text-xl font-bold text-[var(--text-primary)] tabular-nums">
              {info ? info.counts.customers : '—'}
            </p>
          </div>
          <div>
            <p className="text-xs text-[var(--text-muted)]">bookings rows</p>
            <p className="mt-1 font-mono text-xl font-bold text-[var(--text-primary)] tabular-nums">
              {info ? info.counts.bookings : '—'}
            </p>
          </div>
          <div>
            <p className="text-xs text-[var(--text-muted)]">travel_agency.db size</p>
            <p className="mt-1 font-mono text-xl font-bold text-[var(--text-primary)] tabular-nums">
              {info ? `${(info.dbBytes / 1024).toFixed(1)} KB` : '—'}
            </p>
          </div>
        </div>
      </section>

      {/* Evaluation Rubric Verification Table */}
      <section className="print-container rounded-lg border border-[var(--border-color)] bg-[var(--bg-surface)]">
        <div className="border-b border-[var(--border-subtle)] px-6 py-4">
          <h3 className="text-base font-semibold text-[var(--text-primary)]">
            Evaluation Rubric Compliance Matrix
          </h3>
          <p className="text-xs text-[var(--text-muted)] mt-0.5">
            Mapping of Chanakya University lab guidelines to implemented Python & SQLite artifacts
          </p>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full border-collapse text-left text-sm">
            <thead>
              <tr className="border-b border-[var(--border-subtle)] bg-[var(--bg-subtle)] text-xs font-semibold text-[var(--text-secondary)]">
                <th className="py-2.5 px-6">Rubric Guideline</th>
                <th className="py-2.5 px-4">Required Specification</th>
                <th className="py-2.5 px-6">Implemented Solution</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--border-subtle)]">
              {rubricItems.map((item) => (
                <tr key={item.guideline} className="align-top">
                  <td className="py-3 px-6 font-medium text-[var(--text-primary)] whitespace-nowrap">
                    {item.guideline}
                  </td>
                  <td className="py-3 px-4 text-[var(--text-secondary)]">{item.requirement}</td>
                  <td className="py-3 px-6 text-[var(--text-primary)]">{item.implementation}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      {/* Live SQLite Schema Inspector */}
      <section className="print-container rounded-lg border border-[var(--border-color)] bg-[var(--bg-surface)] p-6">
        <h3 className="text-base font-semibold text-[var(--text-primary)]">SQLite Relational Schema (DDL)</h3>
        <p className="text-xs text-[var(--text-muted)] mt-0.5">
          Introspected directly from sqlite_master in travel_agency.db
        </p>

        {loading ? (
          <p className="mt-4 text-sm text-[var(--text-muted)]">Loading schema...</p>
        ) : (
          <div className="mt-4 grid grid-cols-1 gap-4 lg:grid-cols-3">
            {info?.schema.map((tbl) => (
              <div
                key={tbl.name}
                className="rounded-md border border-[var(--border-subtle)] bg-[var(--bg-subtle)] p-4"
              >
                <div className="font-mono text-xs font-semibold text-[var(--accent-text)]">
                  TABLE {tbl.name}
                </div>
                <pre className="mt-2 overflow-x-auto font-mono text-xs leading-relaxed text-[var(--text-secondary)] whitespace-pre-wrap">
                  {tbl.sql}
                </pre>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* Python Source Code Preview */}
      <section className="no-print rounded-lg border border-[var(--border-color)] bg-[var(--bg-surface)]">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--border-subtle)] px-6 py-4">
          <div className="flex items-center gap-2">
            <FileCode2 className="h-4 w-4 text-[var(--text-secondary)]" />
            <h3 className="text-base font-semibold text-[var(--text-primary)]">travel_agency_manager.py</h3>
            <span className="text-xs text-[var(--text-muted)]">· Standalone Tkinter + SQLite3 Desktop App</span>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={handleCopyCode}
              className="inline-flex items-center gap-1.5 rounded-md border border-[var(--border-color)] bg-[var(--bg-input)] px-3 py-1.5 text-xs font-medium text-[var(--text-primary)] hover:bg-[var(--bg-subtle)] whitespace-nowrap shrink-0"
            >
              {copied ? <Check className="h-3.5 w-3.5 text-emerald-600 dark:text-emerald-400" /> : <Copy className="h-3.5 w-3.5" />}
              {copied ? 'Copied' : 'Copy Source'}
            </button>
            <a
              href="/api/deliverables/python"
              download="travel_agency_manager.py"
              className="inline-flex items-center gap-1.5 rounded-md bg-[var(--accent)] hover:bg-[var(--accent-hover)] px-3 py-1.5 text-xs font-medium text-white whitespace-nowrap shrink-0"
            >
              <Download className="h-3.5 w-3.5" />
              Save .py
            </a>
          </div>
        </div>
        <div className="max-h-[480px] overflow-auto bg-slate-950 p-5">
          <pre className="font-mono text-xs leading-relaxed text-slate-200">
            <code>{info?.sourceCode || 'Loading Python source code...'}</code>
          </pre>
        </div>
      </section>
    </div>
  );
}
