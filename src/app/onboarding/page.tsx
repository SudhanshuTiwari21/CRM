import { OnboardingFlow } from "@/components/onboarding/onboarding-flow";

export const metadata = {
  title: "Agency onboarding preview",
  description: "Preview the agency setup flow before it is connected to the live CRM.",
};

export default function OnboardingPreviewPage() {
  return <OnboardingFlow />;
}
