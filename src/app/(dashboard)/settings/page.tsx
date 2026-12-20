import { Header } from "@/components/layout/header";
import { SettingsForm } from "@/components/settings/settings-form";
import { auth } from "@/lib/auth";
import { redirect } from "next/navigation";

export default async function SettingsPage() {
  const session = await auth();
  if (!session?.user) redirect("/login");

  return (
    <div>
      <Header title="Settings" description="Agency profile, security, email templates, webhooks, and user management" />
      <SettingsForm />
    </div>
  );
}
