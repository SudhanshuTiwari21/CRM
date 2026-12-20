import { Header } from "@/components/layout/header";
import { SettingsForm } from "@/components/settings/settings-form";
import { auth } from "@/lib/auth";
import { accessAllows, loadUserAccess } from "@/lib/role-access";

export default async function SettingsPage() {
  const session = await auth();
  const access = session?.user ? await loadUserAccess(session.user.id) : null;
  const allowed = Boolean(
    access && (accessAllows(access, "settings", "view") || accessAllows(access, "users", "view"))
  );

  if (!allowed) {
    return (
      <div className="rounded-lg border bg-card p-8 text-center">
        <p className="font-medium">You do not have access to this module.</p>
        <p className="mt-1 text-sm text-muted-foreground">Ask an administrator to update your role permissions.</p>
      </div>
    );
  }

  return (
    <div>
      <Header title="Settings" description="Agency profile, email templates, webhooks, and user management" />
      <SettingsForm />
    </div>
  );
}
