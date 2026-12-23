"use client";

import { useEffect, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { useForm, useFieldArray, type Resolver } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { toast } from "sonner";
import { toastWhatsAppSetupIfNeeded } from "@/components/booking/whatsapp-setup-toast";
import { Loader2, Plus } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { HotelBookingFields } from "@/components/booking/hotel-booking-fields";
import { FlightBookingFields } from "@/components/booking/flight-booking-fields";
import { FlightInvoiceFields } from "@/components/booking/flight-invoice-fields";
import { HotelInvoiceFields } from "@/components/booking/hotel-invoice-fields";
import { VisaBookingFields } from "@/components/booking/visa-booking-fields";
import { VisaInvoiceFields } from "@/components/booking/visa-invoice-fields";
import { ActivityBookingFields } from "@/components/booking/activity-booking-fields";
import { ACTIVITY_DEFAULT_TERMS } from "@/lib/constants";
import { TicketUploadPanel } from "@/components/booking/ticket-upload-panel";
import { parseApiResponse } from "@/lib/parse-api-response";
import { formatCompanyBillingName, formatCustomerName } from "@/lib/utils";
import { getFirstFormErrorMessage } from "@/lib/form-errors";
import { buildAddonPlaceholderSegment, validateAddonBooking } from "@/lib/flight-addon";
import { getReturnLegStartIndex } from "@/lib/flight-layover";
import { syncPassengerSeatsFromSegments } from "@/lib/flight-seats";
import { CustomerBillingSection } from "@/components/booking/customer-billing-section";
import { FlightDateTimeInput } from "@/components/booking/flight-datetime-input";
import {
  flightPassengerSchema,
  flightSegmentSchema,
  refineInternationalPassengers,
  refineOfflineBilling,
} from "@/lib/validators/booking";
import { normalizePhone } from "@/lib/phone";
import type { ParsedTicketResult } from "@/lib/services/ticket-parse.service";
import { normalizeHotelRooms, totalsFromHotelRooms } from "@/lib/hotel-rooms";
import { buildCloneWizardPatch, type CloneBookingSource } from "@/lib/booking-clone";
import { CloneBookingPicker } from "@/components/booking/clone-booking-picker";

const baseCustomer = {
  title: "Mr",
  name: "",
  contactPerson: "",
  email: "",
  phone: "",
  pan: "",
  gstin: "",
  address: "",
  city: "",
  state: "",
  pincode: "",
};

const wizardSchema = z
  .object({
  productType: z.enum(["FLIGHT", "HOTEL", "BUS", "VISA", "ACTIVITY"]),
  billingType: z.enum(["CASH", "LEDGER"]),
  cashBillTo: z.enum(["INDIVIDUAL", "COMPANY"]).optional(),
  ledgerBillTo: z.enum(["INDIVIDUAL", "COMPANY"]).optional(),
  ledgerMode: z.enum(["EXISTING", "NEW"]).optional(),
  customerId: z.string().optional(),
  customer: z.object({
    title: z.string().optional(),
    name: z.string(),
    contactPerson: z.string().optional(),
    email: z.string().email("Invalid email").optional().or(z.literal("")),
    phone: z.string(),
    pan: z.string().optional(),
    gstin: z.string().optional(),
    address: z.string().optional(),
    city: z.string().optional(),
    state: z.string().optional(),
    pincode: z.string().optional(),
  }),
  totalAmount: z.coerce.number().min(0),
  internalNotes: z.string().optional(),
  invoiceTaxType: z.enum(["ITC", "NON_ITC"]).optional(),
  buyerGstin: z.string().optional(),
  baseFare: z.coerce.number().optional(),
  serviceCharge: z.coerce.number().optional(),
  serviceChargeGstMode: z.enum(["EXTRA", "INCLUSIVE"]).optional(),
  discountAmount: z.coerce.number().optional(),
  invoiceNarration: z.string().optional(),
  msmeNumber: z.string().optional(),
  tripType: z.enum(["ONE_WAY", "ROUND_TRIP", "MULTI_CITY", "ADDON_SERVICES"]).optional(),
  addonType: z.enum(["seat", "food", "custom"]).optional(),
  addonCustomLabel: z.string().optional(),
  addonCustomValue: z.string().optional(),
  addonFlightNumber: z.string().optional(),
  addonTravelDate: z.string().optional(),
  cabinClass: z.enum(["ECONOMY", "PREMIUM_ECONOMY", "BUSINESS"]).optional(),
  fareType: z.enum(["NORMAL", "CORP", "FLEXI", "UPFRONT"]).optional(),
  paymentGatewayCharge: z.coerce.number().min(0).optional(),
  flightInvoiceSubtotal: z.coerce.number().min(0).optional(),
  pnr: z.string().optional(),
  secondaryPnr: z.string().optional(),
  showEticket: z.boolean().optional(),
  showPassengerName: z.boolean().optional(),
  showTravelDate: z.boolean().optional(),
  showJourneyTiming: z.boolean().optional(),
  combineInvoicePassengers: z.boolean().optional(),
  checkInAssistance: z.boolean().optional(),
  stopCount: z.coerce.number().min(0).max(3).optional(),
  returnStopCount: z.coerce.number().min(0).max(3).optional(),
  // Flight
  airline: z.string().optional(),
  segments: z.array(flightSegmentSchema).optional(),
  passengers: z.array(flightPassengerSchema).optional(),
  // Hotel
  propertyName: z.string().optional(),
  propertyAddress: z.string().optional(),
  city: z.string().optional(),
  country: z.string().optional(),
  propertyPhone: z.string().optional(),
  propertyEmail: z.string().optional(),
  checkIn: z.string().optional(),
  checkOut: z.string().optional(),
  checkInTime: z.string().optional(),
  checkOutTime: z.string().optional(),
  roomType: z.string().optional(),
  roomsCount: z.coerce.number().optional(),
  mealPlan: z.string().optional(),
  roomAmenities: z.array(z.string()).optional(),
  adultsCount: z.coerce.number().min(1).optional(),
  childrenCount: z.coerce.number().min(0).optional(),
  inclusions: z.string().optional(),
  cancellationPolicy: z.string().optional(),
  includeCancellationPolicy: z.boolean().optional(),
  agentRemarks: z.string().optional(),
  extraServicesOpted: z.boolean().optional(),
  extraServicesNotes: z.string().optional(),
  extraServicesReservationsEmail: z.string().email().optional().or(z.literal("")),
  guests: z
    .array(
      z.object({
        name: z.string(),
        type: z.enum(["adult", "child"]),
        roomNumber: z.coerce.number().optional(),
      })
    )
    .optional(),
  rooms: z
    .array(
      z.object({
        roomNumber: z.coerce.number(),
        adultsCount: z.coerce.number().min(1),
        childrenCount: z.coerce.number().min(0),
        guests: z.array(
          z.object({
            name: z.string(),
            type: z.enum(["adult", "child"]),
            roomNumber: z.coerce.number().optional(),
          })
        ),
      })
    )
    .optional(),
  // Bus
  operator: z.string().optional(),
  route: z.string().optional(),
  boardingPoint: z.string().optional(),
  droppingPoint: z.string().optional(),
  departureAt: z.string().optional(),
  arrivalAt: z.string().optional(),
  busPassengers: z.array(z.object({ name: z.string(), seat: z.string(), gender: z.string().optional() })).optional(),
  seats: z.array(z.object({ seatNumber: z.string() })).optional(),
  // Visa
  destinationCountry: z.string().optional(),
  visaType: z.string().optional(),
  entryType: z.string().optional(),
  processingType: z.string().optional(),
  visaNationality: z.string().optional(),
  applicationRef: z.string().optional(),
  visaNumber: z.string().optional(),
  travelFrom: z.string().optional(),
  travelTo: z.string().optional(),
  appointmentDate: z.string().optional(),
  stayDuration: z.string().optional(),
  visaRemarks: z.string().optional(),
  trackingEnabled: z.boolean().optional(),
  caseStatus: z.string().optional(),
  trackingNumber: z.string().optional(),
  trackingUrl: z.string().optional(),
  trackingNote: z.string().optional(),
  visaApplicants: z
    .array(
      z.object({
        title: z.string().optional(),
        firstName: z.string(),
        lastName: z.string().optional(),
        passportNumber: z.string().optional(),
        dateOfBirth: z.string().optional(),
        nationality: z.string().optional(),
      })
    )
    .optional(),
  // Activities
  activityName: z.string().optional(),
  bookingReference: z.string().optional(),
  guestTitle: z.string().optional(),
  guestName: z.string().optional(),
  travelDate: z.string().optional(),
  transferType: z.string().optional(),
  validTill: z.string().optional(),
  duration: z.string().optional(),
  timings: z.string().optional(),
  venueAddress: z.string().optional(),
  mapsUrl: z.string().optional(),
  terms: z.string().optional(),
  activityTickets: z
    .array(
      z.object({
        guestName: z.string().optional(),
        type: z.enum(["Adult", "Child", "Infant"]),
        scanCode: z.string().optional(),
      })
    )
    .optional(),
  })
  .superRefine(refineOfflineBilling)
  .superRefine((data, ctx) => {
    if (data.productType === "VISA") {
      if (!data.destinationCountry?.trim()) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          message: "Destination country is required",
          path: ["destinationCountry"],
        });
      }
      const applicants = (data.visaApplicants || []).filter((a) => a.firstName?.trim());
      if (!applicants.length) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          message: "At least one applicant first name is required",
          path: ["visaApplicants"],
        });
      }
      if (data.trackingEnabled && data.trackingUrl?.trim() && !/^https?:\/\//i.test(data.trackingUrl.trim())) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          message: "Tracking link must start with http:// or https://",
          path: ["trackingUrl"],
        });
      }
    }
    if (data.productType === "ACTIVITY") {
      if (!data.activityName?.trim()) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          message: "Activity name is required",
          path: ["activityName"],
        });
      }
      if (!data.guestName?.trim()) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          message: "Guest name is required",
          path: ["guestName"],
        });
      }
      if (!data.travelDate?.trim()) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          message: "Travel date is required",
          path: ["travelDate"],
        });
      }
      if (!(data.activityTickets || []).length) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          message: "At least one ticket is required",
          path: ["activityTickets"],
        });
      }
    }
    if (data.productType !== "FLIGHT") return;

    const segResult = z.array(flightSegmentSchema).min(1, "At least one flight segment is required").safeParse(data.segments);
    if (!segResult.success) {
      for (const issue of segResult.error.issues) {
        ctx.addIssue({ ...issue, path: ["segments", ...issue.path] });
      }
    }

    const paxResult = z.array(flightPassengerSchema).min(1, "At least one passenger is required").safeParse(data.passengers);
    if (!paxResult.success) {
      for (const issue of paxResult.error.issues) {
        ctx.addIssue({ ...issue, path: ["passengers", ...issue.path] });
      }
    }

    refineInternationalPassengers(data, ctx);
  });

type WizardForm = z.infer<typeof wizardSchema>;

export type { WizardForm };

const baseZodResolver = zodResolver(wizardSchema);
const wizardResolver: Resolver<WizardForm> = (values, context, options) => {
  const cleaned = { ...values };
  if (cleaned.productType !== "FLIGHT") {
    cleaned.segments = undefined;
    cleaned.passengers = undefined;
  }
  return baseZodResolver(cleaned, context, options);
};

export function OfflineBookingWizard() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const cloneFrom = searchParams.get("cloneFrom");
  const [loading, setLoading] = useState(false);
  const [productType, setProductType] = useState<"FLIGHT" | "HOTEL" | "BUS" | "VISA" | "ACTIVITY">("FLIGHT");
  const [clonedFromRef, setClonedFromRef] = useState<string | null>(null);
  const [cloneLoading, setCloneLoading] = useState(false);

  const form = useForm<WizardForm>({
    resolver: wizardResolver,
    defaultValues: {
      productType: "FLIGHT",
      billingType: "LEDGER",
      cashBillTo: "INDIVIDUAL",
      ledgerBillTo: "INDIVIDUAL",
      ledgerMode: "EXISTING",
      customerId: undefined,
      customer: baseCustomer,
      totalAmount: 0,
      invoiceTaxType: "NON_ITC",
      buyerGstin: "",
      baseFare: 0,
      serviceCharge: 0,
      serviceChargeGstMode: "EXTRA",
      discountAmount: 0,
      invoiceNarration: "",
      msmeNumber: "",
      tripType: "ONE_WAY",
      addonType: "seat",
      addonCustomLabel: "",
      addonCustomValue: "",
      addonFlightNumber: "",
      addonTravelDate: "",
      cabinClass: "ECONOMY",
      fareType: "NORMAL",
      paymentGatewayCharge: 0,
      flightInvoiceSubtotal: 0,
      stopCount: 0,
      returnStopCount: 0,
      pnr: "",
      showEticket: false,
      showPassengerName: false,
      showTravelDate: false,
      showJourneyTiming: false,
      combineInvoicePassengers: false,
      checkInAssistance: false,
      airline: "IndiGo",
      segments: [{
        flightNumber: "", airline: "IndiGo", fromAirport: "", fromCity: "",
        toAirport: "", toCity: "", departureAt: "", arrivalAt: "",
      }],
      passengers: [{
        title: "Mr",
        firstName: "",
        lastName: "",
        gender: "Male",
        paxType: "adult",
        handBaggage: "7 KG",
        cabinBaggagePreset: "7 KG",
        dateOfBirth: "",
        passportNumber: "",
        passportIssuingCountry: "",
        passportIssueDate: "",
        passportExpiryDate: "",
      }],
      propertyName: "", propertyAddress: "", city: "", country: "", propertyPhone: "", propertyEmail: "",
      checkIn: "", checkOut: "", checkInTime: "02:00 PM", checkOutTime: "12:00 PM",
      roomType: "", roomsCount: 1, mealPlan: "ROOM_ONLY", roomAmenities: [],
      adultsCount: 2, childrenCount: 0,
      inclusions: "", cancellationPolicy: "", includeCancellationPolicy: false,
      agentRemarks: "",
      extraServicesOpted: false,
      extraServicesNotes: "",
      extraServicesReservationsEmail: "",
      guests: [{ name: "", type: "adult", roomNumber: 1 }, { name: "", type: "adult", roomNumber: 1 }],
      rooms: [
        {
          roomNumber: 1,
          adultsCount: 2,
          childrenCount: 0,
          guests: [
            { name: "", type: "adult", roomNumber: 1 },
            { name: "", type: "adult", roomNumber: 1 },
          ],
        },
      ],
      operator: "", route: "", boardingPoint: "", droppingPoint: "",
      departureAt: "", arrivalAt: "",
      busPassengers: [{ name: "", seat: "" }],
      seats: [{ seatNumber: "" }],
      destinationCountry: "",
      visaType: "TOURIST",
      entryType: "SINGLE",
      processingType: "NORMAL",
      visaNationality: "Indian",
      applicationRef: "",
      visaNumber: "",
      travelFrom: "",
      travelTo: "",
      appointmentDate: "",
      stayDuration: "",
      visaRemarks: "",
      trackingEnabled: false,
      caseStatus: "DOCUMENTS_PENDING",
      trackingNumber: "",
      trackingUrl: "",
      trackingNote: "",
      visaApplicants: [
        {
          title: "Mr",
          firstName: "",
          lastName: "",
          passportNumber: "",
          dateOfBirth: "",
          nationality: "Indian",
        },
      ],
      activityName: "",
      bookingReference: "",
      guestTitle: "Mr",
      guestName: "",
      travelDate: "",
      transferType: "Without Transfers",
      validTill: "",
      duration: "",
      timings: "",
      venueAddress: "",
      mapsUrl: "",
      terms: ACTIVITY_DEFAULT_TERMS,
      activityTickets: [{ guestName: "", type: "Adult", scanCode: "" }],
    },
  });

  const { fields: segmentFields, append: appendSegment, remove: removeSegment } = useFieldArray({ control: form.control, name: "segments" });
  const { fields: passengerFields, append: appendPassenger, remove: removePassenger } = useFieldArray({ control: form.control, name: "passengers" });
  const { fields: guestFields, append: appendGuest } = useFieldArray({ control: form.control, name: "guests" });
  const { fields: busPaxFields, append: appendBusPax } = useFieldArray({ control: form.control, name: "busPassengers" });
  const {
    fields: visaApplicantFields,
    append: appendVisaApplicant,
    remove: removeVisaApplicant,
  } = useFieldArray({ control: form.control, name: "visaApplicants" });
  const {
    fields: activityTicketFields,
    append: appendActivityTicket,
    remove: removeActivityTicket,
  } = useFieldArray({ control: form.control, name: "activityTickets" });

  useEffect(() => {
    if (!cloneFrom) {
      if (clonedFromRef) {
        form.reset();
        setProductType("FLIGHT");
        setClonedFromRef(null);
      }
      return;
    }

    let cancelled = false;
    setCloneLoading(true);
    fetch(`/api/crm/bookings/${cloneFrom}`)
      .then(async (res) => {
        const { ok, data, error } = await parseApiResponse(res);
        if (!ok) throw new Error(error || "Could not load that booking");
        if (cancelled) return;
        const patch = buildCloneWizardPatch(data as unknown as CloneBookingSource);
        form.reset({
          ...(form.formState.defaultValues as WizardForm),
          ...patch.values,
        } as WizardForm);
        setProductType(patch.productType);
        setClonedFromRef(patch.publicRef);
      })
      .catch((error: unknown) => {
        if (!cancelled) {
          toast.error(error instanceof Error ? error.message : "Could not clone that booking");
        }
      })
      .finally(() => {
        if (!cancelled) setCloneLoading(false);
      });

    return () => {
      cancelled = true;
    };
    // Reload only when the selected source booking changes.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [cloneFrom]);

  function applyTicketExtraction(result: ParsedTicketResult) {
    const nextProduct = result.productType as typeof productType;
    setProductType(nextProduct);
    form.setValue("productType", nextProduct);

    const fields = result.fields || {};
    const customerPatch = fields.customer as
      | { title?: string; name?: string; phone?: string; email?: string }
      | undefined;

    if (customerPatch) {
      const current = form.getValues("customer");
      form.setValue("customer", {
        ...current,
        title: customerPatch.title || current.title || "Mr",
        name: customerPatch.name?.trim() || current.name,
        phone: customerPatch.phone?.trim() || current.phone,
        email: customerPatch.email?.trim() || current.email,
      });
    }

    if (typeof fields.totalAmount === "number") {
      form.setValue("totalAmount", fields.totalAmount);
    }
    if (typeof fields.baseFare === "number") {
      form.setValue("baseFare", fields.baseFare);
    }

    if (nextProduct === "FLIGHT") {
      if (typeof fields.airline === "string" && fields.airline) {
        form.setValue("airline", fields.airline);
      }
      if (typeof fields.tripType === "string") {
        form.setValue("tripType", fields.tripType as WizardForm["tripType"]);
      }
      if (typeof fields.cabinClass === "string") {
        form.setValue("cabinClass", fields.cabinClass as WizardForm["cabinClass"]);
      }
      if (typeof fields.stopCount === "number") {
        form.setValue("stopCount", fields.stopCount);
      }
      if (Array.isArray(fields.segments) && fields.segments.length > 0) {
        form.setValue(
          "segments",
          fields.segments.map((s: Record<string, unknown>) => ({
            flightNumber: String(s.flightNumber || ""),
            airline: String(s.airline || fields.airline || "IndiGo"),
            fromAirport: String(s.fromAirport || ""),
            fromCity: String(s.fromCity || ""),
            toAirport: String(s.toAirport || ""),
            toCity: String(s.toCity || ""),
            departureAt: String(s.departureAt || ""),
            arrivalAt: String(s.arrivalAt || ""),
            pnr: s.pnr ? String(s.pnr) : undefined,
            terminal: s.terminal ? String(s.terminal) : undefined,
            departureTerminal: s.departureTerminal ? String(s.departureTerminal) : undefined,
          }))
        );
      }
      if (Array.isArray(fields.passengers) && fields.passengers.length > 0) {
        form.setValue(
          "passengers",
          fields.passengers.map((p: Record<string, unknown>) => ({
            title: String(p.title || "Mr"),
            firstName: String(p.firstName || ""),
            lastName: String(p.lastName || ""),
            gender: String(p.gender || "Male"),
            paxType: (p.paxType as "adult" | "child" | "infant") || "adult",
            ticketNumber: p.ticketNumber ? String(p.ticketNumber) : undefined,
            seat: p.seat ? String(p.seat) : undefined,
            handBaggage: String(p.handBaggage || "7 KG"),
            cabinBaggagePreset: String(p.cabinBaggagePreset || "7 KG"),
            dateOfBirth: "",
            passportNumber: "",
            passportIssuingCountry: "",
            passportIssueDate: "",
            passportExpiryDate: "",
          }))
        );
      }
    }

    if (nextProduct === "HOTEL") {
      for (const key of [
        "propertyName",
        "propertyAddress",
        "city",
        "roomType",
        "checkIn",
        "checkOut",
        "inclusions",
      ] as const) {
        if (typeof fields[key] === "string") form.setValue(key, fields[key] as string);
      }
      if (typeof fields.roomsCount === "number") form.setValue("roomsCount", fields.roomsCount);
      if (typeof fields.adultsCount === "number") form.setValue("adultsCount", fields.adultsCount);
      if (typeof fields.childrenCount === "number") form.setValue("childrenCount", fields.childrenCount);
      if (Array.isArray(fields.guests) && fields.guests.length > 0) {
        form.setValue(
          "guests",
          fields.guests.map((g: { name?: string; type?: "adult" | "child" }) => ({
            name: g.name || "",
            type: g.type || "adult",
          }))
        );
      }
    }

    if (nextProduct === "BUS") {
      for (const key of ["operator", "route", "boardingPoint", "droppingPoint", "departureAt", "arrivalAt"] as const) {
        if (typeof fields[key] === "string") form.setValue(key, fields[key] as string);
      }
      if (Array.isArray(fields.busPassengers) && fields.busPassengers.length > 0) {
        form.setValue(
          "busPassengers",
          fields.busPassengers.map((p: { name?: string; seat?: string; gender?: string }) => ({
            name: p.name || "",
            seat: p.seat || "",
            gender: p.gender,
          }))
        );
      }
      if (Array.isArray(fields.seats) && fields.seats.length > 0) {
        form.setValue(
          "seats",
          fields.seats.map((s: { seatNumber?: string }) => ({ seatNumber: s.seatNumber || "" }))
        );
      }
    }

    if (result.warnings.length) {
      const note = form.getValues("internalNotes") || "";
      const importNote = `Imported from ticket PDF (${result.confidence}). Review: ${result.warnings.join("; ")}`;
      if (!note.includes("Imported from ticket")) {
        form.setValue("internalNotes", note ? `${note}\n${importNote}` : importNote);
      }
    }
  }

  async function onSubmit(data: WizardForm) {
    setLoading(true);
    try {
      if (productType === "FLIGHT") {
        const isAddon = data.tripType === "ADDON_SERVICES";
        if (isAddon) {
          validateAddonBooking(
            data.addonType,
            data.passengers || [],
            data.addonCustomLabel,
            data.addonCustomValue,
            data.segments || []
          );
          if ((data.baseFare ?? 0) + (data.serviceCharge ?? 0) <= 0) {
            throw new Error("Enter seat/meal charges and service charge for the add-on invoice");
          }
        } else if ((data.baseFare ?? 0) + (data.serviceCharge ?? 0) <= 0) {
          throw new Error("Enter base fare and service charge for the flight invoice");
        }
      }
      if (
        (productType === "VISA" || productType === "ACTIVITY") &&
        (data.baseFare ?? 0) + (data.serviceCharge ?? 0) <= 0 &&
        data.totalAmount <= 0
      ) {
        throw new Error(
          productType === "ACTIVITY"
            ? "Enter activity charges and service charge for the invoice"
            : "Enter visa charges and service charge for the invoice"
        );
      }
      if (productType !== "FLIGHT" && productType !== "VISA" && productType !== "ACTIVITY" && data.totalAmount <= 0) {
        throw new Error("Total amount must be greater than 0");
      }
      if ((productType === "VISA" || productType === "ACTIVITY") && data.totalAmount <= 0) {
        throw new Error(
          productType === "ACTIVITY"
            ? "Enter activity charges and service charge for the invoice"
            : "Enter visa charges and service charge for the invoice"
        );
      }
      const { title: _title, contactPerson, ...customerRest } = data.customer;
      const isCashCompany = data.billingType === "CASH" && data.cashBillTo === "COMPANY";
      const isLedgerCompany =
        data.billingType === "LEDGER" && data.ledgerMode === "NEW" && data.ledgerBillTo === "COMPANY";
      const formattedCustomer = {
        ...customerRest,
        name:
          isCashCompany || isLedgerCompany
            ? formatCompanyBillingName(data.customer.name)
            : formatCustomerName(data.customer.title, data.customer.name),
        phone: normalizePhone(customerRest.phone),
        email: data.customer.email?.trim() || undefined,
        pan: data.customer.pan?.trim().toUpperCase() || undefined,
        gstin: data.customer.gstin?.trim() || undefined,
        address: data.customer.address?.trim() || undefined,
        city: data.customer.city?.trim() || undefined,
        state: data.customer.state?.trim() || undefined,
        pincode: data.customer.pincode?.trim() || undefined,
        contactPerson:
          isCashCompany || isLedgerCompany ? contactPerson?.trim() || undefined : undefined,
      };
      const customerPayload =
        data.billingType === "LEDGER" && data.ledgerMode === "EXISTING"
          ? data.customerId
            ? formattedCustomer
            : undefined
          : formattedCustomer;

      const billingPayload = {
        billingType: data.billingType,
        cashBillTo: data.billingType === "CASH" ? data.cashBillTo || "INDIVIDUAL" : undefined,
        ledgerBillTo:
          data.billingType === "LEDGER" && data.ledgerMode === "NEW"
            ? data.ledgerBillTo || "INDIVIDUAL"
            : undefined,
        ledgerMode: data.billingType === "LEDGER" ? data.ledgerMode : undefined,
        customerId:
          data.billingType === "LEDGER" && data.ledgerMode === "EXISTING"
            ? data.customerId
            : undefined,
        customer: customerPayload,
      };

      let payload: Record<string, unknown>;

      if (productType === "FLIGHT") {
        const airline = data.airline?.trim() || "IndiGo";
        const isAddon = data.tripType === "ADDON_SERVICES";
        const formSeats = data.segments?.[0]?.seats;
        const segments = isAddon
          ? [
              {
                ...buildAddonPlaceholderSegment(airline, data.addonFlightNumber, data.addonTravelDate),
                seats: formSeats,
              },
            ]
          : (data.segments || []).map((s) => ({
              ...s,
              airline,
              flightNumber: s.flightNumber?.trim() || "",
              fromAirport: s.fromAirport?.trim() || "",
              fromCity: s.fromCity?.trim() || "",
              toAirport: s.toAirport?.trim() || "",
              toCity: s.toCity?.trim() || "",
            }));

        const passengers = syncPassengerSeatsFromSegments(
          (data.passengers || []).map(({ baggagePreset, cabinBaggagePreset, ...p }) => {
            void baggagePreset;
            void cabinBaggagePreset;
            return p;
          }),
          segments
        );

        payload = {
          productType: "FLIGHT",
          channel: "OFFLINE",
          ...billingPayload,
          totalAmount: data.totalAmount,
          internalNotes: data.internalNotes,
          invoiceTaxType: data.invoiceTaxType || "NON_ITC",
          buyerGstin: (data.buyerGstin || data.customer.gstin || "").trim() || undefined,
          baseFare: data.baseFare ?? 0,
          serviceCharge: data.serviceCharge ?? 0,
          serviceChargeGstMode: data.serviceChargeGstMode === "INCLUSIVE" ? "INCLUSIVE" : "EXTRA",
          discountAmount: data.discountAmount ?? 0,
          invoiceNarration: data.invoiceNarration?.trim() || undefined,
          msmeNumber: data.msmeNumber?.trim() || undefined,
          tripType: data.tripType || "ONE_WAY",
          addonType: data.addonType,
          addonCustomLabel: data.addonCustomLabel?.trim() || undefined,
          addonCustomValue: data.addonCustomValue?.trim() || undefined,
          addonFlightNumber: data.addonFlightNumber?.trim() || undefined,
          addonTravelDate: data.addonTravelDate?.trim() || undefined,
          cabinClass: data.cabinClass || "ECONOMY",
          fareType: data.fareType || "NORMAL",
          paymentGatewayCharge: data.paymentGatewayCharge ?? 0,
          pnr:
            data.pnr?.trim().toUpperCase() ||
            (data.tripType === "ROUND_TRIP"
              ? data.segments?.[0]?.pnr?.trim().toUpperCase()
              : data.segments?.[0]?.pnr?.trim().toUpperCase()) ||
            undefined,
          secondaryPnr:
            data.tripType === "ROUND_TRIP"
              ? data.segments?.[getReturnLegStartIndex(data.segments)]?.pnr?.trim().toUpperCase() ||
                data.secondaryPnr?.trim().toUpperCase() ||
                undefined
              : data.segments?.[1]?.pnr?.trim().toUpperCase() ||
                data.secondaryPnr?.trim().toUpperCase() ||
                undefined,
          showEticket: isAddon ? false : data.showEticket || false,
          showPassengerName: Boolean(data.showPassengerName),
          showTravelDate: Boolean(data.showTravelDate),
          showJourneyTiming: Boolean(data.showJourneyTiming),
          combineInvoicePassengers: Boolean(data.combineInvoicePassengers),
          checkInAssistance: isAddon ? false : data.checkInAssistance || false,
          airline,
          segments,
          passengers,
          cancellationPolicy: data.cancellationPolicy?.trim() || undefined,
          includeCancellationPolicy: data.includeCancellationPolicy || false,
        };
      } else if (productType === "HOTEL") {
        const rooms = normalizeHotelRooms({
          rooms: data.rooms,
          roomsCount: data.roomsCount,
          adultsCount: data.adultsCount,
          childrenCount: data.childrenCount,
          guests: data.guests,
        });
        const roomTotals = totalsFromHotelRooms(rooms);
        if (data.totalAmount <= 0) {
          throw new Error("Enter hotel charges and service charge for the invoice");
        }
        if (data.extraServicesOpted && !data.extraServicesReservationsEmail?.trim()) {
          throw new Error("Reservations email is required when Extra Services is Yes");
        }
        payload = {
          productType: "HOTEL",
          channel: "OFFLINE",
          ...billingPayload,
          totalAmount: data.totalAmount,
          internalNotes: data.internalNotes,
          invoiceTaxType: data.invoiceTaxType || "NON_ITC",
          buyerGstin: (data.buyerGstin || data.customer.gstin || "").trim() || undefined,
          baseFare: data.baseFare ?? 0,
          serviceCharge: data.serviceCharge ?? 0,
          serviceChargeGstMode: data.serviceChargeGstMode === "INCLUSIVE" ? "INCLUSIVE" : "EXTRA",
          discountAmount: data.discountAmount || undefined,
          invoiceNarration: data.invoiceNarration?.trim() || undefined,
          msmeNumber: data.msmeNumber?.trim() || undefined,
          propertyName: data.propertyName,
          propertyAddress: data.propertyAddress,
          city: data.city,
          country: data.country?.trim() || undefined,
          propertyPhone: data.propertyPhone,
          propertyEmail: data.propertyEmail?.trim() || undefined,
          checkIn: data.checkIn,
          checkOut: data.checkOut,
          checkInTime: data.checkInTime,
          checkOutTime: data.checkOutTime,
          roomType: data.roomType,
          roomsCount: roomTotals.roomsCount,
          mealPlan: data.mealPlan,
          roomAmenities: data.roomAmenities,
          adultsCount: roomTotals.adultsCount,
          childrenCount: roomTotals.childrenCount,
          guests: roomTotals.guests,
          rooms,
          inclusions: data.inclusions,
          cancellationPolicy: data.cancellationPolicy,
          includeCancellationPolicy: data.includeCancellationPolicy,
          agentRemarks: data.agentRemarks?.trim() || undefined,
          extraServicesOpted: data.extraServicesOpted || false,
          extraServicesNotes: data.extraServicesOpted
            ? data.extraServicesNotes?.trim() || undefined
            : undefined,
          extraServicesReservationsEmail: data.extraServicesOpted
            ? data.extraServicesReservationsEmail?.trim() || undefined
            : undefined,
        };
      } else if (productType === "VISA") {
        const applicants = (data.visaApplicants || [])
          .filter((a) => a.firstName?.trim())
          .map((a) => ({
            title: a.title?.trim() || undefined,
            firstName: a.firstName.trim(),
            lastName: a.lastName?.trim() || undefined,
            passportNumber: a.passportNumber?.trim() || undefined,
            dateOfBirth: a.dateOfBirth?.trim() || undefined,
            nationality: a.nationality?.trim() || data.visaNationality?.trim() || "Indian",
          }));
        if (!data.destinationCountry?.trim()) {
          throw new Error("Destination country is required");
        }
        if (!applicants.length) {
          throw new Error("At least one applicant is required");
        }
        payload = {
          productType: "VISA",
          channel: "OFFLINE",
          ...billingPayload,
          totalAmount: data.totalAmount,
          internalNotes: data.internalNotes,
          invoiceTaxType: data.invoiceTaxType || "NON_ITC",
          buyerGstin: (data.buyerGstin || data.customer.gstin || "").trim() || undefined,
          baseFare: data.baseFare ?? 0,
          serviceCharge: data.serviceCharge ?? 0,
          serviceChargeGstMode: data.serviceChargeGstMode === "INCLUSIVE" ? "INCLUSIVE" : "EXTRA",
          discountAmount: data.discountAmount || undefined,
          invoiceNarration: data.invoiceNarration?.trim() || undefined,
          msmeNumber: data.msmeNumber?.trim() || undefined,
          destinationCountry: data.destinationCountry.trim(),
          visaType: data.visaType || "TOURIST",
          entryType: data.entryType || "SINGLE",
          processingType: data.processingType || "NORMAL",
          nationality: data.visaNationality?.trim() || "Indian",
          applicationRef: data.applicationRef?.trim() || undefined,
          visaNumber: data.visaNumber?.trim() || undefined,
          travelFrom: data.travelFrom?.trim() || undefined,
          travelTo: data.travelTo?.trim() || undefined,
          appointmentDate: data.appointmentDate?.trim() || undefined,
          stayDuration: data.stayDuration?.trim() || undefined,
          remarks: data.visaRemarks?.trim() || undefined,
          trackingEnabled: Boolean(data.trackingEnabled),
          caseStatus: data.trackingEnabled ? data.caseStatus || "DOCUMENTS_PENDING" : undefined,
          trackingNumber: data.trackingEnabled ? data.trackingNumber?.trim() || undefined : undefined,
          trackingUrl: data.trackingEnabled ? data.trackingUrl?.trim() || undefined : undefined,
          trackingNote: data.trackingEnabled ? data.trackingNote?.trim() || undefined : undefined,
          applicants,
        };
      } else if (productType === "ACTIVITY") {
        const tickets = (data.activityTickets || []).map((ticket) => ({
          guestName: ticket.guestName?.trim() || undefined,
          type: ticket.type || "Adult",
          scanCode: ticket.scanCode?.trim() || undefined,
        }));
        if (!data.activityName?.trim()) throw new Error("Activity name is required");
        if (!data.guestName?.trim()) throw new Error("Guest name is required");
        if (!data.travelDate?.trim()) throw new Error("Travel date is required");
        if (!tickets.length) throw new Error("At least one ticket is required");
        payload = {
          productType: "ACTIVITY",
          channel: "OFFLINE",
          ...billingPayload,
          totalAmount: data.totalAmount,
          internalNotes: data.internalNotes,
          invoiceTaxType: data.invoiceTaxType || "NON_ITC",
          buyerGstin: (data.buyerGstin || data.customer.gstin || "").trim() || undefined,
          baseFare: data.baseFare ?? 0,
          serviceCharge: data.serviceCharge ?? 0,
          serviceChargeGstMode: data.serviceChargeGstMode === "INCLUSIVE" ? "INCLUSIVE" : "EXTRA",
          discountAmount: data.discountAmount || undefined,
          invoiceNarration: data.invoiceNarration?.trim() || undefined,
          msmeNumber: data.msmeNumber?.trim() || undefined,
          activityName: data.activityName.trim(),
          bookingReference: data.bookingReference?.trim() || undefined,
          guestTitle: data.guestTitle?.trim() || "Mr",
          guestName: data.guestName.trim(),
          travelDate: data.travelDate.trim(),
          transferType: data.transferType?.trim() || "Without Transfers",
          validTill: data.validTill?.trim() || undefined,
          duration: data.duration?.trim() || undefined,
          timings: data.timings?.trim() || undefined,
          venueAddress: data.venueAddress?.trim() || undefined,
          mapsUrl: data.mapsUrl?.trim() || undefined,
          terms: data.terms?.trim() || ACTIVITY_DEFAULT_TERMS,
          tickets,
        };
      } else {
        payload = {
          productType: "BUS",
          channel: "OFFLINE",
          ...billingPayload,
          totalAmount: data.totalAmount,
          internalNotes: data.internalNotes,
          operator: data.operator,
          route: data.route,
          boardingPoint: data.boardingPoint,
          droppingPoint: data.droppingPoint,
          departureAt: data.departureAt,
          arrivalAt: data.arrivalAt,
          seats: data.seats,
          passengers: data.busPassengers,
        };
      }

      const res = await fetch("/api/crm/bookings", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });

      const { ok, data: result, error } = await parseApiResponse(res);
      if (!ok) throw new Error(error);

      toast.success("Booking created successfully");
      toastWhatsAppSetupIfNeeded(null, Boolean(result.whatsappSetupRequired));
      const flightTracking = result.flightTracking as
        | { configured?: boolean; started?: boolean; message?: string }
        | null
        | undefined;
      if (flightTracking) {
        if (!flightTracking.configured) {
          toast.warning(
            flightTracking.message ||
              "Flight tracker API key is not configured, so flight tracking for this booking is disabled."
          );
        } else if (flightTracking.started) {
          toast.success(
            flightTracking.message || "Flight tracker is now configured for this booking."
          );
        } else {
          toast.warning(
            flightTracking.message || "Flight tracking could not be started for this booking."
          );
        }
      }
      router.push(`/bookings/${result.id as string}`);
    } catch (error) {
      if (error instanceof Error && error.message.includes("pattern")) {
        toast.error("Please check all fields - invalid email or date format.");
      } else {
        toast.error(error instanceof Error ? error.message : "Failed to create booking");
      }
    } finally {
      setLoading(false);
    }
  }

  return (
    <form
      onSubmit={form.handleSubmit(onSubmit, (errors) => {
        toast.error(getFirstFormErrorMessage(errors));
      })}
      noValidate
      className="space-y-6"
    >
      <CloneBookingPicker activeRef={clonedFromRef} />
      {cloneLoading && (
        <p className="text-sm text-muted-foreground">Filling the form from the selected booking...</p>
      )}
      {clonedFromRef && !cloneLoading && (
        <p className="rounded-lg border border-sky-200 bg-sky-50 px-3 py-2 text-sm text-sky-950 dark:border-sky-900 dark:bg-sky-950/30 dark:text-sky-100">
          Filled from {clonedFromRef}. Review the details, then create a new booking. Confirmation and ticket numbers are left blank.
        </p>
      )}

      {productType !== "VISA" && productType !== "ACTIVITY" && (
        <TicketUploadPanel productType={productType} onExtracted={applyTicketExtraction} />
      )}

      <Tabs value={productType} onValueChange={(v) => { setProductType(v as typeof productType); form.setValue("productType", v as typeof productType); }}>
        <TabsList className="h-auto flex-wrap">
          <TabsTrigger value="FLIGHT">Flight</TabsTrigger>
          <TabsTrigger value="HOTEL">Hotel</TabsTrigger>
          <TabsTrigger value="BUS">Bus</TabsTrigger>
          <TabsTrigger value="VISA">Visa</TabsTrigger>
          <TabsTrigger value="ACTIVITY">Activities</TabsTrigger>
        </TabsList>

        <CustomerBillingSection form={form} />

        <TabsContent value="FLIGHT">
          <Card>
            <CardHeader><CardTitle className="text-base">Flight Details</CardTitle></CardHeader>
            <CardContent>
              <FlightBookingFields
                form={form}
                segmentFields={segmentFields}
                appendSegment={appendSegment}
                removeSegment={removeSegment}
                passengerFields={passengerFields}
                appendPassenger={appendPassenger}
                removePassenger={removePassenger}
              />
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="HOTEL">
          <Card>
            <CardHeader><CardTitle className="text-base">Hotel Details</CardTitle></CardHeader>
            <CardContent>
              <HotelBookingFields form={form} guestFields={guestFields} appendGuest={appendGuest} />
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="BUS">
          <Card>
            <CardHeader><CardTitle className="text-base">Bus Details</CardTitle></CardHeader>
            <CardContent className="grid gap-4 sm:grid-cols-2">
              <Input {...form.register("operator")} placeholder="Operator" />
              <Input {...form.register("route")} placeholder="Route" />
              <Input {...form.register("boardingPoint")} placeholder="Boarding Point" />
              <Input {...form.register("droppingPoint")} placeholder="Dropping Point" />
              <div className="space-y-2">
                <Label className="text-xs">Departure</Label>
                <FlightDateTimeInput
                  value={form.watch("departureAt") || ""}
                  onChange={(v) => form.setValue("departureAt", v, { shouldDirty: true })}
                />
              </div>
              <div className="space-y-2">
                <Label className="text-xs">Arrival</Label>
                <FlightDateTimeInput
                  value={form.watch("arrivalAt") || ""}
                  onChange={(v) => form.setValue("arrivalAt", v, { shouldDirty: true })}
                />
              </div>
              {busPaxFields.map((field, i) => (
                <div key={field.id} className="flex gap-2 sm:col-span-2">
                  <Input {...form.register(`busPassengers.${i}.name`)} placeholder="Passenger Name" />
                  <Input {...form.register(`busPassengers.${i}.seat`)} placeholder="Seat" />
                </div>
              ))}
              <Button type="button" variant="outline" size="sm" onClick={() => appendBusPax({ name: "", seat: "" })}>
                <Plus className="mr-2 h-4 w-4" /> Add Passenger
              </Button>
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="VISA">
          <Card>
            <CardHeader><CardTitle className="text-base">Visa Details</CardTitle></CardHeader>
            <CardContent>
              <VisaBookingFields
                form={form}
                applicantFields={visaApplicantFields}
                appendApplicant={appendVisaApplicant}
                removeApplicant={removeVisaApplicant}
              />
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="ACTIVITY">
          <Card>
            <CardHeader><CardTitle className="text-base">Activities Details</CardTitle></CardHeader>
            <CardContent>
              <ActivityBookingFields
                form={form}
                ticketFields={activityTicketFields}
                appendTicket={appendActivityTicket}
                removeTicket={removeActivityTicket}
              />
            </CardContent>
          </Card>
        </TabsContent>
      </Tabs>

      <Card>
        <CardHeader><CardTitle className="text-base">Amount & Notes</CardTitle></CardHeader>
        <CardContent className="grid gap-4 sm:grid-cols-2">
          {productType === "FLIGHT" ? (
            <FlightInvoiceFields form={form} />
          ) : productType === "HOTEL" ? (
            <HotelInvoiceFields form={form} />
          ) : productType === "VISA" ? (
            <VisaInvoiceFields form={form} />
          ) : productType === "ACTIVITY" ? (
            <VisaInvoiceFields
              form={form}
              chargeLabel="Activity Charges"
              chargeHint="Attraction / activity ticket charges."
              narrationPlaceholder="e.g. View the Palm — 4 adult, 1 child"
            />
          ) : (
            <div className="space-y-2">
              <Label>Total Amount (INR) *</Label>
              <Input {...form.register("totalAmount")} type="number" />
            </div>
          )}
          <div className="space-y-2 sm:col-span-2">
            <Label>Internal Notes</Label>
            <Textarea {...form.register("internalNotes")} placeholder="WhatsApp conversation notes..." />
          </div>
        </CardContent>
      </Card>

      <Button type="submit" size="lg" disabled={loading}>
        {loading && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
        Create Booking (Processing)
      </Button>
    </form>
  );
}
