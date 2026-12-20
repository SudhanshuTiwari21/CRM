import React from "react";
import { Document, Page, Text, View, StyleSheet } from "@react-pdf/renderer";
import type { AgencySettings, Booking, Customer, FlightBooking, HotelBooking, Payment } from "@prisma/client";
import type { FlightPassenger, FlightSegment } from "@/types/booking";
import { format } from "date-fns";
import { extractPanFromGstin } from "@/lib/gstin-lookup";
import { getStateCodeFromGstin } from "@/lib/gst-calculator";
import { amountInWordsInr } from "@/lib/number-to-words";
import { CABIN_CLASS_OPTIONS, fareTypeLabel } from "@/lib/constants/flight";
import { PdfLogo } from "@/templates/pdf/pdf-logo";
import { brandUsesSquareLogo } from "@/lib/branding";
import { buildSectorLegs, buildSectorSummary } from "@/lib/flight-layover";
import {
  buildBaseFareLines,
  passengerDisplayName,
  passengerHasPaidMeal,
  passengerHasSeat,
  paxTypeUnitLabel,
  sumPassengerAncillaryCharges,
} from "@/lib/flight-fare-breakup";
import { formatInvoiceJourneyStamp } from "@/lib/flight-datetime";
import { formatInvoiceBuyerName } from "@/lib/cash-customer";
import { addonDetailLines, addonTypeLabel } from "@/lib/flight-addon";
import { serviceChargeTaxableValue } from "@/lib/gst-calculator";

const styles = StyleSheet.create({
  page: { padding: 28, fontSize: 8, fontFamily: "Helvetica", color: "#000" },
  headerRow: { flexDirection: "row", justifyContent: "space-between", alignItems: "flex-start", marginBottom: 10 },
  companyBlock: { maxWidth: "58%", alignItems: "flex-start" },
  companyName: { fontSize: 11, fontWeight: "bold", marginBottom: 3, color: "#000" },
  companyLine: { fontSize: 7.5, marginBottom: 2, color: "#000", lineHeight: 1.35 },
  invoiceMeta: { textAlign: "right", maxWidth: "34%" },
  taxInvoiceTitle: { fontSize: 12, fontWeight: "bold", marginBottom: 4, color: "#000" },
  metaLine: { fontSize: 7.5, marginBottom: 2, color: "#000" },
  box: { border: "1px solid #999", marginBottom: 8 },
  boxHeader: { backgroundColor: "#f3f4f6", padding: 5, borderBottom: "1px solid #999", fontWeight: "bold", fontSize: 7.5, color: "#000" },
  boxBody: { padding: 6 },
  boxLine: { fontSize: 7.5, marginBottom: 2, color: "#000", lineHeight: 1.35 },
  table: { border: "1px solid #999", marginTop: 4 },
  tableHeader: { flexDirection: "row", backgroundColor: "#e5e7eb", borderBottom: "1px solid #999" },
  tableRow: { flexDirection: "row", borderBottom: "1px solid #ddd", alignItems: "flex-start" },
  th: { padding: 5, fontWeight: "bold", fontSize: 7, color: "#000", borderRight: "1px solid #ccc" },
  td: { padding: 5, fontSize: 7, color: "#000", borderRight: "1px solid #eee", lineHeight: 1.35 },
  sl: { width: "4%" },
  desc: { width: "44%" },
  qty: { width: "8%" },
  rate: { width: "16%" },
  amt: { width: "28%" },
  right: { textAlign: "right" },
  totalRow: { flexDirection: "row", backgroundColor: "#f9fafb", borderTop: "1px solid #999" },
  amountWords: { marginTop: 8, marginBottom: 6, fontSize: 7.5, color: "#000", lineHeight: 1.4 },
  footerGrid: { flexDirection: "row", marginTop: 12, gap: 8 },
  footerCol: { flex: 1, fontSize: 7.5, color: "#000", lineHeight: 1.35 },
  footerLabel: { fontWeight: "bold", marginBottom: 2 },
  signBlock: { marginTop: 20, alignItems: "flex-end" },
  signLine: { borderTop: "1px solid #333", width: 140, marginTop: 24, paddingTop: 4, fontSize: 7.5, textAlign: "center" },
  pageFooter: { position: "absolute", bottom: 20, left: 28, right: 28, fontSize: 7, color: "#444", textAlign: "center" },
  descBullet: { fontSize: 7, marginTop: 2, color: "#000", lineHeight: 1.35 },
  descTitle: { fontSize: 7, color: "#000", lineHeight: 1.35 },
  bookingBanner: {
    backgroundColor: "#eff6ff",
    borderBottom: "1px solid #bfdbfe",
    padding: 5,
    fontSize: 7.5,
    fontWeight: "bold",
    color: "#1e3a8a",
  },
});

function inr(n: number) {
  return `Rs. ${n.toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
}

function cabinLabel(value?: string | null) {
  return CABIN_CLASS_OPTIONS.find((c) => c.value === value)?.label || value || "Economy";
}

export type CombinedInvoiceEntry = {
  booking: Booking;
  customer: Customer;
  payments: Payment[];
  flight?: FlightBooking | null;
  hotel?: HotelBooking | null;
  segments: FlightSegment[];
  passengers: FlightPassenger[];
};

type LineRow = {
  key: string;
  bookingRef: string;
  title: string;
  details: string[];
  qty: number;
  rate: number;
  amount: number;
  unit: string;
};

function buildEntryLines(entry: CombinedInvoiceEntry): { rows: LineRow[]; bookingTotal: number } {
  const { booking, flight, hotel, segments, passengers } = entry;
  const rows: LineRow[] = [];
  const taxSource = flight?.baseFare != null ? flight : hotel?.baseFare != null ? hotel : null;
  const hasGst = Boolean(taxSource?.baseFare != null && taxSource?.serviceCharge != null);
  const baseFare = hasGst ? Number(taxSource!.baseFare) : Number(booking.totalAmount);
  const serviceChargeEntered = hasGst ? Number(taxSource!.serviceCharge) : 0;
  const serviceChargeGstMode =
    (taxSource as { serviceChargeGstMode?: string } | null)?.serviceChargeGstMode || "EXTRA";
  const serviceCharge = hasGst
    ? serviceChargeTaxableValue(serviceChargeEntered, serviceChargeGstMode)
    : 0;
  const discount = hasGst ? Number(taxSource!.discountAmount || 0) : 0;
  const tax =
    (hasGst ? Number(taxSource!.cgstAmount || 0) : 0) +
    (hasGst ? Number(taxSource!.sgstAmount || 0) : 0) +
    (hasGst ? Number(taxSource!.igstAmount || 0) : 0);
  const ancillaries = flight ? sumPassengerAncillaryCharges(passengers) : 0;
  const bookingTotal = hasGst
    ? baseFare + ancillaries + serviceCharge + tax - discount
    : Number(booking.totalAmount);

  if (flight) {
    const fareLines = buildBaseFareLines(passengers, baseFare);
    const sector = buildSectorSummary(segments, flight.tripType);
    const sectorLegs = buildSectorLegs(segments, flight.tripType);
    const showTravelDate = Boolean(flight.showTravelDate);
    const showJourneyTiming = Boolean(flight.showJourneyTiming);
    const showPassengerName = Boolean(flight.showPassengerName);
    const fareDescription =
      flight.tripType === "ADDON_SERVICES"
        ? `${flight.airline} - ${addonTypeLabel(flight.addonType, flight.addonCustomLabel)}`
        : `${flight.airline} Airlines (Fare Reimbursement) Domestic`;

    const details = [
      booking.pnr ? `PNR: ${booking.pnr}` : null,
      ...(flight.tripType === "ADDON_SERVICES"
        ? addonDetailLines(
            flight.addonType,
            flight.addonCustomLabel,
            flight.addonCustomValue,
            passengers,
            segments
          )
        : []),
      sector && flight.tripType !== "ADDON_SERVICES" ? `Sector: ${sector}` : null,
      ...sectorLegs.map((leg, i) => {
        const stamp = formatInvoiceJourneyStamp(segments[i]?.departureAt, {
          showDate: showTravelDate,
          showTiming: showJourneyTiming,
        });
        return stamp ? `${leg.label}: ${leg.sector} (${stamp})` : `${leg.label}: ${leg.sector}`;
      }),
      flight.cabinClass ? `Class: ${cabinLabel(flight.cabinClass)}` : null,
      flight.fareType ? `Fare Type: ${fareTypeLabel(flight.fareType)}` : null,
    ].filter(Boolean) as string[];

    fareLines.forEach((line, idx) => {
      const name = showPassengerName
        ? passengerDisplayName(line.passenger)
        : `${paxTypeUnitLabel(line.passenger)} ${idx + 1}`;
      rows.push({
        key: `${booking.id}-fare-${idx}`,
        bookingRef: booking.publicRef,
        title: `${fareDescription} - ${name}`,
        details: idx === 0 ? details : [],
        qty: 1,
        rate: line.amount,
        amount: line.amount,
        unit: paxTypeUnitLabel(line.passenger),
      });
    });

    passengers.forEach((pax, paxIdx) => {
      const name =
        showPassengerName && passengerDisplayName(pax)
          ? passengerDisplayName(pax)
          : `Passenger ${paxIdx + 1}`;
      if (passengerHasSeat(pax) && Number(pax.seatCharge || 0) > 0) {
        rows.push({
          key: `${booking.id}-seat-${paxIdx}`,
          bookingRef: booking.publicRef,
          title: `Seat Charges - ${name}${pax.seat?.trim() ? ` (${pax.seat.trim()})` : ""}`,
          details: [],
          qty: 1,
          rate: Number(pax.seatCharge),
          amount: Number(pax.seatCharge),
          unit: "Seat",
        });
      }
      if (passengerHasPaidMeal(pax) && Number(pax.mealCharge || 0) > 0) {
        rows.push({
          key: `${booking.id}-meal-${paxIdx}`,
          bookingRef: booking.publicRef,
          title: `Meal Charges - ${name}`,
          details: [],
          qty: 1,
          rate: Number(pax.mealCharge),
          amount: Number(pax.mealCharge),
          unit: "Meal",
        });
      }
    });

    if (serviceCharge > 0 || tax > 0) {
      rows.push({
        key: `${booking.id}-fee`,
        bookingRef: booking.publicRef,
        title: "Booking / Service Fee (Domestic)",
        details: [],
        qty: 1,
        rate: serviceCharge,
        amount: serviceCharge + tax,
        unit: "Job",
      });
    }
  } else if (hotel) {
    rows.push({
      key: `${booking.id}-hotel`,
      bookingRef: booking.publicRef,
      title: `${hotel.propertyName} (Hotel Charges Reimbursement)`,
      details: [
        hotel.city ? `City: ${hotel.city}` : null,
        `Check-in: ${format(hotel.checkIn, "dd/MM/yyyy")}`,
        `Check-out: ${format(hotel.checkOut, "dd/MM/yyyy")}`,
      ].filter(Boolean) as string[],
      qty: 1,
      rate: baseFare,
      amount: bookingTotal,
      unit: "Stay",
    });
  } else {
    rows.push({
      key: `${booking.id}-generic`,
      bookingRef: booking.publicRef,
      title: `${booking.productType} Booking`,
      details: [],
      qty: 1,
      rate: bookingTotal,
      amount: bookingTotal,
      unit: "Job",
    });
  }

  return { rows, bookingTotal };
}

interface Props {
  agency: AgencySettings;
  entries: CombinedInvoiceEntry[];
  logoSrc?: string | null;
  invoiceNo: string;
}

export function CombinedInvoicePDF({ agency, entries, logoSrc, invoiceNo }: Props) {
  const primary = entries[0];
  const customer = primary.customer;
  const agencyStateCode = getStateCodeFromGstin(agency.gstin);
  const agencyPan = agency.pan || (agency.gstin ? extractPanFromGstin(agency.gstin) : null);

  const built = entries.map((entry) => buildEntryLines(entry));
  const allRows = built.flatMap((b) => b.rows);
  const grandTotal = built.reduce((sum, b) => sum + b.bookingTotal, 0);
  const refs = entries.map((e) => e.booking.publicRef).join(", ");

  const taxSource =
    primary.flight?.baseFare != null
      ? primary.flight
      : primary.hotel?.baseFare != null
        ? primary.hotel
        : null;
  const buyerGstin = taxSource?.buyerGstin || customer.gstin;
  const buyerState = taxSource?.buyerState || customer.state;
  const placeOfSupply = taxSource?.placeOfSupply || buyerState || agency.state;

  let lastBookingRef = "";

  return (
    <Document>
      <Page size="A4" style={styles.page}>
        <View style={styles.headerRow}>
          <View style={styles.companyBlock}>
            {logoSrc ? (
              <PdfLogo src={logoSrc} variant="invoice" square={brandUsesSquareLogo(agency.companyName, agency.logoUrl)} />
            ) : (
              <Text style={styles.companyName}>{agency.companyName}</Text>
            )}
            {agency.address && <Text style={styles.companyLine}>{agency.address}</Text>}
            <Text style={styles.companyLine}>
              {[agency.city, agency.state, agency.pincode].filter(Boolean).join(", ")}
            </Text>
            {agency.gstin && <Text style={styles.companyLine}>GSTIN/UIN: {agency.gstin}</Text>}
            {agencyPan && <Text style={styles.companyLine}>PAN/IT No: {agencyPan}</Text>}
            {agency.state && (
              <Text style={styles.companyLine}>
                State Name: {agency.state}
                {agencyStateCode ? `, Code: ${agencyStateCode}` : ""}
              </Text>
            )}
            {(agency.phone || agency.email) && (
              <Text style={styles.companyLine}>
                Contact: {agency.phone || "-"} | {agency.email || "-"}
              </Text>
            )}
          </View>
          <View style={styles.invoiceMeta}>
            <Text style={styles.taxInvoiceTitle}>TAX INVOICE</Text>
            <Text style={styles.metaLine}>Invoice No.: {invoiceNo}</Text>
            <Text style={styles.metaLine}>Dated: {format(new Date(), "dd-MMM-yy")}</Text>
            <Text style={styles.metaLine}>Combined bookings: {entries.length}</Text>
            <Text style={styles.metaLine}>Refs: {refs}</Text>
          </View>
        </View>

        <View style={styles.box}>
          <Text style={styles.boxHeader}>Buyer (Bill to)</Text>
          <View style={styles.boxBody}>
            <Text style={[styles.boxLine, { fontWeight: "bold" }]}>
              {formatInvoiceBuyerName(customer)}
            </Text>
            {(customer.address || customer.city) && (
              <Text style={styles.boxLine}>
                {[customer.address, customer.city, customer.state, customer.pincode].filter(Boolean).join(", ")}
              </Text>
            )}
            {buyerGstin && <Text style={styles.boxLine}>GSTIN/UIN: {buyerGstin}</Text>}
            {buyerState && <Text style={styles.boxLine}>State Name: {buyerState}</Text>}
            {placeOfSupply && <Text style={styles.boxLine}>Place of Supply: {placeOfSupply}</Text>}
            {customer.phone && <Text style={styles.boxLine}>Contact: {customer.phone}</Text>}
          </View>
        </View>

        <View style={styles.table}>
          <View style={styles.tableHeader}>
            <Text style={[styles.th, styles.sl]}>Sl</Text>
            <Text style={[styles.th, styles.desc]}>Description of Services</Text>
            <Text style={[styles.th, styles.qty, styles.right]}>Qty</Text>
            <Text style={[styles.th, styles.rate, styles.right]}>Rate</Text>
            <Text style={[styles.th, styles.amt, styles.right]}>Amount</Text>
          </View>

          {allRows.map((row, idx) => {
            const showBanner = row.bookingRef !== lastBookingRef;
            lastBookingRef = row.bookingRef;
            return (
              <React.Fragment key={row.key}>
                {showBanner ? (
                  <View style={styles.tableRow}>
                    <Text style={[styles.bookingBanner, { width: "100%", borderRight: "none" }]}>
                      Booking {row.bookingRef}
                    </Text>
                  </View>
                ) : null}
                <View style={styles.tableRow}>
                  <Text style={[styles.td, styles.sl]}>{idx + 1}</Text>
                  <View style={[styles.td, styles.desc]}>
                    <Text style={styles.descTitle}>{row.title}</Text>
                    {row.details.map((detail) => (
                      <Text key={detail} style={styles.descBullet}>
                        • {detail}
                      </Text>
                    ))}
                  </View>
                  <Text style={[styles.td, styles.qty, styles.right]}>{row.qty}</Text>
                  <Text style={[styles.td, styles.rate, styles.right]}>{inr(row.rate)}</Text>
                  <Text style={[styles.td, styles.amt, styles.right]}>{inr(row.amount)}</Text>
                </View>
              </React.Fragment>
            );
          })}

          <View style={styles.totalRow}>
            <Text style={[styles.td, { width: "72%", textAlign: "right", fontWeight: "bold", borderRight: "none" }]}>
              Combined Total
            </Text>
            <Text style={[styles.td, styles.amt, styles.right, { fontWeight: "bold" }]}>
              {inr(grandTotal)}
            </Text>
          </View>
        </View>

        <Text style={styles.amountWords}>
          Amount Chargeable (in words): {amountInWordsInr(grandTotal)}
        </Text>

        <View style={styles.footerGrid}>
          <View style={styles.footerCol}>
            {agencyPan && (
              <>
                <Text style={styles.footerLabel}>Company&apos;s PAN</Text>
                <Text style={{ marginBottom: 6 }}>{agencyPan}</Text>
              </>
            )}
            <Text style={styles.footerLabel}>Declaration</Text>
            <Text>
              We declare that this invoice shows the actual price of the services described and that all particulars are true and correct.
            </Text>
          </View>
          <View style={styles.footerCol}>
            <View style={styles.signBlock}>
              <Text style={{ fontSize: 7 }}>for {agency.companyName}</Text>
              <Text style={styles.signLine}>Authorised Signatory</Text>
            </View>
          </View>
        </View>

        <Text style={styles.pageFooter}>
          SUBJECT TO {agency.city?.toUpperCase() || "KOLKATA"} JURISDICTION - Combined computer-generated invoice
        </Text>
      </Page>
    </Document>
  );
}
