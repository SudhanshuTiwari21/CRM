import { LegalPage } from "@/components/marketing/legal-page";

export const metadata = { title: "Refunds" };

export default function RefundPage() {
  return (
    <LegalPage
      title="Refund policy"
      summary="This policy covers Voyndra subscription fees. Customer refunds for travel bookings belong to the agency and the supplier."
      sections={[
        {
          heading: "Subscription fees",
          body: "A paid Voyndra plan can be reviewed for a refund within 7 days of the first charge if the workspace has not been used for live customer work.",
        },
        {
          heading: "Later charges",
          body: "Renewal charges are not refunded for a part-used month, unless Voyndra could not provide the workspace.",
        },
        {
          heading: "Travel bookings",
          body: "Voyndra does not sell the flight, hotel, or package to the traveller. Refunds for those bookings are handled by the agency under its own customer terms.",
        },
        {
          heading: "Contact",
          body: "Refund requests for a Voyndra subscription can be sent from the contact page.",
        },
      ]}
    />
  );
}
