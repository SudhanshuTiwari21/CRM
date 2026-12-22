import React from "react";
import path from "path";
import { Document, Page, Text, View, StyleSheet, Link, Font } from "@react-pdf/renderer";
import type { ActivityBooking, AgencySettings, Booking } from "@prisma/client";
import type { ActivityTicket } from "@/types/booking";
import { format } from "date-fns";
import { PdfLogo } from "@/templates/pdf/pdf-logo";
import { brandUsesSquareLogo } from "@/lib/branding";
import { ACTIVITY_DEFAULT_TERMS, activityMapsUrl } from "@/lib/constants";

Font.register({
  family: "NotoSansArabic",
  src: path.join(process.cwd(), "public/fonts/NotoSansArabic-Regular.ttf"),
});

const styles = StyleSheet.create({
  page: { padding: 36, fontSize: 9, fontFamily: "Helvetica" },
  header: { marginBottom: 16, borderBottom: "1px solid #ccc", paddingBottom: 10 },
  title: { fontSize: 16, fontWeight: "bold", color: "#1e3a8a" },
  subtitle: { fontSize: 10, color: "#666", marginTop: 4 },
  eticket: { fontSize: 13, fontWeight: "bold", marginBottom: 10 },
  row: { flexDirection: "row", marginBottom: 4 },
  label: { width: 130, color: "#475569" },
  value: { flex: 1, fontWeight: "bold" },
  section: { marginTop: 14 },
  sectionTitle: { fontSize: 11, fontWeight: "bold", marginBottom: 6, color: "#1e3a8a" },
  scanner: {
    marginTop: 16,
    padding: 12,
    border: "1px solid #cbd5e1",
    alignItems: "center",
  },
  scanHint: { fontSize: 8, color: "#64748b", marginBottom: 6 },
  scanCode: { fontSize: 14, fontWeight: "bold", letterSpacing: 1 },
  maps: { color: "#1d4ed8", marginTop: 4 },
  terms: { fontSize: 8, color: "#334155", lineHeight: 1.4 },
  footer: { position: "absolute", bottom: 28, left: 36, right: 36, fontSize: 7, color: "#888" },
});

function fmt(date?: Date | null) {
  return date ? format(date, "dd-MMM-yyyy") : "-";
}

function guestLine(title?: string | null, name?: string | null) {
  return [title, name].filter(Boolean).join(". ").replace("..", ".");
}

interface Props {
  agency: AgencySettings;
  booking: Booking;
  activity: ActivityBooking;
  tickets: ActivityTicket[];
  logoSrc?: string | null;
}

export function ActivityVoucherPDF({ agency, booking, activity, tickets, logoSrc }: Props) {
  const mapsUrl = activityMapsUrl(activity.venueAddress, activity.mapsUrl);
  const terms = activity.terms?.trim() || ACTIVITY_DEFAULT_TERMS;
  const pages = tickets.length ? tickets : [{ type: "Adult" as const, scanCode: "" }];

  return (
    <Document>
      {pages.map((ticket, index) => (
        <Page key={index} size="A4" style={styles.page}>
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

          <Text style={styles.eticket}>This is your E-Ticket</Text>
          <View style={styles.row}>
            <Text style={styles.label}>Booking Reference</Text>
            <Text style={styles.value}>{activity.bookingReference || booking.publicRef}</Text>
          </View>
          <Text style={{ fontSize: 12, fontWeight: "bold", marginVertical: 8 }}>{activity.activityName}</Text>
          <View style={styles.row}>
            <Text style={styles.label}>Guest Name</Text>
            <Text style={styles.value}>
              {ticket.guestName?.trim() || guestLine(activity.guestTitle, activity.guestName)}
            </Text>
          </View>
          <View style={styles.row}>
            <Text style={styles.label}>Travel Date</Text>
            <Text style={styles.value}>{fmt(activity.travelDate)}</Text>
          </View>
          <View style={styles.row}>
            <Text style={styles.label}>Transfer Type</Text>
            <Text style={styles.value}>{activity.transferType}</Text>
          </View>
          <View style={styles.row}>
            <Text style={styles.label}>Ticket Details</Text>
            <Text style={styles.value}>Type : {ticket.type}</Text>
          </View>
          <View style={styles.row}>
            <Text style={styles.label}>Valid Till</Text>
            <Text style={styles.value}>{fmt(activity.validTill)}</Text>
          </View>
          <View style={styles.row}>
            <Text style={styles.label}>Duration (Approximately)</Text>
            <Text style={styles.value}>{activity.duration || "-"}</Text>
          </View>

          <View style={styles.scanner}>
            <Text style={styles.scanHint}>Place Image against the scanner</Text>
            <Text style={styles.scanCode}>{ticket.scanCode || "Scan code pending"}</Text>
          </View>

          {activity.timings ? (
            <View style={styles.section}>
              <Text style={styles.sectionTitle}>Timings</Text>
              <Text>{activity.timings}</Text>
            </View>
          ) : null}

          {activity.venueAddress ? (
            <View style={styles.section}>
              <Text style={styles.sectionTitle}>How to get here</Text>
              <Text style={{ fontFamily: "NotoSansArabic" }}>{activity.venueAddress}</Text>
              {mapsUrl ? (
                <Link src={mapsUrl} style={styles.maps}>
                  Open in Google Maps
                </Link>
              ) : null}
            </View>
          ) : null}

          <View style={styles.section}>
            <Text style={styles.sectionTitle}>Terms and Conditions for Tickets</Text>
            <Text style={styles.terms}>{terms}</Text>
          </View>

          <Text style={styles.footer}>
            CRM booking {booking.publicRef} · Ticket {index + 1} of {pages.length} · {agency.companyName}
          </Text>
        </Page>
      ))}
    </Document>
  );
}
