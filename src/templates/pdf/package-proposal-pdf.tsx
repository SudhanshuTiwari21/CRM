import React from "react";
import { Document, Image, Page, Text, View, StyleSheet } from "@react-pdf/renderer";
import type { AgencySettings, Lead, TripPlan } from "@prisma/client";
import { format } from "date-fns";
import { PdfLogo } from "@/templates/pdf/pdf-logo";
import { brandUsesSquareLogo } from "@/lib/branding";
import { mealLabel, isProposalImage } from "@/lib/package-proposal";
import { buildCityDayMap, totalNights, type NexusItineraryState } from "@/lib/trip-plan-itinerary";

const NAVY = "#0b3a6e";
const A4_WIDTH = 595.28;
const A4_HEIGHT = 841.89;

const styles = StyleSheet.create({
  coverPage: { position: "relative", backgroundColor: "#10233f" },
  coverImage: { width: A4_WIDTH, height: A4_HEIGHT, objectFit: "cover" },
  coverShade: { position: "absolute", left: 0, right: 0, bottom: 0, height: 280, backgroundColor: "rgba(0,0,0,0.45)" },
  coverBody: { position: "absolute", left: 36, right: 36, bottom: 42 },
  coverTitle: { fontSize: 28, color: "#fff", fontFamily: "Helvetica-Bold", marginBottom: 8 },
  coverLine: { fontSize: 11, color: "#fff", marginBottom: 4 },
  coverRule: { height: 1, backgroundColor: "#fff", marginVertical: 12 },
  coverFooter: { position: "absolute", left: 36, right: 36, bottom: 22, fontSize: 9, color: "#fff" },
  introPage: { flexDirection: "row", padding: 0, width: A4_WIDTH, height: A4_HEIGHT },
  introImage: { width: 168, height: A4_HEIGHT, objectFit: "cover" },
  introBody: { flex: 1, paddingTop: 48, paddingHorizontal: 28, paddingBottom: 36 },
  introHeading: { fontSize: 18, color: NAVY, fontFamily: "Helvetica-Bold", marginBottom: 10 },
  introName: { fontSize: 12, marginBottom: 22 },
  introMeta: { fontSize: 10, marginBottom: 3 },
  disclaimer: { position: "absolute", left: 196, right: 28, bottom: 28, fontSize: 7, color: "#64748b", lineHeight: 1.4 },
  page: { paddingTop: 36, paddingBottom: 36, paddingHorizontal: 32, fontSize: 9, fontFamily: "Helvetica", color: "#1e293b" },
  pageTitle: { fontSize: 22, fontFamily: "Helvetica-Bold", marginBottom: 14 },
  tableHeader: { flexDirection: "row", backgroundColor: NAVY, paddingVertical: 8, paddingHorizontal: 8 },
  th: { color: "#fff", fontFamily: "Helvetica-Bold", fontSize: 9 },
  tableRow: { flexDirection: "row", paddingVertical: 8, paddingHorizontal: 8, borderBottomWidth: 1, borderBottomColor: "#e2e8f0" },
  altRow: { backgroundColor: "#f8fafc" },
  colDate: { width: 90 },
  colProduct: { width: 210, paddingRight: 8 },
  colDesc: { flex: 1 },
  productType: { fontFamily: "Helvetica-Bold", marginBottom: 2 },
  muted: { color: "#64748b", marginBottom: 1 },
  badge: { alignSelf: "flex-start", backgroundColor: "#dcfce7", color: "#166534", fontSize: 7, paddingHorizontal: 6, paddingVertical: 2, borderRadius: 8, marginTop: 3 },
  dayBanner: { backgroundColor: NAVY, paddingVertical: 14, paddingHorizontal: 18, marginBottom: 16 },
  dayBannerText: { color: "#fff", fontSize: 16, fontFamily: "Helvetica-Bold" },
  dayTitle: { fontSize: 14, fontFamily: "Helvetica-Bold", marginBottom: 8 },
  narrative: { fontSize: 9, lineHeight: 1.45, marginBottom: 10, color: "#334155" },
  warning: { backgroundColor: "#fef2f2", color: "#b91c1c", padding: 8, marginBottom: 8, fontFamily: "Helvetica-Bold" },
  notes: { backgroundColor: "#f8fafc", padding: 8, marginBottom: 10 },
  service: { marginBottom: 8 },
  serviceTitle: { fontFamily: "Helvetica-Bold", fontSize: 10 },
  meals: { flexDirection: "row", marginTop: 12, gap: 18 },
  meal: { width: 120 },
  mealName: { fontFamily: "Helvetica-Bold", marginBottom: 2 },
  dayImage: { width: "100%", height: 150, objectFit: "cover", marginBottom: 12 },
  termTitle: { fontSize: 12, fontFamily: "Helvetica-Bold", marginBottom: 6, marginTop: 10 },
  bullet: { fontSize: 8, lineHeight: 1.4, marginBottom: 3 },
});

function fmtDay(travelDate: Date | null | undefined, dayNumber: number) {
  if (!travelDate) return `Day ${dayNumber}`;
  const date = new Date(travelDate);
  date.setDate(date.getDate() + dayNumber - 1);
  return format(date, "EEE, dd MMM, yyyy");
}

function fmtShort(travelDate: Date | null | undefined, dayNumber: number) {
  if (!travelDate) return `Day ${dayNumber}`;
  const date = new Date(travelDate);
  date.setDate(date.getDate() + dayNumber - 1);
  return format(date, "dd MMM yyyy");
}

function lines(body: string) {
  return body
    .split("\n")
    .map((line) => line.replace(/^[-•]\s*/, "").trim())
    .filter(Boolean);
}

function overnightStay(itinerary: NexusItineraryState, dayNumber: number, overnightHotel: string, nights: number) {
  if (overnightHotel) return overnightHotel;
  if (dayNumber > nights) return "";
  const city = buildCityDayMap(itinerary.destinations).find((item) => item.dayNumber === dayNumber)?.city;
  return itinerary.hotels.find((hotel) => hotel.city === city && hotel.hotelName)?.hotelName || "";
}

export function PackageProposalPDF({
  agency,
  plan,
  lead,
  itinerary,
  logoSrc,
  preparedByFallback,
}: {
  agency: AgencySettings;
  plan: TripPlan;
  lead: Pick<Lead, "name" | "queryRef">;
  itinerary: NexusItineraryState;
  logoSrc?: string | null;
  preparedByFallback?: string | null;
}) {
  const proposal = itinerary.proposal;
  const nights = totalNights(itinerary.destinations);
  const days = proposal.days.length ? proposal.days : buildCityDayMap(itinerary.destinations).map((d) => ({
    dayNumber: d.dayNumber,
    title: "",
    narrative: "",
    notes: "",
    warning: "",
    flightLine: "",
    overnightHotel: "",
    breakfast: "NOT_INCLUDED" as const,
    lunch: "NOT_INCLUDED" as const,
    dinner: "NOT_INCLUDED" as const,
    image: "",
  }));
  const durationLabel = `${plan.travelDate ? format(plan.travelDate, "dd MMM yyyy") : ""} - ${nights} night${nights === 1 ? "" : "s"}/${Math.max(days.length, nights + 1)} days`;
  const childBit = plan.childCount
    ? `, ${plan.childCount} child${plan.childCount === 1 ? "" : "ren"}${proposal.childAges ? ` (${proposal.childAges})` : ""}`
    : "";
  const paxLabel = `${itinerary.roomCount || plan.roomCount || 1} room, ${plan.adultCount || 0} adult${(plan.adultCount || 0) === 1 ? "" : "s"}${childBit}`;
  const preparedBy = proposal.preparedByName || preparedByFallback || agency.companyName;
  const preparedFor = proposal.preparedFor || lead.name;
  const phone = proposal.preparedByPhone || agency.phone || "";
  const email = proposal.preparedByEmail || agency.email || "";
  const cover = isProposalImage(proposal.coverImage) ? proposal.coverImage : "";
  const intro = isProposalImage(proposal.introImage) ? proposal.introImage : cover;

  const tableRows = days.flatMap((day) => {
    const rows: { key: string; date: string; product: string; detail: string; description: string; badge?: string }[] = [];
    const city = buildCityDayMap(itinerary.destinations).find((d) => d.dayNumber === day.dayNumber)?.city;
    const hotel = itinerary.hotels.find((h) => h.city === city && h.hotelName);
    const firstDayOfCity = buildCityDayMap(itinerary.destinations).find((d) => d.city === city)?.dayNumber === day.dayNumber;
    if (hotel && firstDayOfCity) {
      rows.push({
        key: `hotel-${day.dayNumber}`,
        date: fmtShort(plan.travelDate, day.dayNumber),
        product: "Hotel",
        detail: `${hotel.stayType || "Own arrangements"}\n${hotel.city ? itinerary.destinations.find((d) => d.city === hotel.city)?.nights || "" : ""} nights`,
        description: `${hotel.hotelName}${hotel.starRating ? ` (${hotel.starRating} star)` : ""}`,
      });
    }
    for (const transfer of itinerary.transfers.filter((t) => (t.dayNumber || 1) === day.dayNumber && t.title)) {
      rows.push({
        key: transfer.id,
        date: fmtShort(plan.travelDate, day.dayNumber),
        product: "Transfer",
        detail: transfer.title,
        description: transfer.details || "",
        badge: transfer.badge || "Private Transfers",
      });
    }
    for (const activity of itinerary.activities.filter((a) => a.dayNumber === day.dayNumber && a.title)) {
      rows.push({
        key: activity.id,
        date: fmtShort(plan.travelDate, day.dayNumber),
        product: "Activity",
        detail: activity.title,
        description: activity.description || "",
        badge: activity.tag || "",
      });
    }
    return rows;
  });

  return (
    <Document>
      <Page size="A4" style={{ backgroundColor: "#10233f", padding: 0 }}>
        <View style={{ position: "relative", width: A4_WIDTH, height: A4_HEIGHT }}>
          {cover ? <Image src={cover} style={styles.coverImage} /> : null}
          <View style={styles.coverShade} />
          <View style={styles.coverBody}>
            <Text style={styles.coverTitle}>{plan.title}</Text>
            <Text style={styles.coverLine}>Reference Number: {proposal.referenceNumber || lead.queryRef || "—"}</Text>
            <View style={styles.coverRule} />
            <Text style={styles.coverLine}>{proposal.destinationLabel || plan.destinations || ""}</Text>
            <Text style={styles.coverLine}>{durationLabel}</Text>
            <Text style={styles.coverLine}>{paxLabel}</Text>
          </View>
          <Text style={styles.coverFooter}>
            Specially prepared by {preparedBy} at {agency.companyName}
          </Text>
        </View>
      </Page>

      <Page size="A4" style={styles.introPage} wrap={false}>
        {intro ? <Image src={intro} style={styles.introImage} /> : <View style={[styles.introImage, { backgroundColor: NAVY }]} />}
        <View style={styles.introBody}>
          <Text style={styles.introHeading}>Specially prepared for</Text>
          <Text style={styles.introName}>{preparedFor}</Text>
          <Text style={styles.introHeading}>Specially prepared by</Text>
          {logoSrc ? <PdfLogo src={logoSrc} square={brandUsesSquareLogo(agency.companyName, agency.logoUrl)} /> : null}
          <Text style={styles.introMeta}>{preparedBy}</Text>
          <Text style={styles.introMeta}>at {agency.companyName}</Text>
          {phone ? <Text style={styles.introMeta}>{phone}</Text> : null}
          {email ? <Text style={styles.introMeta}>{email}</Text> : null}
        </View>
        <Text style={styles.disclaimer}>{proposal.disclaimer}</Text>
      </Page>

      <Page size="A4" style={styles.page}>
        <Text style={styles.pageTitle}>Itinerary</Text>
        <View style={styles.tableHeader}>
          <Text style={[styles.th, styles.colDate]}>Date</Text>
          <Text style={[styles.th, styles.colProduct]}>Product</Text>
          <Text style={[styles.th, styles.colDesc]}>Description</Text>
        </View>
        {tableRows.map((row, index) => (
          <View key={row.key} style={[styles.tableRow, index % 2 === 1 ? styles.altRow : {}]} wrap={false}>
            <Text style={styles.colDate}>{row.date}</Text>
            <View style={styles.colProduct}>
              <Text style={styles.productType}>{row.product}</Text>
              {row.detail.split("\n").map((line) => (
                <Text key={line} style={styles.muted}>{line}</Text>
              ))}
              {row.badge ? <Text style={styles.badge}>{row.badge}</Text> : null}
            </View>
            <Text style={styles.colDesc}>{row.description}</Text>
          </View>
        ))}
      </Page>

      {days.map((day) => {
        const transfers = itinerary.transfers.filter((t) => (t.dayNumber || 1) === day.dayNumber && t.title);
        const activities = itinerary.activities.filter((a) => a.dayNumber === day.dayNumber && a.title);
        const meals = [
          ["Breakfast", day.breakfast],
          ["Lunch", day.lunch],
          ["Dinner", day.dinner],
        ] as const;
        return (
          <Page key={day.dayNumber} size="A4" style={{ paddingBottom: 32 }}>
            <View style={styles.dayBanner}>
              <Text style={styles.dayBannerText}>
                Day {day.dayNumber} - {fmtDay(plan.travelDate, day.dayNumber)}
              </Text>
            </View>
            <View style={{ paddingHorizontal: 28 }}>
              {isProposalImage(day.image) ? <Image src={day.image} style={styles.dayImage} /> : null}
              {day.title ? <Text style={styles.dayTitle}>{day.title}</Text> : null}
              {day.warning ? <Text style={styles.warning}>{day.warning}</Text> : null}
              {day.narrative ? <Text style={styles.narrative}>{day.narrative}</Text> : null}
              {day.notes ? (
                <View style={styles.notes}>
                  <Text style={styles.serviceTitle}>Notes:</Text>
                  {lines(day.notes).map((line) => (
                    <Text key={line} style={styles.bullet}>• {line}</Text>
                  ))}
                </View>
              ) : null}
              {day.flightLine ? <Text style={styles.narrative}>{day.flightLine}</Text> : null}
              {transfers.map((transfer) => (
                <View key={transfer.id} style={styles.service}>
                  <Text style={styles.serviceTitle}>{transfer.title}</Text>
                  <Text style={styles.badge}>{transfer.badge || "Private Transfers"}</Text>
                  {transfer.bags ? <Text style={styles.muted}>{transfer.bags}</Text> : null}
                </View>
              ))}
              {activities.map((activity) => (
                <View key={activity.id} style={styles.service}>
                  <Text style={styles.serviceTitle}>{activity.title}</Text>
                  {activity.tag ? <Text style={styles.badge}>{activity.tag}</Text> : null}
                </View>
              ))}
              {overnightStay(itinerary, day.dayNumber, day.overnightHotel, nights) ? (
                <Text style={styles.serviceTitle}>
                  Overnight stay at {overnightStay(itinerary, day.dayNumber, day.overnightHotel, nights)}
                </Text>
              ) : null}
              <View style={styles.meals}>
                {meals
                  .filter(([, value]) => value !== "HIDDEN")
                  .map(([label, value]) => (
                    <View key={label} style={styles.meal}>
                      <Text style={styles.mealName}>{label}</Text>
                      <Text style={styles.muted}>{mealLabel(value)}</Text>
                    </View>
                  ))}
              </View>
            </View>
          </Page>
        );
      })}

      <Page size="A4" style={styles.page}>
        <Text style={styles.pageTitle}>Terms and Conditions</Text>
        {(proposal.termsSections.length ? proposal.termsSections : []).map((section) => (
          <View key={section.id} wrap={false}>
            <Text style={styles.termTitle}>{section.title}</Text>
            {lines(section.body).map((line) => (
              <Text key={line} style={styles.bullet}>• {line}</Text>
            ))}
          </View>
        ))}
      </Page>
    </Document>
  );
}
