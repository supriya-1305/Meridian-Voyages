import { useCallback, useEffect, useState } from 'react';
import {
  CalendarCheck,
  FileCode2,
  FileText,
  MapPin,
  Menu,
  Users,
  X,
} from 'lucide-react';
import { AlertDialog } from './components/AlertDialog';
import { BookingsDesk } from './components/BookingsDesk';
import { CustomersView } from './components/CustomersView';
import { DeliverablesKit } from './components/DeliverablesKit';
import { InvoiceStudio } from './components/InvoiceStudio';
import { PackagesView } from './components/PackagesView';
import type { AlertDialogState, Booking, Customer, TourPackage, ViewTab } from './types';

type ThemeMode = 'coral' | 'dark' | 'light';

const NAV_ITEMS: Array<{ id: ViewTab; label: string; icon: typeof CalendarCheck }> = [
  { id: 'bookings', label: 'Bookings & Fare Desk', icon: CalendarCheck },
  { id: 'invoice', label: 'Invoice Studio', icon: FileText },
  { id: 'packages', label: 'Tour Packages', icon: MapPin },
  { id: 'customers', label: 'Customers Directory', icon: Users },
  { id: 'deliverables', label: 'Python & SQLite Kit', icon: FileCode2 },
];

const VIEW_TITLES: Record<ViewTab, string> = {
  bookings: 'Bookings & Fare Desk',
  invoice: 'Invoice Studio',
  packages: 'Tour Packages',
  customers: 'Customers Directory',
  deliverables: 'Python & SQLite Kit',
};

const THEME_OPTIONS: Array<{ id: ThemeMode; label: string }> = [
  { id: 'coral', label: 'Coral' },
  { id: 'dark', label: 'Dark' },
  { id: 'light', label: 'Light' },
];

export default function App() {
  const [theme, setTheme] = useState<ThemeMode>(() => {
    const saved = window.localStorage.getItem('mv-theme-v2');
    return saved === 'coral' || saved === 'dark' || saved === 'light' ? saved : 'coral';
  });
  const [activeTab, setActiveTab] = useState<ViewTab>('bookings');
  const [mobileMenuOpen, setMobileMenuOpen] = useState<boolean>(false);

  const [packages, setPackages] = useState<TourPackage[]>([]);
  const [customers, setCustomers] = useState<Customer[]>([]);
  const [bookings, setBookings] = useState<Booking[]>([]);
  const [loading, setLoading] = useState<boolean>(true);
  const [invoiceBookingId, setInvoiceBookingId] = useState<number | null>(null);

  const [alertDialog, setAlertDialog] = useState<AlertDialogState>({
    open: false,
    tone: 'info',
    title: '',
    message: '',
  });

  useEffect(() => {
    const root = document.documentElement;
    root.setAttribute('data-theme', theme);
    root.classList.toggle('dark', theme === 'dark');
    window.localStorage.setItem('mv-theme-v2', theme);
  }, [theme]);

  const showAlert = useCallback((dialog: Omit<AlertDialogState, 'open'>) => {
    setAlertDialog({ ...dialog, open: true });
  }, []);

  const refreshAllData = useCallback(async () => {
    setLoading(true);
    try {
      const [pkgRes, custRes, bkgRes] = await Promise.all([
        fetch('/api/packages'),
        fetch('/api/customers'),
        fetch('/api/bookings'),
      ]);
      const [pkgData, custData, bkgData] = await Promise.all([
        pkgRes.json(),
        custRes.json(),
        bkgRes.json(),
      ]);
      setPackages(Array.isArray(pkgData) ? pkgData : []);
      setCustomers(Array.isArray(custData) ? custData : []);
      setBookings(Array.isArray(bkgData) ? bkgData : []);
    } catch {
      showAlert({
        tone: 'error',
        title: 'Connection Error',
        message: 'Could not reach the SQLite backend API. Verify the Express server is running.',
      });
    } finally {
      setLoading(false);
    }
  }, [showAlert]);

  useEffect(() => {
    refreshAllData();
  }, [refreshAllData]);

  function handleOpenInvoice(bookingId: number) {
    setInvoiceBookingId(bookingId);
    setActiveTab('invoice');
  }

  function renderThemeSwitch() {
    return (
      <div className="px-4 py-3 border-t border-[var(--border-color)]">
        <div className="flex items-center justify-between gap-2">
          <span className="text-xs font-medium text-[var(--text-secondary)]">Theme</span>
          <div className="flex items-center gap-0.5 rounded-md bg-[var(--bg-subtle)] p-0.5 border border-[var(--border-color)]">
            {THEME_OPTIONS.map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => setTheme(opt.id)}
                aria-pressed={theme === opt.id}
                className={`rounded px-2 py-1 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                  theme === opt.id
                    ? 'bg-[var(--accent)] text-white shadow-xs'
                    : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-[var(--bg-canvas)] text-[var(--text-primary)] flex">
      {/* Desktop Sidebar (256px) */}
      <aside className="no-print hidden lg:flex lg:w-64 lg:flex-col lg:fixed lg:inset-y-0 border-r border-[var(--border-color)] bg-[var(--bg-sidebar)]">
        <div className="flex h-16 items-center px-6 border-b border-[var(--border-color)]">
          <span className="font-display text-lg font-bold tracking-tight text-[var(--accent-text)] whitespace-nowrap">
            Meridian Voyages
          </span>
        </div>

        <nav className="flex-1 space-y-1 px-3 py-5" aria-label="Workspace Navigation">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const isActive = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setActiveTab(item.id)}
                className={`w-full flex items-center gap-3 rounded-md px-3 py-2.5 text-sm font-medium transition-colors whitespace-nowrap ${
                  isActive
                    ? 'bg-[var(--accent)] text-white'
                    : 'text-[var(--text-primary)] hover:bg-[var(--bg-subtle)]'
                }`}
              >
                <Icon className="h-4 w-4 shrink-0" />
                <span className="truncate">{item.label}</span>
              </button>
            );
          })}
        </nav>

        {renderThemeSwitch()}

        <div className="border-t border-[var(--border-color)] px-5 py-4">
          <p className="text-xs font-semibold text-[var(--text-primary)]">Bengaluru Operations Desk</p>
          <p className="text-xs text-[var(--text-secondary)] mt-0.5">Tour Bookings &amp; GST Billing</p>
        </div>
      </aside>

      {/* Mobile Drawer Sidebar */}
      {mobileMenuOpen && (
        <div className="no-print fixed inset-0 z-40 flex lg:hidden">
          <div
            className="fixed inset-0 bg-slate-950/60"
            onClick={() => setMobileMenuOpen(false)}
          />
          <aside className="relative z-50 flex w-64 flex-col bg-[var(--bg-sidebar)] border-r border-[var(--border-color)]">
            <div className="flex h-16 items-center justify-between px-5 border-b border-[var(--border-color)]">
              <span className="font-display text-base font-bold text-[var(--accent-text)]">
                Meridian Voyages
              </span>
              <button
                type="button"
                aria-label="Close navigation"
                onClick={() => setMobileMenuOpen(false)}
                className="rounded-md p-1.5 text-[var(--text-primary)] hover:bg-[var(--bg-subtle)]"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <nav className="flex-1 space-y-1 px-3 py-4">
              {NAV_ITEMS.map((item) => {
                const Icon = item.icon;
                const isActive = activeTab === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => {
                      setActiveTab(item.id);
                      setMobileMenuOpen(false);
                    }}
                    className={`w-full flex items-center gap-3 rounded-md px-3 py-2.5 text-sm font-medium transition-colors whitespace-nowrap ${
                      isActive
                        ? 'bg-[var(--accent)] text-white'
                        : 'text-[var(--text-primary)] hover:bg-[var(--bg-subtle)]'
                    }`}
                  >
                    <Icon className="h-4 w-4 shrink-0" />
                    <span>{item.label}</span>
                  </button>
                );
              })}
            </nav>

            {renderThemeSwitch()}

            <div className="border-t border-[var(--border-color)] px-5 py-4">
              <p className="text-xs font-semibold text-[var(--text-primary)]">Bengaluru Operations Desk</p>
              <p className="text-xs text-[var(--text-secondary)] mt-0.5">Tour Bookings &amp; GST Billing</p>
            </div>
          </aside>
        </div>
      )}

      {/* Main Content Column */}
      <div className="flex-1 lg:pl-64 flex flex-col min-w-0">
        {/* Top Header Bar */}
        <header className="no-print sticky top-0 z-20 flex h-16 items-center justify-between gap-4 border-b border-[var(--border-color)] bg-[var(--bg-topbar)] px-6">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              aria-label="Open navigation"
              onClick={() => setMobileMenuOpen(true)}
              className="rounded-md p-1.5 text-[var(--text-primary)] hover:bg-[var(--bg-subtle)] lg:hidden"
            >
              <Menu className="h-5 w-5" />
            </button>
            <div className="flex items-center gap-2 text-sm truncate">
              <span className="text-[var(--text-secondary)] whitespace-nowrap">Travel & Tourism</span>
              <span className="opacity-40" aria-hidden="true">/</span>
              <h1 className="font-semibold text-[var(--text-primary)] truncate">
                {VIEW_TITLES[activeTab]}
              </h1>
            </div>
          </div>

          <div className="flex items-center gap-3 shrink-0">
            <button
              type="button"
              onClick={() => setActiveTab(activeTab === 'deliverables' ? 'bookings' : 'deliverables')}
              className="rounded-md bg-[var(--accent)] hover:bg-[var(--accent-hover)] px-4 py-2 text-xs font-medium text-white transition-colors whitespace-nowrap shrink-0"
            >
              {activeTab === 'deliverables' ? 'Open Booking Desk' : 'Python & .db Kit'}
            </button>
          </div>
        </header>

        {/* Active View Viewport */}
        <main className="flex-1 p-6 max-w-[1440px] w-full mx-auto">
          {activeTab === 'bookings' && (
            <BookingsDesk
              packages={packages}
              customers={customers}
              bookings={bookings}
              loading={loading}
              onRefresh={refreshAllData}
              onAlert={showAlert}
              onOpenInvoice={handleOpenInvoice}
              onQuickAddCustomer={() => setActiveTab('customers')}
            />
          )}

          {activeTab === 'invoice' && (
            <InvoiceStudio
              bookings={bookings}
              selectedBookingId={invoiceBookingId}
              onSelectBooking={setInvoiceBookingId}
            />
          )}

          {activeTab === 'packages' && (
            <PackagesView
              packages={packages}
              onRefresh={refreshAllData}
              onAlert={showAlert}
            />
          )}

          {activeTab === 'customers' && (
            <CustomersView
              customers={customers}
              onRefresh={refreshAllData}
              onAlert={showAlert}
            />
          )}

          {activeTab === 'deliverables' && <DeliverablesKit />}
        </main>
      </div>

      <AlertDialog
        dialog={alertDialog}
        onClose={() => setAlertDialog((prev) => ({ ...prev, open: false }))}
      />
    </div>
  );
}
