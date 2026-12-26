import { LegalPage } from "@/components/marketing/legal-page";

export const metadata = { title: "Privacy" };

export default function PrivacyPage() {
  return (
    <LegalPage
      title="Privacy policy"
      summary="This policy explains what Voyndra collects on the public website and inside an agency workspace."
      sections={[
        {
          heading: "Website requests",
          body: "Trial, demo, and contact forms collect the agency name, contact name, work email, phone, country, plan, and message so Voyndra can reply.",
        },
        {
          heading: "Agency workspaces",
          body: "An agency CRM stores the customers, bookings, invoices, tickets, and settings that agency staff enter. That data is kept for the agency workspace and is not shown to another agency.",
        },
        {
          heading: "Messages",
          body: "When an agency connects Gmail or WhatsApp, Voyndra uses those accounts to send the messages the agency asks the CRM to send.",
        },
        {
          heading: "Retention",
          body: "Website requests are kept until the enquiry is handled. Agency records stay while the workspace is open, then follow the closure process agreed with that agency.",
        },
        {
          heading: "Contact",
          body: "Privacy questions can be sent from the contact page.",
        },
      ]}
    />
  );
}
