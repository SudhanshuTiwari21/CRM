import {
  buildCityDayMap,
  emptyPackageProposal,
  newId,
  totalNights,
  type MealInclusion,
  type NexusItineraryState,
  type PackageProposalContent,
  type PackageProposalDay,
  type PackageTermSection,
} from "@/lib/trip-plan-itinerary";

export const DEFAULT_PACKAGE_DISCLAIMER = `This itinerary is a preliminary proposal. Please review it carefully and inform us of any changes or discrepancies.
Currently, no services are being held and all services and prices are subject to availability and potential currency fluctuations. A deposit for a booking constitutes Customer's acceptance of these Terms & Conditions. Please review land deposit and air payment conditions. Please note that paying the deposit does not guarantee confirmation. Services remain On Request at the time of booking, and if the original services are unavailable, alternatives may be offered with potential price adjustments.`;

export const DEFAULT_PACKAGE_TERM_SECTIONS: PackageTermSection[] = [
  {
    id: "exclusions",
    title: "Exclusions",
    body: [
      "Passport fees, immunization costs, city taxes at the hotel and local departure taxes (wherever applicable)",
      "Optional enhancements like room or flight upgrades, or local camera or video fees",
      "Additional sightseeing, activities and experiences outside of the itinerary",
      "Early check-in or late check-out from hotels (unless otherwise specified)",
      "Breakfast, lunches, dinners and drinks (alcoholic and non-alcoholic), unless specified in the itinerary",
      "Any international and/or domestic flights, unless explicitly mentioned as an inclusion",
      "Excess baggage charges, and where applicable, baggage not included in your fare",
      "Tips for services and experiences",
      "Any Visa required, unless mentioned as an inclusion",
    ].join("\n"),
  },
  {
    id: "guidelines",
    title: "Important Information & Guidelines",
    body: [
      "Please make sure that the passport of all guests travelling is valid for at least 6 months from the date of travel.",
      "We can only facilitate the visa application for the travelling passengers. Granting of visa is solely at the discretion of the Embassy. If visa is rejected or delayed for any reason then we are not liable to give any refund and respective cancellation policies will apply.",
      "Vehicle provided is based on the number of people travelling. Extra charges will be applicable if additional vehicles, or a vehicle with bigger capacity, are required because travellers carry extra or oversized luggage.",
    ].join("\n"),
  },
  {
    id: "terms",
    title: "Terms and Conditions",
    body: [
      "Airline seats and hotel rooms are subject to availability at the time of confirmation. Seat selection and room allocation (including room number, floor, view, and proximity of rooms) are determined by the airline/hotel and cannot be guaranteed. In case of unavailability in the listed hotels, arrangement for an alternate accommodation will be made in a hotel of similar standard.",
      "The price does not include any personal or incidental expenses, including laundry, room service, minibar charges, beverages, tips, portage, and similar services.",
      "If your stay falls on special dates when the hotel organizes a gala dinner, mandatory gala dinner charges may be payable directly at the hotel.",
      "Country guidelines may change without notice. Check travel rules and eligibility on the regulatory website of the destination before booking.",
    ].join("\n"),
  },
  {
    id: "scope",
    title: "Our Scope of Services",
    body: [
      "We act solely as holiday organizers. We inspect and select the services to be provided to you. However, we do not own, operate or control any airline, hotel, transport, restaurant, or other facility engaged to provide services during the tour.",
      "You are required to follow the terms, conditions, and rules of each service provider, including airline baggage policies and hotel meal timings.",
      "We reserve the right to modify the itinerary due to reasons including force majeure, strikes, weather, traffic, overbooking, cancellation or re-routing of flights, or closure of a place of visit. We will do our best to make suitable alternate arrangements.",
    ].join("\n"),
  },
  {
    id: "cancellation",
    title: "Hotel and Land Cancellation Policy",
    body: [
      "Hotel cancellations are subject to the respective hotel’s policy. Non-refundable bookings are not eligible for any refund. No refund shall be provided for unused nights or any unutilized services.",
      "Transfers and activities included in the itinerary are non-refundable if cancelled within 3 days of the travel start date, unless otherwise specified at the quotation stage. Entrance tickets are non-refundable once booked, unless specified otherwise.",
      "Service Charges: A service charge of 5% of the total booking value will be applicable for cancellations of land services, as well as for any amendments.",
      "Hotel Policies & Timings: Check-in and check-out timings are as per hotel policies. Early check-in or late check-out is subject to availability and may incur additional charges payable directly at the hotel.",
    ].join("\n"),
  },
  {
    id: "payment",
    title: "Payment Policies",
    body: [
      "You can pay using credit cards, debit cards, net banking, PayPal, NEFT, IMPS, RTGS or SWIFT.",
      "For your safety, we will never request payments to be made to a personal account. Please ensure all payments are made only through our official website or to our company’s bank account.",
    ].join("\n"),
  },
  {
    id: "amendment",
    title: "Amendment of Booking by Guest",
    body: [
      "If you wish to amend or change your booking, you must submit your request in writing to your travel advisor or by email.",
      "All such requests will be accepted subject to availability. Any amendment or change will be treated as a new booking. If the amendment is made within the cancellation period, cancellation charges will apply.",
    ].join("\n"),
  },
];

export function destinationCoverLabel(itinerary: NexusItineraryState) {
  const cities = itinerary.destinations.map((d) => d.city.trim()).filter(Boolean);
  const nights = totalNights(itinerary.destinations);
  if (!cities.length) return "";
  return `${cities.join(", ")} ${nights}N`;
}

export function ensureProposalContent(
  itinerary: NexusItineraryState,
  defaults?: { preparedFor?: string; referenceNumber?: string }
): PackageProposalContent {
  const current = itinerary.proposal || emptyPackageProposal();
  const days = syncProposalDays(itinerary, current.days);
  const autoLabel = destinationCoverLabel(itinerary);
  const labelLooksAutomatic = !current.destinationLabel || /^.+\s\d+N$/.test(current.destinationLabel);
  return {
    ...emptyPackageProposal(),
    ...current,
    referenceNumber: current.referenceNumber || defaults?.referenceNumber || "",
    destinationLabel: labelLooksAutomatic ? autoLabel : current.destinationLabel,
    preparedFor: current.preparedFor || defaults?.preparedFor || "",
    disclaimer: current.disclaimer || DEFAULT_PACKAGE_DISCLAIMER,
    days,
    termsSections: current.termsSections.length
      ? current.termsSections
      : DEFAULT_PACKAGE_TERM_SECTIONS.map((section) => ({ ...section, id: section.id || newId() })),
  };
}

export function syncProposalDays(
  itinerary: NexusItineraryState,
  existing: PackageProposalDay[]
): PackageProposalDay[] {
  const cityDays = buildCityDayMap(itinerary.destinations);
  const byDay = new Map(existing.map((day) => [day.dayNumber, day]));
  const nights = totalNights(itinerary.destinations);
  return cityDays.map(({ dayNumber, city }) => {
    const prev = byDay.get(dayNumber);
    const hotel = itinerary.hotels.find((h) => h.city === city && h.hotelName.trim());
    const overnightDefault = dayNumber <= nights && hotel ? hotel.hotelName : "";
    return {
      dayNumber,
      title: prev?.title || "",
      narrative: prev?.narrative || "",
      notes: prev?.notes || "",
      warning: prev?.warning || "",
      flightLine: prev?.flightLine || "",
      overnightHotel: prev?.overnightHotel || overnightDefault,
      breakfast: prev?.breakfast || "NOT_INCLUDED",
      lunch: prev?.lunch || "NOT_INCLUDED",
      dinner: prev?.dinner || "NOT_INCLUDED",
      image: prev?.image || "",
    };
  });
}

export function mealLabel(value: MealInclusion) {
  if (value === "INCLUDED") return "Included";
  if (value === "HIDDEN") return "";
  return "Not Included";
}

export function proposalTermsText(proposal: PackageProposalContent) {
  return proposal.termsSections
    .filter((section) => section.title.trim() || section.body.trim())
    .map((section) => `${section.title.trim()}\n${section.body.trim()}`.trim())
    .join("\n\n");
}

export function isProposalImage(value?: string | null) {
  return Boolean(value && /^data:image\/(jpeg|jpg|png|webp);base64,/i.test(value));
}
