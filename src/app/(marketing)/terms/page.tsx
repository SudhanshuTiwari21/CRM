import { LegalPage } from "@/components/marketing/legal-page";

export const metadata = { title: "Terms" };

export default function TermsPage() {
  return (
    <LegalPage
      title="Terms of use"
      summary="These terms cover use of the Voyndra website and the agency CRM workspace."
      sections={[
        {
          heading: "The service",
          body: "Voyndra provides a white-label CRM for travel agencies. Each agency is responsible for the bookings, prices, customer messages, and legal documents it creates in its workspace.",
        },
        {
          heading: "Accounts",
          body: "Agency owners must keep login details private, complete required setup, and give staff only the access their role needs. Voyndra may suspend a workspace for non-payment, abuse, or a security risk.",
        },
        {
          heading: "Agency data",
          body: "The agency owns the customer and booking records it enters. Voyndra processes that data to run the workspace, send the messages the agency requests, and provide support.",
        },
        {
          heading: "Acceptable use",
          body: "The service may not be used to send unlawful messages, access another agency’s workspace, or interfere with the platform.",
        },
        {
          heading: "Contact",
          body: "Questions about these terms can be sent from the contact page.",
        },
      ]}
    />
  );
}
