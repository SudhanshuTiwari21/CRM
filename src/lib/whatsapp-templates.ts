export const WHATSAPP_TEMPLATE_LANGUAGE = "en";

export const WHATSAPP_VISA_CASE_TEMPLATE = "visa_case_update";
export const WHATSAPP_CANCELLATION_TEMPLATE = "booking_cancellation";
export const WHATSAPP_FLIGHT_DELAY_TEMPLATE = "flight_delay";
export const WHATSAPP_SUPPORT_TICKET_TEMPLATE = "support_ticket_reply";
export const WHATSAPP_CANCELLATION_REFUND_TEMPLATE = "cancellation_refund_update";

export type WhatsAppApprovalTemplate = {
  name: string;
  category: "UTILITY";
  language: string;
  body: string;
  example: string[];
  purpose: string;
};

export const WHATSAPP_APPROVAL_TEMPLATES: WhatsAppApprovalTemplate[] = [
  {
    name: WHATSAPP_VISA_CASE_TEMPLATE,
    category: "UTILITY",
    language: WHATSAPP_TEMPLATE_LANGUAGE,
    purpose: "Sent when visa case tracking starts and after each case-status step.",
    body: [
      "Dear {{1}},",
      "",
      "Your visa case with {{2}} has a new update.",
      "",
      "Booking ID: {{3}}",
      "Destination: {{4}}",
      "Current step: {{5}}",
      "Tracking No: {{6}}",
      "Update: {{7}}",
      "",
      "We will message you again when the next step is completed.",
      "",
      "Team {{2}}",
    ].join("\n"),
    example: [
      "Rahul",
      "Book to Roam",
      "FB-2026-000011",
      "United Arab Emirates",
      "Documents received",
      "VAC-UAE-4412",
      "Documents received at VAC",
    ],
  },
  {
    name: WHATSAPP_CANCELLATION_TEMPLATE,
    category: "UTILITY",
    language: WHATSAPP_TEMPLATE_LANGUAGE,
    purpose: "Sent when a flight or hotel booking is cancelled in the CRM.",
    body: [
      "Dear {{1}},",
      "",
      "Your booking with {{2}} has been cancelled.",
      "",
      "Booking ID: {{3}}",
      "Product: {{4}}",
      "Reference: {{5}}",
      "Reason: {{6}}",
      "Refund amount: {{7}}",
      "",
      "If you have questions, contact {{2}}.",
      "",
      "Team {{2}}",
    ].join("\n"),
    example: [
      "Rahul",
      "Book to Roam",
      "FB-2026-000015",
      "Flight IndiGo CCU-DEL",
      "ABC123",
      "Customer requested cancellation",
      "Rs. 8,500",
    ],
  },
  {
    name: WHATSAPP_FLIGHT_DELAY_TEMPLATE,
    category: "UTILITY",
    language: WHATSAPP_TEMPLATE_LANGUAGE,
    purpose: "Sent when flight tracking reports a delay, revised time, cancellation, or diversion.",
    body: [
      "Dear {{1}},",
      "",
      "There is a flight update from {{2}}.",
      "",
      "Booking ID: {{3}}",
      "Flight: {{4}}",
      "Route: {{5}}",
      "Status: {{6}}",
      "Delay: {{7}}",
      "Updated time: {{8}}",
      "",
      "Please check with the airline before leaving for the airport.",
      "",
      "Team {{2}}",
    ].join("\n"),
    example: [
      "Rahul",
      "Book to Roam",
      "FB-2026-000020",
      "6E212",
      "CCU-DEL",
      "Delayed",
      "45 min",
      "25-Dec-2026 18:40",
    ],
  },
  {
    name: WHATSAPP_SUPPORT_TICKET_TEMPLATE,
    category: "UTILITY",
    language: WHATSAPP_TEMPLATE_LANGUAGE,
    purpose: "Sent to the customer's WhatsApp number when staff reply to a support ticket.",
    body: [
      "Dear {{1}},",
      "",
      "{{2}} has replied to your support ticket.",
      "",
      "Ticket: {{3}}",
      "Subject: {{4}}",
      "Reply: {{5}}",
      "",
      "If you still need help, reply to our support email and keep the ticket number in the subject.",
      "",
      "Team {{2}}",
    ].join("\n"),
    example: [
      "Rahul",
      "Book to Roam",
      "ST-2026-000001",
      "Airport pickup timing",
      "Your pickup is confirmed for 10:30 AM. The driver details will follow before arrival.",
    ],
  },
  {
    name: WHATSAPP_CANCELLATION_REFUND_TEMPLATE,
    category: "UTILITY",
    language: WHATSAPP_TEMPLATE_LANGUAGE,
    purpose: "Sent when a cancellation request is raised and after each refund stage update.",
    body: [
      "Dear {{1}},",
      "",
      "Your cancellation request with {{2}} has a new update.",
      "",
      "Booking ID: {{3}}",
      "Request: {{4}}",
      "Current stage: {{5}}",
      "Refund amount: {{6}}",
      "Update: {{7}}",
      "",
      "We will message you again when the refund moves to the next stage.",
      "",
      "Team {{2}}",
    ].join("\n"),
    example: [
      "Rahul",
      "Book to Roam",
      "FB-2026-000015",
      "CR-2026-000001",
      "Airline processing refund",
      "Rs. 8,500",
      "Airline has started the refund review",
    ],
  },
];
