"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { useForm, useFieldArray, type Resolver } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { Building2, CreditCard, FileText, Pencil, Plane, Ticket } from "lucide-react";
import { toast } from "sonner";
import type { ActivityBooking, FlightBooking, HotelBooking, VisaBooking } from "@prisma/client";
import type { ActivityTicket } from "@/types/booking";
import { ACTIVITY_DEFAULT_TERMS, ACTIVITY_TICKET_TYPES, ACTIVITY_TRANSFER_OPTIONS } from "@/lib/constants";
import { VISA_CASE_STATUS_OPTIONS } from "@/lib/visa-tracking";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { FlightBookingFields } from "@/components/booking/flight-booking-fields";
import { FlightInvoiceFields } from "@/components/booking/flight-invoice-fields";
import { HotelInvoiceFields } from "@/components/booking/hotel-invoice-fields";
import { HotelBookingFields } from "@/components/booking/hotel-booking-fields";
import {
  CustomerEditFields,
  CustomerEditFieldsControlled,
  type CustomerEditFieldValues,
} from "@/components/booking/customer-edit-fields";
import {
  EditDialogFooter,
  EditFormSection,
  FormSettingToggle,
  PaymentStatusChip,
} from "@/components/booking/edit-form-section";
import type { WizardForm } from "@/components/booking/offline-booking-wizard";
import {
  buildCustomerEditFormValues,
  buildFlightEditFormValues,
  flightEditFormSchema,
  normalizeFlightEditPayload,
  type FlightEditFormValues,
} from "@/lib/flight-edit-form";
import {
  buildHotelEditFormValues,
  hotelEditFormSchema,
  normalizeHotelEditPayload,
  type HotelEditFormValues,
} from "@/lib/hotel-edit-form";
import type { BookingCustomerContact } from "@/lib/cash-customer";
import { getFirstFormErrorMessage } from "@/lib/form-errors";
import {
  EditLedgerCustomerPicker,
  ledgerSelectionPayload,
  type EditLedgerSelection,
} from "@/components/booking/edit-ledger-customer-picker";

type FlightEditWizardForm = Omit<WizardForm, "billingType" | "ledgerMode" | "customerId"> &
  Pick<FlightEditFormValues, "pnr" | "internalNotes">;

type HotelEditWizardForm = Omit<WizardForm, "billingType" | "ledgerMode" | "customerId"> &
  Pick<HotelEditFormValues, "pnr" | "internalNotes">;

const PAYMENT_METHOD_OPTIONS = ["UPI", "Cash", "Card", "Bank Transfer"] as const;

function buildPaymentPayload(markAsPaid: boolean, paymentMethod: string) {
  if (!markAsPaid) return {};
  return {
    paymentStatus: "PAID" as const,
    paymentMethod,
  };
}

function MarkPaymentPaidFields({
  paymentStatus,
  markAsPaid,
  onMarkAsPaidChange,
  paymentMethod,
  onPaymentMethodChange,
}: {
  paymentStatus: string;
  markAsPaid: boolean;
  onMarkAsPaidChange: (value: boolean) => void;
  paymentMethod: string;
  onPaymentMethodChange: (value: string) => void;
}) {
  const canMarkPaid = paymentStatus === "PENDING" || paymentStatus === "FAILED";

  if (!canMarkPaid) {
    return (
      <div className="flex items-center justify-between rounded-lg border bg-muted/20 px-4 py-3">
        <div>
          <p className="text-sm font-medium">Payment recorded</p>
          <p className="text-xs text-muted-foreground">Status cannot be changed from this screen.</p>
        </div>
        <PaymentStatusChip status={paymentStatus} />
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between gap-3">
        <p className="text-sm text-muted-foreground">
          Payment is currently <PaymentStatusChip status={paymentStatus} />
        </p>
      </div>
      <FormSettingToggle
        label="Mark as paid"
        description="Record payment and update booking status"
        checked={markAsPaid}
        onCheckedChange={onMarkAsPaidChange}
      />
      {markAsPaid && (
        <div className="space-y-2">
          <Label>Payment Method *</Label>
          <Select value={paymentMethod} onValueChange={onPaymentMethodChange}>
            <SelectTrigger>
              <SelectValue placeholder="How was payment received?" />
            </SelectTrigger>
            <SelectContent>
              {PAYMENT_METHOD_OPTIONS.map((method) => (
                <SelectItem key={method} value={method}>
                  {method}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
      )}
    </div>
  );
}

interface EditBookingDialogProps {
  bookingId: string;
  productType: string;
  paymentStatus: string;
  billingType: string;
  customerId: string;
  customerContact: BookingCustomerContact;
  pnr?: string | null;
  internalNotes?: string | null;
  totalAmount: number;
  flight?: FlightBooking | null;
  hotel?: HotelBooking | null;
  visa?: VisaBooking | null;
  activity?: ActivityBooking | null;
}

function initialLedgerSelection(billingType: string, customerId: string): EditLedgerSelection {
  return {
    mode: billingType === "LEDGER" ? "EXISTING" : undefined,
    customerId: billingType === "LEDGER" ? customerId : undefined,
    billTo: "INDIVIDUAL",
    contactPerson: "",
  };
}

function applyCustomerFieldsToForm(
  form: { setValue: (name: never, value: never) => void },
  fields: CustomerEditFieldValues
) {
  const set = form.setValue as (name: string, value: unknown, options?: { shouldDirty: boolean }) => void;
  set("customer.title", fields.title || "Mr", { shouldDirty: true });
  set("customer.name", fields.name, { shouldDirty: true });
  set("customer.phone", fields.phone, { shouldDirty: true });
  set("customer.email", fields.email || "", { shouldDirty: true });
  set("customer.pan", fields.pan || "", { shouldDirty: true });
  set("customer.gstin", fields.gstin || "", { shouldDirty: true });
  set("customer.address", fields.address || "", { shouldDirty: true });
  set("customer.city", fields.city || "", { shouldDirty: true });
  set("customer.state", fields.state || "", { shouldDirty: true });
  set("customer.pincode", fields.pincode || "", { shouldDirty: true });
}

function buildCustomerPayload(customer: CustomerEditFieldValues) {
  return {
    title: customer.title,
    name: customer.name.trim(),
    phone: customer.phone,
    email: customer.email?.trim() || undefined,
    pan: customer.pan?.trim().toUpperCase() || undefined,
    gstin: customer.gstin?.trim() || undefined,
    address: customer.address?.trim() || undefined,
    city: customer.city?.trim() || undefined,
    state: customer.state?.trim() || undefined,
    pincode: customer.pincode?.trim() || undefined,
  };
}

function SimpleEditForm({
  bookingId,
  productType,
  paymentStatus,
  billingType,
  customerId,
  customerContact,
  pnr,
  internalNotes,
  totalAmount,
  flight,
  visa,
  activity,
  onClose,
}: EditBookingDialogProps & { onClose: () => void }) {
  const router = useRouter();
  const [loading, setLoading] = useState(false);
  const [markAsPaid, setMarkAsPaid] = useState(false);
  const [paymentMethod, setPaymentMethod] = useState<string>("Cash");
  const [customer, setCustomer] = useState<CustomerEditFieldValues>(() =>
    buildCustomerEditFormValues(customerContact)
  );
  const [ledgerSelection, setLedgerSelection] = useState<EditLedgerSelection>(() =>
    initialLedgerSelection(billingType, customerId)
  );
  const [form, setForm] = useState({
    pnr: pnr || "",
    internalNotes: internalNotes || "",
    totalAmount: String(totalAmount),
    invoiceNarration: flight?.invoiceNarration || "",
    showPassengerName: Boolean(flight?.showPassengerName),
    showTravelDate: Boolean(flight?.showTravelDate),
    showJourneyTiming: Boolean(flight?.showJourneyTiming),
    combineInvoicePassengers: Boolean(flight?.combineInvoicePassengers),
    baseFare: flight?.baseFare != null ? String(flight.baseFare) : "",
    serviceCharge: flight?.serviceCharge != null ? String(flight.serviceCharge) : "",
    discountAmount: flight?.discountAmount != null ? String(flight.discountAmount) : "",
    destinationCountry: visa?.destinationCountry || "",
    visaType: visa?.visaType || "TOURIST",
    applicationRef: visa?.applicationRef || "",
    visaNumber: visa?.visaNumber || "",
    remarks: visa?.remarks || "",
    trackingEnabled: Boolean(visa?.trackingEnabled),
    caseStatus: visa?.caseStatus || "DOCUMENTS_PENDING",
    trackingNumber: visa?.trackingNumber || "",
    trackingUrl: visa?.trackingUrl || "",
    trackingNote: "",
    activityName: activity?.activityName || "",
    bookingReference: activity?.bookingReference || "",
    guestTitle: activity?.guestTitle || "Mr",
    guestName: activity?.guestName || "",
    travelDate: activity?.travelDate ? String(activity.travelDate).slice(0, 10) : "",
    transferType: activity?.transferType || "Without Transfers",
    validTill: activity?.validTill ? String(activity.validTill).slice(0, 10) : "",
    duration: activity?.duration || "",
    timings: activity?.timings || "",
    venueAddress: activity?.venueAddress || "",
    mapsUrl: activity?.mapsUrl || "",
    terms: activity?.terms || ACTIVITY_DEFAULT_TERMS,
  });
  const [activityTickets, setActivityTickets] = useState<ActivityTicket[]>(() => {
    const tickets = Array.isArray(activity?.tickets) ? (activity.tickets as unknown as ActivityTicket[]) : [];
    return tickets.length ? tickets : [{ guestName: "", type: "Adult", scanCode: "" }];
  });

  async function handleSave() {
    if (markAsPaid && !paymentMethod) {
      toast.error("Select a payment method");
      return;
    }

    setLoading(true);
    try {
      const payload: Record<string, unknown> = {
        pnr: form.pnr.trim() || undefined,
        internalNotes: form.internalNotes,
        customer: {
          ...buildCustomerPayload(customer),
          contactPerson: ledgerSelection.contactPerson.trim() || undefined,
        },
        ...ledgerSelectionPayload(ledgerSelection),
        regenerateDocuments: true,
        ...buildPaymentPayload(markAsPaid, paymentMethod),
      };

      if (productType === "VISA") {
        payload.destinationCountry = form.destinationCountry.trim() || undefined;
        payload.visaType = form.visaType || undefined;
        payload.applicationRef = form.applicationRef.trim() || undefined;
        payload.visaNumber = form.visaNumber.trim() || undefined;
        payload.remarks = form.remarks.trim() || undefined;
        payload.trackingEnabled = form.trackingEnabled;
        payload.caseStatus = form.caseStatus || "DOCUMENTS_PENDING";
        payload.trackingNumber = form.trackingNumber.trim();
        payload.trackingUrl = form.trackingUrl.trim();
        payload.trackingNote = form.trackingNote.trim() || undefined;
        payload.totalAmount = Number(form.totalAmount);
      } else if (productType === "ACTIVITY") {
        payload.activityName = form.activityName.trim() || undefined;
        payload.bookingReference = form.bookingReference.trim() || undefined;
        payload.guestTitle = form.guestTitle.trim() || "Mr";
        payload.guestName = form.guestName.trim() || undefined;
        payload.travelDate = form.travelDate || undefined;
        payload.transferType = form.transferType.trim() || undefined;
        payload.validTill = form.validTill || undefined;
        payload.duration = form.duration.trim() || undefined;
        payload.timings = form.timings.trim() || undefined;
        payload.venueAddress = form.venueAddress.trim() || undefined;
        payload.mapsUrl = form.mapsUrl.trim() || undefined;
        payload.terms = form.terms.trim() || undefined;
        payload.tickets = activityTickets.map((ticket) => ({
          guestName: ticket.guestName?.trim() || undefined,
          type: ticket.type || "Adult",
          scanCode: ticket.scanCode?.trim() || undefined,
        }));
        payload.totalAmount = Number(form.totalAmount);
      } else if (productType !== "FLIGHT") {
        payload.totalAmount = Number(form.totalAmount);
      } else {
        payload.invoiceNarration = form.invoiceNarration;
        payload.showPassengerName = form.showPassengerName;
        payload.showTravelDate = form.showTravelDate;
        payload.showJourneyTiming = form.showJourneyTiming;
        payload.combineInvoicePassengers = form.combineInvoicePassengers;
        if (form.baseFare) payload.baseFare = Number(form.baseFare);
        if (form.serviceCharge) payload.serviceCharge = Number(form.serviceCharge);
        if (form.discountAmount) payload.discountAmount = Number(form.discountAmount);
        if (form.totalAmount) payload.totalAmount = Number(form.totalAmount);
      }

      const res = await fetch(`/api/crm/bookings/${bookingId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Update failed");

      toast.success(markAsPaid ? "Booking updated and marked as paid" : "Booking updated - documents regenerated");
      onClose();
      router.refresh();
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Update failed");
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <div className="flex-1 space-y-5 overflow-y-auto pr-1">
        <EditFormSection title="Booking Reference" description="PNR or supplier confirmation number">
          <div className="space-y-2">
            <Label>PNR / Confirmation</Label>
            <Input
              value={form.pnr}
              onChange={(e) => setForm({ ...form, pnr: e.target.value.toUpperCase() })}
              placeholder="e.g. UC9WTSJS"
              className="font-mono tracking-wide"
            />
          </div>
        </EditFormSection>

        <EditFormSection title="Customer" description="Contact and billing details on invoice and voucher">
          <EditLedgerCustomerPicker
            selection={ledgerSelection}
            onSelectionChange={setLedgerSelection}
            onCustomerPicked={(fields) => setCustomer((current) => ({ ...current, ...fields }))}
          />
          <CustomerEditFieldsControlled
            value={customer}
            onChange={setCustomer}
            billingType={ledgerSelection.mode ? "LEDGER" : billingType}
          />
        </EditFormSection>

        {productType === "FLIGHT" && (
          <EditFormSection title="Invoice & Pricing" description="Fare breakup shown on tax invoice">
            <FormSettingToggle
              label="Combine passengers on invoice"
              description="One fare line for the booking instead of separate lines per passenger"
              checked={form.combineInvoicePassengers}
              onCheckedChange={(v) => setForm({ ...form, combineInvoicePassengers: v })}
            />
            <FormSettingToggle
              label="Show passenger name"
              description="Show passenger name(s) in the fare description"
              checked={form.showPassengerName}
              onCheckedChange={(v) => setForm({ ...form, showPassengerName: v })}
            />
            <FormSettingToggle
              label="Show travel date"
              description="Show departure date on journey details"
              checked={form.showTravelDate}
              onCheckedChange={(v) => setForm({ ...form, showTravelDate: v })}
            />
            <FormSettingToggle
              label="Show journey timing"
              description="Show departure time on journey details"
              checked={form.showJourneyTiming}
              onCheckedChange={(v) => setForm({ ...form, showJourneyTiming: v })}
            />
            <div className="space-y-2">
              <Label>Invoice Remarks / Narration</Label>
              <Textarea
                value={form.invoiceNarration}
                onChange={(e) => setForm({ ...form, invoiceNarration: e.target.value })}
                rows={3}
                placeholder="e.g. Sector - MAA-CCU 11100/-"
                className="resize-y"
              />
            </div>
            <div className="grid gap-4 sm:grid-cols-2">
              <div className="space-y-2">
                <Label>Base Fare (INR)</Label>
                <Input
                  type="number"
                  value={form.baseFare}
                  onChange={(e) => setForm({ ...form, baseFare: e.target.value })}
                />
              </div>
              <div className="space-y-2">
                <Label>Service Charge (INR)</Label>
                <Input
                  type="number"
                  value={form.serviceCharge}
                  onChange={(e) => setForm({ ...form, serviceCharge: e.target.value })}
                />
              </div>
              <div className="space-y-2">
                <Label>Discount (INR)</Label>
                <Input
                  type="number"
                  value={form.discountAmount}
                  onChange={(e) => setForm({ ...form, discountAmount: e.target.value })}
                />
              </div>
              <div className="space-y-2">
                <Label>Total Amount (INR)</Label>
                <Input
                  type="number"
                  value={form.totalAmount}
                  onChange={(e) => setForm({ ...form, totalAmount: e.target.value })}
                />
              </div>
            </div>
          </EditFormSection>
        )}

        {productType === "VISA" && (
          <EditFormSection title="Visa Details">
            <div className="grid gap-3 sm:grid-cols-2">
              <div className="space-y-2">
                <Label>Destination Country</Label>
                <Input
                  value={form.destinationCountry}
                  onChange={(e) => setForm({ ...form, destinationCountry: e.target.value })}
                />
              </div>
              <div className="space-y-2">
                <Label>Visa Type</Label>
                <Input
                  value={form.visaType}
                  onChange={(e) => setForm({ ...form, visaType: e.target.value })}
                />
              </div>
              <div className="space-y-2">
                <Label>Application Ref</Label>
                <Input
                  value={form.applicationRef}
                  onChange={(e) => setForm({ ...form, applicationRef: e.target.value })}
                />
              </div>
              <div className="space-y-2">
                <Label>Visa Number</Label>
                <Input
                  value={form.visaNumber}
                  onChange={(e) => setForm({ ...form, visaNumber: e.target.value })}
                />
              </div>
              <div className="space-y-2 sm:col-span-2">
                <Label>Remarks</Label>
                <Textarea
                  value={form.remarks}
                  onChange={(e) => setForm({ ...form, remarks: e.target.value })}
                  rows={2}
                />
              </div>
            </div>
            <FormSettingToggle
              label="Track this visa case"
              description="Optional. Keep the application stage and tracking updates on this booking."
              checked={form.trackingEnabled}
              onCheckedChange={(checked) => setForm({ ...form, trackingEnabled: checked })}
            />
            {form.trackingEnabled ? (
              <div className="grid gap-3 sm:grid-cols-2">
                <div className="space-y-2">
                  <Label>Case status</Label>
                  <Select
                    value={form.caseStatus}
                    onValueChange={(value) => setForm({ ...form, caseStatus: value })}
                  >
                    <SelectTrigger>
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      {VISA_CASE_STATUS_OPTIONS.map((option) => (
                        <SelectItem key={option.value} value={option.value}>
                          {option.label}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
                <div className="space-y-2">
                  <Label>Tracking number</Label>
                  <Input
                    value={form.trackingNumber}
                    onChange={(e) => setForm({ ...form, trackingNumber: e.target.value })}
                    placeholder="Embassy or VAC tracking no."
                  />
                </div>
                <div className="space-y-2 sm:col-span-2">
                  <Label>Tracking link</Label>
                  <Input
                    value={form.trackingUrl}
                    onChange={(e) => setForm({ ...form, trackingUrl: e.target.value })}
                    placeholder="https://"
                  />
                </div>
                <div className="space-y-2 sm:col-span-2">
                  <Label>Update note</Label>
                  <Textarea
                    value={form.trackingNote}
                    onChange={(e) => setForm({ ...form, trackingNote: e.target.value })}
                    rows={2}
                    placeholder="Submitted at VAC, passport received..."
                  />
                </div>
              </div>
            ) : null}
          </EditFormSection>
        )}

        {productType === "ACTIVITY" && (
          <EditFormSection title="Activities Details">
            <div className="grid gap-3 sm:grid-cols-2">
              <div className="space-y-2 sm:col-span-2">
                <Label>Activity Name</Label>
                <Input
                  value={form.activityName}
                  onChange={(e) => setForm({ ...form, activityName: e.target.value })}
                />
              </div>
              <div className="space-y-2">
                <Label>Booking Reference</Label>
                <Input
                  value={form.bookingReference}
                  onChange={(e) => setForm({ ...form, bookingReference: e.target.value })}
                />
              </div>
              <div className="space-y-2">
                <Label>Travel Date</Label>
                <Input
                  type="date"
                  value={form.travelDate}
                  onChange={(e) => setForm({ ...form, travelDate: e.target.value })}
                />
              </div>
              <div className="space-y-2">
                <Label>Guest Title</Label>
                <Input
                  value={form.guestTitle}
                  onChange={(e) => setForm({ ...form, guestTitle: e.target.value })}
                />
              </div>
              <div className="space-y-2">
                <Label>Guest Name</Label>
                <Input
                  value={form.guestName}
                  onChange={(e) => setForm({ ...form, guestName: e.target.value })}
                />
              </div>
              <div className="space-y-2">
                <Label>Transfer Type</Label>
                <Select
                  value={form.transferType}
                  onValueChange={(v) => setForm({ ...form, transferType: v })}
                >
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {ACTIVITY_TRANSFER_OPTIONS.map((option) => (
                      <SelectItem key={option} value={option}>
                        {option}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-2">
                <Label>Valid Till</Label>
                <Input
                  type="date"
                  value={form.validTill}
                  onChange={(e) => setForm({ ...form, validTill: e.target.value })}
                />
              </div>
              <div className="space-y-2">
                <Label>Duration (Approximately)</Label>
                <Input
                  value={form.duration}
                  onChange={(e) => setForm({ ...form, duration: e.target.value })}
                />
              </div>
              <div className="space-y-2">
                <Label>Timings</Label>
                <Input
                  value={form.timings}
                  onChange={(e) => setForm({ ...form, timings: e.target.value })}
                />
              </div>
              <div className="space-y-2 sm:col-span-2">
                <Label>How to get here</Label>
                <Textarea
                  value={form.venueAddress}
                  onChange={(e) => setForm({ ...form, venueAddress: e.target.value })}
                  rows={3}
                />
              </div>
              <div className="space-y-2 sm:col-span-2">
                <Label>Open in Google Maps</Label>
                <Input
                  value={form.mapsUrl}
                  onChange={(e) => setForm({ ...form, mapsUrl: e.target.value })}
                />
              </div>
              <div className="space-y-3 sm:col-span-2">
                <Label>Ticket Details</Label>
                {activityTickets.map((ticket, index) => (
                  <div key={index} className="grid gap-2 rounded-lg border p-3 sm:grid-cols-3">
                    <Input
                      value={ticket.guestName || ""}
                      placeholder="Guest Name"
                      onChange={(e) =>
                        setActivityTickets((rows) =>
                          rows.map((row, i) => (i === index ? { ...row, guestName: e.target.value } : row))
                        )
                      }
                    />
                    <Select
                      value={ticket.type || "Adult"}
                      onValueChange={(v) =>
                        setActivityTickets((rows) =>
                          rows.map((row, i) =>
                            i === index ? { ...row, type: v as ActivityTicket["type"] } : row
                          )
                        )
                      }
                    >
                      <SelectTrigger>
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        {ACTIVITY_TICKET_TYPES.map((type) => (
                          <SelectItem key={type} value={type}>
                            {type}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                    <Input
                      value={ticket.scanCode || ""}
                      placeholder="Scan Code"
                      onChange={(e) =>
                        setActivityTickets((rows) =>
                          rows.map((row, i) => (i === index ? { ...row, scanCode: e.target.value } : row))
                        )
                      }
                    />
                  </div>
                ))}
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() =>
                    setActivityTickets((rows) => [...rows, { guestName: form.guestName, type: "Adult", scanCode: "" }])
                  }
                >
                  Add Ticket
                </Button>
              </div>
              <div className="space-y-2 sm:col-span-2">
                <Label>Terms and Conditions for Tickets</Label>
                <Textarea
                  value={form.terms}
                  onChange={(e) => setForm({ ...form, terms: e.target.value })}
                  rows={5}
                />
              </div>
            </div>
          </EditFormSection>
        )}

        {productType !== "FLIGHT" && (
          <EditFormSection title="Pricing">
            <div className="space-y-2">
              <Label>Total Amount (INR)</Label>
              <Input
                type="number"
                value={form.totalAmount}
                onChange={(e) => setForm({ ...form, totalAmount: e.target.value })}
              />
            </div>
          </EditFormSection>
        )}

        <EditFormSection title="Internal Notes" description="Staff-only - not shown on voucher or invoice">
          <Textarea
            value={form.internalNotes}
            onChange={(e) => setForm({ ...form, internalNotes: e.target.value })}
            rows={4}
            placeholder="WhatsApp conversation notes, follow-up reminders..."
            className="resize-y min-h-[100px]"
          />
        </EditFormSection>

        <EditFormSection title="Payment" description="Record payment received after booking">
          <MarkPaymentPaidFields
            paymentStatus={paymentStatus}
            markAsPaid={markAsPaid}
            onMarkAsPaidChange={setMarkAsPaid}
            paymentMethod={paymentMethod}
            onPaymentMethodChange={setPaymentMethod}
          />
        </EditFormSection>
      </div>

      <EditDialogFooter
        onCancel={onClose}
        onSave={handleSave}
        loading={loading}
        saveLabel={markAsPaid ? "Save & Mark Paid" : "Save & Regenerate"}
      />
    </div>
  );
}

function FlightEditForm({
  bookingId,
  flight,
  billingType,
  customerId,
  customerContact,
  paymentStatus,
  pnr,
  internalNotes,
  totalAmount,
  onClose,
}: {
  bookingId: string;
  flight: FlightBooking;
  billingType: string;
  customerId: string;
  customerContact: BookingCustomerContact;
  paymentStatus: string;
  pnr?: string | null;
  internalNotes?: string | null;
  totalAmount: number;
  onClose: () => void;
}) {
  const router = useRouter();
  const [loading, setLoading] = useState(false);
  const [markAsPaid, setMarkAsPaid] = useState(false);
  const [paymentMethod, setPaymentMethod] = useState<string>("Cash");
  const [ledgerSelection, setLedgerSelection] = useState<EditLedgerSelection>(() =>
    initialLedgerSelection(billingType, customerId)
  );

  const form = useForm<FlightEditWizardForm>({
    resolver: zodResolver(flightEditFormSchema) as Resolver<FlightEditWizardForm>,
    defaultValues: buildFlightEditFormValues(flight, customerContact, { pnr, internalNotes, totalAmount }) as FlightEditWizardForm,
  });

  const {
    fields: segmentFields,
    append: appendSegment,
    remove: removeSegment,
  } = useFieldArray({ control: form.control, name: "segments" });

  const {
    fields: passengerFields,
    append: appendPassenger,
    remove: removePassenger,
  } = useFieldArray({ control: form.control, name: "passengers" });

  async function handleSave() {
    let hasErrors = false;
    await form.handleSubmit(
      async () => {},
      (errors) => {
        hasErrors = true;
        toast.error(getFirstFormErrorMessage(errors));
      }
    )();
    if (hasErrors) return;
    if (markAsPaid && !paymentMethod) {
      toast.error("Select a payment method");
      return;
    }

    setLoading(true);
    try {
      const payload = {
        ...normalizeFlightEditPayload(form.getValues() as FlightEditFormValues),
        ...ledgerSelectionPayload(ledgerSelection),
        ...buildPaymentPayload(markAsPaid, paymentMethod),
      };
      const res = await fetch(`/api/crm/bookings/${bookingId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Update failed");

      toast.success(markAsPaid ? "Booking updated and marked as paid" : "Booking updated - documents regenerated");
      onClose();
      router.refresh();
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Update failed");
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <div className="flex-1 space-y-5 overflow-y-auto pr-1">
        <EditFormSection title="Booking Reference" description="PNR or airline confirmation number">
          <div className="space-y-2">
            <Label htmlFor="edit-pnr">PNR / Confirmation</Label>
            <Input
              id="edit-pnr"
              {...form.register("pnr")}
              placeholder="e.g. B5ETJP"
              className="font-mono tracking-wide"
            />
          </div>
        </EditFormSection>

        <EditFormSection title="Customer" description="Contact and billing details on invoice and voucher">
          <EditLedgerCustomerPicker
            selection={ledgerSelection}
            onSelectionChange={setLedgerSelection}
            onCustomerPicked={(fields, customer) => {
              applyCustomerFieldsToForm(form, fields);
              if (customer.gstin) form.setValue("buyerGstin" as never, customer.gstin.toUpperCase() as never);
            }}
          />
          <CustomerEditFields form={form} billingType={ledgerSelection.mode ? "LEDGER" : billingType} />
        </EditFormSection>

        <EditFormSection title="Flight Itinerary" description="Segments, passengers, and travel options">
          <FlightBookingFields
            form={form as unknown as ReturnType<typeof useForm<WizardForm>>}
            segmentFields={segmentFields}
            appendSegment={appendSegment as never}
            removeSegment={removeSegment}
            passengerFields={passengerFields}
            appendPassenger={appendPassenger as never}
            removePassenger={removePassenger}
          />
        </EditFormSection>

        <EditFormSection title="Invoice & Pricing" description="Fare breakup, tax category, and invoice narration">
          <FlightInvoiceFields form={form as unknown as ReturnType<typeof useForm<WizardForm>>} />
        </EditFormSection>

        <EditFormSection title="Internal Notes" description="Staff-only - not printed on voucher or invoice">
          <Textarea
            {...form.register("internalNotes")}
            rows={4}
            placeholder="WhatsApp conversation notes, follow-up reminders..."
            className="resize-y min-h-[100px]"
          />
        </EditFormSection>

        <EditFormSection title="Payment" description="Record payment when received from customer">
          <MarkPaymentPaidFields
            paymentStatus={paymentStatus}
            markAsPaid={markAsPaid}
            onMarkAsPaidChange={setMarkAsPaid}
            paymentMethod={paymentMethod}
            onPaymentMethodChange={setPaymentMethod}
          />
        </EditFormSection>
      </div>

      <EditDialogFooter
        onCancel={onClose}
        onSave={handleSave}
        loading={loading}
        saveLabel={markAsPaid ? "Save & Mark Paid" : "Save & Regenerate"}
      />
    </div>
  );
}

function HotelEditForm({
  bookingId,
  hotel,
  billingType,
  customerId,
  customerContact,
  paymentStatus,
  pnr,
  internalNotes,
  totalAmount,
  onClose,
}: {
  bookingId: string;
  hotel: HotelBooking;
  billingType: string;
  customerId: string;
  customerContact: BookingCustomerContact;
  paymentStatus: string;
  pnr?: string | null;
  internalNotes?: string | null;
  totalAmount: number;
  onClose: () => void;
}) {
  const router = useRouter();
  const [loading, setLoading] = useState(false);
  const [markAsPaid, setMarkAsPaid] = useState(false);
  const [paymentMethod, setPaymentMethod] = useState<string>("Cash");
  const [ledgerSelection, setLedgerSelection] = useState<EditLedgerSelection>(() =>
    initialLedgerSelection(billingType, customerId)
  );

  const form = useForm<HotelEditWizardForm>({
    resolver: zodResolver(hotelEditFormSchema) as Resolver<HotelEditWizardForm>,
    defaultValues: buildHotelEditFormValues(hotel, customerContact, {
      pnr,
      internalNotes,
      totalAmount,
    }) as HotelEditWizardForm,
  });

  const { fields: guestFields, append: appendGuest } = useFieldArray({
    control: form.control,
    name: "guests",
  });

  async function handleSave() {
    let hasErrors = false;
    await form.handleSubmit(
      async () => {},
      (errors) => {
        hasErrors = true;
        toast.error(getFirstFormErrorMessage(errors));
      }
    )();
    if (hasErrors) return;
    if (markAsPaid && !paymentMethod) {
      toast.error("Select a payment method");
      return;
    }

    setLoading(true);
    try {
      const payload = {
        ...normalizeHotelEditPayload(form.getValues() as HotelEditFormValues),
        ...ledgerSelectionPayload(ledgerSelection),
        ...buildPaymentPayload(markAsPaid, paymentMethod),
      };
      const res = await fetch(`/api/crm/bookings/${bookingId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Update failed");

      toast.success(markAsPaid ? "Booking updated and marked as paid" : "Booking updated - documents regenerated");
      onClose();
      router.refresh();
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Update failed");
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <div className="flex-1 space-y-5 overflow-y-auto pr-1">
        <EditFormSection title="Booking Reference" description="Hotel confirmation / supplier reference">
          <div className="space-y-2">
            <Label htmlFor="edit-hotel-pnr">Confirmation / PNR</Label>
            <Input
              id="edit-hotel-pnr"
              {...form.register("pnr")}
              placeholder="e.g. HTLS-12345"
              className="font-mono tracking-wide"
            />
          </div>
        </EditFormSection>

        <EditFormSection title="Customer" description="Contact and billing details on invoice and voucher">
          <EditLedgerCustomerPicker
            selection={ledgerSelection}
            onSelectionChange={setLedgerSelection}
            onCustomerPicked={(fields, customer) => {
              applyCustomerFieldsToForm(form, fields);
              if (customer.gstin) form.setValue("buyerGstin" as never, customer.gstin.toUpperCase() as never);
            }}
          />
          <CustomerEditFields form={form} billingType={ledgerSelection.mode ? "LEDGER" : billingType} />
        </EditFormSection>

        <EditFormSection title="Hotel Stay" description="Property, dates, room, guests, and policies">
          <HotelBookingFields
            form={form as unknown as ReturnType<typeof useForm<WizardForm>>}
            guestFields={guestFields}
            appendGuest={appendGuest as never}
          />
        </EditFormSection>

        <EditFormSection title="Invoice & Pricing" description="Hotel charges, service fee, and GST">
          <div className="mb-3 flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => form.setValue("invoiceTaxType", "NON_ITC")}
              className={`rounded-lg border px-4 py-2 text-sm font-medium transition-colors ${
                (form.watch("invoiceTaxType") || "NON_ITC") === "NON_ITC"
                  ? "border-primary bg-primary text-primary-foreground"
                  : "border-border bg-background hover:bg-muted"
              }`}
            >
              B2C (Retail)
            </button>
            <button
              type="button"
              onClick={() => form.setValue("invoiceTaxType", "ITC")}
              className={`rounded-lg border px-4 py-2 text-sm font-medium transition-colors ${
                form.watch("invoiceTaxType") === "ITC"
                  ? "border-primary bg-primary text-primary-foreground"
                  : "border-border bg-background hover:bg-muted"
              }`}
            >
              B2B (Business)
            </button>
          </div>
          <HotelInvoiceFields form={form as unknown as ReturnType<typeof useForm<WizardForm>>} />
        </EditFormSection>

        <EditFormSection title="Internal Notes" description="Staff-only - not printed on voucher or invoice">
          <Textarea
            {...form.register("internalNotes")}
            rows={4}
            placeholder="WhatsApp conversation notes, follow-up reminders..."
            className="resize-y min-h-[100px]"
          />
        </EditFormSection>

        <EditFormSection title="Payment" description="Record payment when received from customer">
          <MarkPaymentPaidFields
            paymentStatus={paymentStatus}
            markAsPaid={markAsPaid}
            onMarkAsPaidChange={setMarkAsPaid}
            paymentMethod={paymentMethod}
            onPaymentMethodChange={setPaymentMethod}
          />
        </EditFormSection>
      </div>

      <EditDialogFooter
        onCancel={onClose}
        onSave={handleSave}
        loading={loading}
        saveLabel={markAsPaid ? "Save & Mark Paid" : "Save & Regenerate"}
      />
    </div>
  );
}

export function EditBookingDialog({
  bookingId,
  productType,
  paymentStatus,
  billingType,
  customerId,
  customerContact,
  pnr,
  internalNotes,
  totalAmount,
  flight,
  hotel,
  visa,
  activity,
}: EditBookingDialogProps) {
  const [open, setOpen] = useState(false);
  const isFlightEdit = productType === "FLIGHT" && flight;
  const isHotelEdit = productType === "HOTEL" && hotel;
  const isFullEdit = Boolean(isFlightEdit || isHotelEdit);

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button variant="outline" size="sm">
          <Pencil className="mr-2 h-4 w-4" />
          Edit Booking
        </Button>
      </DialogTrigger>
      <DialogContent
        className={
          isFullEdit
            ? "flex max-h-[92vh] flex-col gap-0 overflow-hidden p-0 sm:max-w-4xl"
            : "flex max-h-[92vh] flex-col gap-0 overflow-hidden p-0 sm:max-w-2xl"
        }
      >
        <DialogHeader className="shrink-0 space-y-3 border-b bg-muted/20 px-6 py-5 pr-12">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div className="space-y-1">
              <DialogTitle className="flex items-center gap-2">
                <FileText className="h-5 w-5 text-primary" />
                Edit Booking
              </DialogTitle>
              <DialogDescription>
                Admin only. Saving regenerates invoice and voucher PDFs.
              </DialogDescription>
            </div>
            <PaymentStatusChip status={paymentStatus} />
          </div>
          <div className="flex flex-wrap gap-2 text-xs text-muted-foreground">
            <span className="inline-flex items-center gap-1 rounded-md border bg-background px-2 py-1">
              <Ticket className="h-3 w-3" />
              {productType}
            </span>
            {isFlightEdit && (
              <span className="inline-flex items-center gap-1 rounded-md border bg-background px-2 py-1">
                <Plane className="h-3 w-3" />
                Full itinerary edit
              </span>
            )}
            {isHotelEdit && (
              <span className="inline-flex items-center gap-1 rounded-md border bg-background px-2 py-1">
                <Building2 className="h-3 w-3" />
                Full stay edit
              </span>
            )}
            <span className="inline-flex items-center gap-1 rounded-md border bg-background px-2 py-1">
              <CreditCard className="h-3 w-3" />
              Payment: {paymentStatus.replace(/_/g, " ").toLowerCase()}
            </span>
          </div>
        </DialogHeader>

        <div className="flex min-h-0 flex-1 flex-col px-6 py-5">
          {open && isFlightEdit ? (
            <FlightEditForm
              bookingId={bookingId}
              flight={flight}
              billingType={billingType}
              customerId={customerId}
              customerContact={customerContact}
              paymentStatus={paymentStatus}
              pnr={pnr}
              internalNotes={internalNotes}
              totalAmount={totalAmount}
              onClose={() => setOpen(false)}
            />
          ) : open && isHotelEdit ? (
            <HotelEditForm
              bookingId={bookingId}
              hotel={hotel}
              billingType={billingType}
              customerId={customerId}
              customerContact={customerContact}
              paymentStatus={paymentStatus}
              pnr={pnr}
              internalNotes={internalNotes}
              totalAmount={totalAmount}
              onClose={() => setOpen(false)}
            />
          ) : open ? (
            <SimpleEditForm
              bookingId={bookingId}
              productType={productType}
              paymentStatus={paymentStatus}
              billingType={billingType}
              customerId={customerId}
              customerContact={customerContact}
              pnr={pnr}
              internalNotes={internalNotes}
              totalAmount={totalAmount}
              flight={flight}
              hotel={hotel}
              visa={visa}
              activity={activity}
              onClose={() => setOpen(false)}
            />
          ) : null}
        </div>
      </DialogContent>
    </Dialog>
  );
}
