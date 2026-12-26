export const VOYNDRA = {
  name: "Voyndra",
  tagline: "The desk a travel agency opens in the morning",
  description:
    "Voyndra keeps the booking, PNR, invoice, refund, and customer reply on one desk that carries the agency's own name.",
};

export const MARKETING_PATHS = [
  "/",
  "/product",
  "/features",
  "/pricing",
  "/compare",
  "/how-it-works",
  "/white-label",
  "/security",
  "/integrations",
  "/contact",
  "/faq",
  "/signup",
  "/login",
  "/terms",
  "/privacy",
  "/refund",
  "/cookies",
  "/super-admin",
] as const;

export function isMarketingPath(pathname: string) {
  if (pathname === "/") return true;
  if (pathname.startsWith("/features")) return true;
  return MARKETING_PATHS.some((path) => path !== "/" && (pathname === path || pathname.startsWith(`${path}/`)));
}

export const navLinks = [
  { href: "/product", label: "Product" },
  { href: "/features", label: "Features" },
  { href: "/pricing", label: "Pricing" },
  { href: "/how-it-works", label: "How it works" },
  { href: "/security", label: "Security" },
];

export const featurePages = [
  {
    slug: "bookings",
    title: "Bookings",
    eyebrow: "Operations",
    summary: "Record flights, hotels, buses, visas, and activities in one booking desk.",
    points: [
      "Create a booking with the passenger, route, dates, and selling price.",
      "Hold a temporary reference, then add the final airline PNR when the ticket is issued.",
      "Send the itinerary and ticket from the same booking record.",
      "Track visa cases and upcoming departures without leaving the CRM.",
    ],
  },
  {
    slug: "packages",
    title: "Packages",
    eyebrow: "Sales",
    summary: "Build trip plans and holiday packages your consultants can send to a client.",
    points: [
      "Write a day-by-day package with stays, activities, and pricing.",
      "Keep package work attached to the lead or customer.",
      "Reuse hotels, airlines, and activities already saved in the agency workspace.",
      "Invite destination partners to a private bid when a package needs a local quote.",
    ],
  },
  {
    slug: "invoices",
    title: "Invoices",
    eyebrow: "Finance",
    summary: "Raise invoices, record payments, and keep the agency ledger beside the booking.",
    points: [
      "Issue invoices from the booking or as a combined customer invoice.",
      "Record payments and see what is still outstanding.",
      "Create credit notes when a booking is cancelled or adjusted.",
      "Keep invoice prefix, tax details, and bank information on the agency profile.",
    ],
  },
  {
    slug: "support",
    title: "Support",
    eyebrow: "Service",
    summary: "Turn customer email into a trackable ticket, then reply from the agency inbox.",
    points: [
      "A message to the agency support email opens a ticket automatically.",
      "Admins and agents reply from the support tab with the ticket reference.",
      "A customer reply reopens the same ticket.",
      "Cancellation and refund progress stays in its own queue.",
    ],
  },
  {
    slug: "whatsapp",
    title: "WhatsApp",
    eyebrow: "Messaging",
    summary: "Send booking updates from the agency's own WhatsApp Business number.",
    points: [
      "Each agency connects its own WhatsApp number and approved templates.",
      "Booking confirmation, visa updates, delays, cancellations, and ticket replies can go out on WhatsApp.",
      "A brand with no WhatsApp number configured does not send those messages.",
      "Failed messages can be resent from the CRM.",
    ],
  },
  {
    slug: "roles",
    title: "Roles",
    eyebrow: "Team",
    summary: "Give owners, admins, agents, and accounts the access their work needs.",
    points: [
      "Admins keep full control of the agency workspace.",
      "Agents work the bookings, leads, and tickets assigned to their role.",
      "Custom roles can limit view, create, edit, and delete actions.",
      "Login credentials, passkeys, and email codes stay under agency settings.",
    ],
  },
  {
    slug: "isolation",
    title: "Brand isolation",
    eyebrow: "Workspace",
    summary: "Each agency keeps its own data, login, logo, mailbox, and WhatsApp number.",
    points: [
      "Customers, bookings, hotels, airlines, and invoices stay inside that agency.",
      "Staff sign in on the same login page. The account decides which desk opens.",
      "Mail and WhatsApp go out from the agency's own configured accounts.",
      "One agency cannot open another agency's records.",
    ],
  },
] as const;

export type FeatureSlug = (typeof featurePages)[number]["slug"];

export type Market = "in" | "intl";

export const plans = [
  {
    id: "starter",
    name: "Starter",
    price: 79,
    priceInr: 4999,
    summary: "For the owner who is still hunting a booking across WhatsApp, a sheet, and the inbox.",
    pain: "Stop rebuilding the same file every time a customer asks where the ticket is.",
    limits: ["3 users", "150 bookings / month", "1 brand workspace", "Email sending", "Support inbox"],
    included: ["Bookings", "Packages", "Invoices", "Support", "Roles"],
    excluded: ["WhatsApp", "Flight tracker", "Private DMC bids"],
  },
  {
    id: "agency",
    name: "Agency",
    price: 149,
    priceInr: 11999,
    summary: "For the desk that sells every day and cannot keep sending tickets from a personal phone.",
    pain: "Customers get the ticket from the agency number, and the team sees when a flight moves.",
    limits: ["10 users", "600 bookings / month", "1 brand workspace", "WhatsApp", "Flight tracker"],
    included: ["Everything in Starter", "WhatsApp", "Flight tracker", "Custom roles", "Cancellation queue"],
    excluded: ["Private DMC bids"],
    featured: true,
  },
  {
    id: "scale",
    name: "Scale",
    price: 299,
    priceInr: 19999,
    summary: "For a bigger team where files, refunds, and destination quotes cannot sit with one person.",
    pain: "More consultants, more bookings, and private partner bids on the same trip.",
    limits: ["25 users", "2,000 bookings / month", "1 brand workspace", "WhatsApp", "Private DMC bids"],
    included: ["Everything in Agency", "Private DMC bids", "Higher user limit", "Higher booking limit", "Priority onboarding"],
    excluded: [],
  },
] as const;

export function formatPlanPrice(plan: { price: number; priceInr: number }, market: Market) {
  if (market === "in") return `₹${plan.priceInr.toLocaleString("en-IN")}`;
  return `$${plan.price}`;
}

export function detectMarket(): Market {
  if (typeof window === "undefined") return "intl";
  const forced = new URLSearchParams(window.location.search).get("market");
  if (forced === "in" || forced === "intl") return forced;
  const saved = window.localStorage.getItem("voyndra-market");
  if (saved === "in" || saved === "intl") return saved;
  const timeZone = Intl.DateTimeFormat().resolvedOptions().timeZone;
  return timeZone === "Asia/Kolkata" || timeZone === "Asia/Calcutta" ? "in" : "intl";
}

export const faqs = [
  {
    q: "Who is Voyndra for?",
    a: "Travel agency owners and consultants who sell flights, hotels, packages, and visas, and are tired of running the day from WhatsApp, spreadsheets, and a shared inbox.",
  },
  {
    q: "What problem does Voyndra actually fix?",
    a: "The booking, the PNR, the unpaid invoice, the refund, and the customer message stop living in different places. The team works one file, and the customer hears from the agency.",
  },
  {
    q: "Does each agency get its own workspace?",
    a: "Yes. Each agency gets its own login, logo, data, mailbox, and WhatsApp settings.",
  },
  {
    q: "Can our customers see the Voyndra name?",
    a: "The agency CRM is white-labeled. Customers see the agency name, logo, email, and WhatsApp number.",
  },
  {
    q: "Do we use our own Gmail and WhatsApp?",
    a: "Yes. Each agency connects its own Gmail and WhatsApp Business number. Voyndra uses its own mailbox only for platform messages such as signup and billing.",
  },
  {
    q: "How does a trial start?",
    a: "Every new agency starts with 1 month free. Send a trial request with the agency details. Voyndra reviews it and opens the workspace, then the owner completes the required setup.",
  },
  {
    q: "How is pricing shown?",
    a: "Agencies in India see monthly prices in rupees: Starter ₹4,999, Agency ₹11,999, and Scale ₹19,999. Visitors outside India see the international prices: Starter $79, Agency $149, and Scale $299. Taxes are extra where they apply.",
  },
  {
    q: "What setup is required before go-live?",
    a: "Company profile, logo, owner login with 2FA, Gmail, support email, invoice details, and acceptance of the terms. WhatsApp and the flight tracker are optional.",
  },
  {
    q: "Can staff use passkeys?",
    a: "Yes. Passkey sign-in is the primary second step, with an email code as the fallback.",
  },
  {
    q: "How do existing agencies sign in?",
    a: "Use one login page. Your email and password open the desk that belongs to that account.",
  },
];

export const compareRows = [
  { label: "Users", starter: "3", agency: "10", scale: "25" },
  { label: "Bookings / month", starter: "150", agency: "600", scale: "2,000" },
  { label: "Brand workspace", starter: "1", agency: "1", scale: "1" },
  { label: "Bookings, packages, invoices", starter: "Yes", agency: "Yes", scale: "Yes" },
  { label: "Support tickets", starter: "Yes", agency: "Yes", scale: "Yes" },
  { label: "Custom roles", starter: "Basic", agency: "Yes", scale: "Yes" },
  { label: "WhatsApp", starter: "—", agency: "Yes", scale: "Yes" },
  { label: "Flight tracker", starter: "—", agency: "Yes", scale: "Yes" },
  { label: "Private DMC bids", starter: "—", agency: "—", scale: "Yes" },
  { label: "Onboarding help", starter: "Guided setup", agency: "Guided setup", scale: "Priority onboarding" },
];
