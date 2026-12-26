import { LegalPage } from "@/components/marketing/legal-page";

export const metadata = { title: "Cookies" };

export default function CookiesPage() {
  return (
    <LegalPage
      title="Cookie policy"
      summary="Voyndra uses a small set of cookies to keep the website and agency login working."
      sections={[
        {
          heading: "Essential cookies",
          body: "Login sessions and the active agency brand use essential cookies. The CRM cannot keep a signed-in session without them.",
        },
        {
          heading: "Preference storage",
          body: "The public website remembers cookie acceptance in the browser so the notice does not repeat on every visit.",
        },
        {
          heading: "No advertising cookies",
          body: "The public website does not set advertising cookies.",
        },
      ]}
    />
  );
}
