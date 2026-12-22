import type { BookingChannel, BookingStatus, ProductType } from "@prisma/client";

export const BOOKING_STATUS_LABELS: Record<BookingStatus, string> = {
  DRAFT: "Draft",
  PENDING_PAYMENT: "Pending Payment",
  PROCESSING: "Processing",
  CONFIRMED: "Confirmed",
  TICKET_SENT: "Ticket Sent",
  FAILED: "Failed",
  CANCELLED: "Cancelled",
};

export const BOOKING_STATUS_VARIANT: Record<BookingStatus, "default" | "secondary" | "success" | "warning" | "destructive" | "info" | "outline"> = {
  DRAFT: "secondary",
  PENDING_PAYMENT: "warning",
  PROCESSING: "info",
  CONFIRMED: "success",
  TICKET_SENT: "success",
  FAILED: "destructive",
  CANCELLED: "outline",
};

export const CHANNEL_LABELS: Record<BookingChannel, string> = {
  LIVE_API: "Live API",
  HELD: "Held",
  OFFLINE: "Offline Booking",
};

export const PRODUCT_LABELS: Record<ProductType, string> = {
  FLIGHT: "Flight",
  HOTEL: "Hotel",
  BUS: "Bus",
  VISA: "Visa",
  ACTIVITY: "Activities",
};

export const ACTIVITY_TRANSFER_OPTIONS = [
  "Without Transfers",
  "Shared Transfers",
  "Private Transfers",
] as const;

export const ACTIVITY_TICKET_TYPES = ["Adult", "Child", "Infant"] as const;

export const ACTIVITY_DEFAULT_TERMS = [
  "Please download the ticket from the booking dashboard to gain access to the venue.",
  "Kindly carry a Photo ID with you as they need to be produced at the entrance.",
  "There will be no refund for partly utilized services and in case the guest doesn't show up at the start time mentioned in the tour itinerary, the service provider reserves the right to charge 100% no-show fee.",
  "The service provider holds no responsibility if any component of an attraction is non-operational due to technical reasons or weather conditions.",
  "Disclaimer: The tickets are open-dated and valid for the duration mentioned above. Access to the attraction is subject to the operational days and timings of the venue.",
].join("\n");

export function activityMapsUrl(address?: string | null, mapsUrl?: string | null) {
  const explicit = mapsUrl?.trim();
  if (explicit) return explicit;
  const query = address?.trim();
  if (!query) return "";
  return `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(query)}`;
}

export const VISA_TYPE_OPTIONS = [
  { value: "TOURIST", label: "Tourist" },
  { value: "BUSINESS", label: "Business" },
  { value: "TRANSIT", label: "Transit" },
  { value: "STUDENT", label: "Student" },
  { value: "WORK", label: "Work" },
  { value: "MEDICAL", label: "Medical" },
  { value: "OTHER", label: "Other" },
] as const;

export const VISA_ENTRY_OPTIONS = [
  { value: "SINGLE", label: "Single Entry" },
  { value: "MULTIPLE", label: "Multiple Entry" },
] as const;

export const VISA_PROCESSING_OPTIONS = [
  { value: "NORMAL", label: "Normal" },
  { value: "URGENT", label: "Urgent" },
  { value: "EXPRESS", label: "Express" },
] as const;

export const PAYMENT_METHODS = [
  "Cash",
  "UPI",
  "Card",
  "Bank Transfer",
  "Wallet Balance",
  "Razorpay",
  "PayU",
  "CCAvenue",
  "PhonePe",
  "Paytm",
  "Stripe",
] as const;

export type PaymentMethod = (typeof PAYMENT_METHODS)[number];

export const NAV_ITEMS = [
  { href: "/dashboard", label: "Dashboard", icon: "LayoutDashboard" },
  { href: "/bookings", label: "Bookings", icon: "Plane" },
  { href: "/customers", label: "Customers", icon: "Users" },
  { href: "/documents", label: "Documents", icon: "FileText" },
  { href: "/reports", label: "Reports", icon: "BarChart3" },
  { href: "/settings", label: "Settings", icon: "Settings" },
] as const;
