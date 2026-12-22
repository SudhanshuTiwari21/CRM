"use client";

import { usePermissions } from "@/components/auth/permissions-provider";
import type { ActivityBooking, BookingStatus, CancellationCategory, FlightBooking, HotelBooking, ProductType, VisaBooking } from "@prisma/client";
import type { BookingCustomerContact } from "@/lib/cash-customer";
import { BookingActions } from "@/components/booking/booking-actions";
import { EditBookingDialog } from "@/components/booking/edit-booking-dialog";
import { DeleteBookingDialog } from "@/components/booking/delete-booking-dialog";
import { CancelBookingDialog } from "@/components/booking/cancel-booking-dialog";

interface AdminBookingToolbarProps {
  bookingId: string;
  publicRef: string;
  productType: ProductType;
  status: BookingStatus;
  paymentStatus: string;
  pnr?: string | null;
  internalNotes?: string | null;
  totalAmount: number;
  cancellationCategory?: CancellationCategory;
  creditEnabled?: boolean;
  billingType: string;
  customerId: string;
  customerContact: BookingCustomerContact;
  flight?: FlightBooking | null;
  hotel?: HotelBooking | null;
  visa?: VisaBooking | null;
  activity?: ActivityBooking | null;
}

export function AdminBookingToolbar(props: AdminBookingToolbarProps) {
  const { can } = usePermissions();
  const canEdit = can("bookings", "edit");
  const canDelete = can("bookings", "delete");
  const showCancel =
    (can("bookings", "edit") || can("cancellations", "edit")) &&
    props.cancellationCategory &&
    (props.productType === "FLIGHT" || props.productType === "HOTEL");

  return (
    <div className="flex flex-wrap gap-2">
      {canEdit && (
        <EditBookingDialog
          bookingId={props.bookingId}
          productType={props.productType}
          paymentStatus={props.paymentStatus}
          billingType={props.billingType}
          customerId={props.customerId}
          customerContact={props.customerContact}
          pnr={props.pnr}
          internalNotes={props.internalNotes}
          totalAmount={props.totalAmount}
          flight={props.flight}
          hotel={props.hotel}
          visa={props.visa}
          activity={props.activity}
        />
      )}
      {showCancel && (
        <CancelBookingDialog
          bookingId={props.bookingId}
          publicRef={props.publicRef}
          productType={props.productType}
          status={props.status}
          totalAmount={props.totalAmount}
          category={props.cancellationCategory!}
          creditEnabled={props.creditEnabled}
        />
      )}
      {canDelete && <DeleteBookingDialog bookingId={props.bookingId} publicRef={props.publicRef} />}
      {canEdit && <BookingActions bookingId={props.bookingId} status={props.status} />}
    </div>
  );
}
