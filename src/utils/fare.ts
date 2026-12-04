import type { FareBreakdown, HotelTier } from '../types';

export const HOTEL_TIERS: Array<{ label: HotelTier; multiplier: number; note: string }> = [
  { label: '3-Star Standard', multiplier: 1.0, note: 'Standard comfort' },
  { label: '4-Star Deluxe', multiplier: 1.25, note: '+25% room upgrade' },
  { label: '5-Star Luxury', multiplier: 1.6, note: '+60% resort tier' },
];

export const FLIGHT_FEE_PER_TRAVELER = 8500;
export const VISA_FEE_PER_TRAVELER = 3500;
export const CHILD_FARE_RATIO = 0.7;
export const GST_RATE = 0.05;

export const EMAIL_REGEX = /^[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}$/;
export const PHONE_REGEX = /^\+?[0-9\s\-]{10,15}$/;
export const PASSPORT_REGEX = /^[A-Z0-9]{6,12}$/;
export const DATE_REGEX = /^\d{4}-\d{2}-\d{2}$/;

export function calculateFareBreakdown(
  basePricePp: number,
  hotelRating: HotelTier,
  adults: number,
  children: number,
  flightIncluded: boolean,
  visaAssistance: boolean
): FareBreakdown {
  const tier = HOTEL_TIERS.find((t) => t.label === hotelRating);
  const multiplier = tier ? tier.multiplier : 1.0;
  const adjustedPp = Math.round(basePricePp * multiplier * 100) / 100;

  const adultCost = Math.round(adjustedPp * adults * 100) / 100;
  const childCost = Math.round(adjustedPp * CHILD_FARE_RATIO * children * 100) / 100;
  const pax = adults + children;

  const flightCost = flightIncluded ? FLIGHT_FEE_PER_TRAVELER * pax : 0;
  const visaCost = visaAssistance ? VISA_FEE_PER_TRAVELER * pax : 0;

  const subtotal = Math.round((adultCost + childCost + flightCost + visaCost) * 100) / 100;
  const gstAmount = Math.round(subtotal * GST_RATE * 100) / 100;
  const totalFare = Math.round((subtotal + gstAmount) * 100) / 100;

  return {
    multiplier,
    adjustedPp,
    adultCost,
    childCost,
    flightCost,
    visaCost,
    subtotal,
    gstAmount,
    totalFare,
  };
}

export function formatINR(amount: number): string {
  return new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(amount);
}

export function validateCustomerInputs(
  name: string,
  phone: string,
  email: string,
  passportNo: string
): string | null {
  if (!name.trim() || name.trim().length < 2) {
    return 'Customer Name must be at least 2 characters.';
  }
  const cleanPhone = phone.trim();
  const digits = cleanPhone.replace(/\D/g, '');
  if (!PHONE_REGEX.test(cleanPhone) || digits.length < 10) {
    return 'Invalid Phone Number. Enter 10-15 digits (optional +, spaces, or hyphens).';
  }
  if (!EMAIL_REGEX.test(email.trim())) {
    return 'Invalid Email Address format (e.g., traveler@domain.com).';
  }
  if (!PASSPORT_REGEX.test(passportNo.trim().toUpperCase())) {
    return 'Invalid Passport Number. Use 6-12 uppercase alphanumeric characters.';
  }
  return null;
}

export function validateTravelDate(dateText: string): string | null {
  const clean = dateText.trim();
  if (!DATE_REGEX.test(clean)) {
    return 'Invalid Travel Date. Use YYYY-MM-DD format (e.g., 2026-12-20).';
  }
  const parsed = new Date(`${clean}T00:00:00Z`);
  if (Number.isNaN(parsed.getTime()) || parsed.toISOString().slice(0, 10) !== clean) {
    return 'Travel Date is not a valid calendar date.';
  }
  return null;
}
