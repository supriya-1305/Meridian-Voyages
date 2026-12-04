export type ViewTab = 'bookings' | 'invoice' | 'packages' | 'customers' | 'deliverables';

export type HotelTier = '3-Star Standard' | '4-Star Deluxe' | '5-Star Luxury';

export type BookingStatus = 'Confirmed' | 'Pending' | 'Partial Paid' | 'Cancelled';

export interface TourPackage {
  package_id: number;
  dest_name: string;
  days_nights: string;
  base_price_pp: number;
  highlights: string;
}

export interface Customer {
  cust_id: number;
  name: string;
  phone: string;
  email: string;
  passport_no: string;
}

export interface Booking {
  booking_id: number;
  package_id: number;
  dest_name: string;
  days_nights: string;
  base_price_pp: number;
  highlights: string;
  cust_id: number;
  customer_name: string;
  customer_phone: string;
  customer_email: string;
  passport_no: string;
  travel_date: string;
  adults: number;
  children: number;
  total_fare: number;
  advance_paid: number;
  balance: number;
  status: BookingStatus;
  hotel_rating: HotelTier;
  flight_included: number;
  visa_assistance: number;
}

export interface FareBreakdown {
  multiplier: number;
  adjustedPp: number;
  adultCost: number;
  childCost: number;
  flightCost: number;
  visaCost: number;
  subtotal: number;
  gstAmount: number;
  totalFare: number;
}

export interface DeliverablesInfo {
  sourceCode: string;
  schema: Array<{ name: string; sql: string }>;
  counts: {
    packages: number;
    customers: number;
    bookings: number;
  };
  dbBytes: number;
}

export interface AlertDialogState {
  open: boolean;
  tone: 'info' | 'warning' | 'error' | 'confirm';
  title: string;
  message: string;
  confirmLabel?: string;
  onConfirm?: () => void;
}
