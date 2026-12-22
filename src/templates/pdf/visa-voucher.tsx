import React from "react";
import { Document, Page, Text, View, StyleSheet } from "@react-pdf/renderer";
import type { AgencySettings, Booking, VisaBooking } from "@prisma/client";
import type { VisaApplicant } from "@/types/booking";
import { format } from "date-fns";
import { PdfLogo } from "@/templates/pdf/pdf-logo";
import { brandUsesSquareLogo } from "@/lib/branding";
import { visaCaseStatusLabel } from "@/lib/visa-tracking";

const styles = StyleSheet.create({
  page: { padding: 40, fontSize: 9, fontFamily: "Helvetica" },
  header: { marginBottom: 20, borderBottom: "1px solid #ccc", paddingBottom: 10 },
  title: { fontSize: 16, fontWeight: "bold", color: "#1e3a8a" },
  subtitle: { fontSize: 10, color: "#666", marginTop: 4 },
  section: { marginTop: 16 },
  sectionTitle: { fontSize: 11, fontWeight: "bold", marginBottom: 8, color: "#1e3a8a" },
  table: { border: "1px solid #ddd" },
  tableHeader: { flexDirection: "row", backgroundColor: "#f1f5f9", borderBottom: "1px solid #ddd" },
  tableRow: { flexDirection: "row", borderBottom: "1px solid #eee" },
  cell: { flex: 1, padding: 6 },
  cellBold: { flex: 1, padding: 6, fontWeight: "bold" },
  footer: { position: "absolute", bottom: 30, left: 40, right: 40, fontSize: 7, color: "#888" },
});

function fmt(date?: Date | null) {
  return date ? format(date, "dd MMM yyyy") : "-";
}

interface Props {
  agency: AgencySettings;
  booking: Booking;
  visa: VisaBooking;
  applicants: VisaApplicant[];
  logoSrc?: string | null;
}

export function VisaVoucherPDF({ agency, booking, visa, applicants, logoSrc }: Props) {
  return (
    <Document>
      <Page size="A4" style={styles.page}>
        <View style={styles.header}>
          {logoSrc ? (
            <PdfLogo src={logoSrc} square={brandUsesSquareLogo(agency.companyName, agency.logoUrl)} />
          ) : (
            <Text style={styles.title}>{agency.companyName}</Text>
          )}
          <Text style={styles.title}>{agency.companyName}</Text>
          <Text style={styles.subtitle}>
            {[agency.address, agency.city].filter(Boolean).join(", ")} | {agency.phone}
          </Text>
        </View>

        <Text style={{ fontSize: 14, fontWeight: "bold", marginBottom: 8 }}>VISA APPLICATION VOUCHER</Text>
        <Text>Booking ID: {booking.publicRef}</Text>
        {visa.applicationRef ? <Text>Application Ref: {visa.applicationRef}</Text> : null}
        {visa.visaNumber ? <Text>Visa Number: {visa.visaNumber}</Text> : null}

        <View style={styles.section}>
          <Text style={styles.sectionTitle}>Visa Details</Text>
          <Text>Destination: {visa.destinationCountry}</Text>
          <Text>Type: {visa.visaType} · {visa.entryType} entry · {visa.processingType}</Text>
          <Text>Nationality: {visa.nationality}</Text>
          <Text>Travel: {fmt(visa.travelFrom)} to {fmt(visa.travelTo)}</Text>
          {visa.stayDuration ? <Text>Stay: {visa.stayDuration}</Text> : null}
          {visa.appointmentDate ? <Text>Appointment: {fmt(visa.appointmentDate)}</Text> : null}
          {visa.trackingEnabled ? <Text>Case status: {visaCaseStatusLabel(visa.caseStatus)}</Text> : null}
          {visa.trackingEnabled && visa.trackingNumber ? <Text>Tracking No: {visa.trackingNumber}</Text> : null}
          {visa.trackingEnabled && visa.trackingUrl ? <Text>Tracking link: {visa.trackingUrl}</Text> : null}
        </View>

        <View style={styles.section}>
          <Text style={styles.sectionTitle}>Applicants</Text>
          <View style={styles.table}>
            <View style={styles.tableHeader}>
              <Text style={styles.cellBold}>Name</Text>
              <Text style={styles.cellBold}>Passport</Text>
              <Text style={styles.cellBold}>DOB</Text>
              <Text style={styles.cellBold}>Nationality</Text>
            </View>
            {applicants.map((p, i) => (
              <View key={i} style={styles.tableRow}>
                <Text style={styles.cell}>
                  {[p.title, p.firstName, p.lastName].filter(Boolean).join(" ")}
                </Text>
                <Text style={styles.cell}>{p.passportNumber || "-"}</Text>
                <Text style={styles.cell}>{p.dateOfBirth || "-"}</Text>
                <Text style={styles.cell}>{p.nationality || visa.nationality}</Text>
              </View>
            ))}
          </View>
        </View>

        {visa.remarks ? (
          <View style={styles.section}>
            <Text style={styles.sectionTitle}>Remarks</Text>
            <Text>{visa.remarks}</Text>
          </View>
        ) : null}

        <Text style={styles.footer}>
          This voucher confirms the visa application booking with {agency.companyName}.
        </Text>
      </Page>
    </Document>
  );
}
