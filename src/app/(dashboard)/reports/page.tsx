import { Header } from "@/components/layout/header";
import { ReportsDashboard } from "@/components/reports/reports-dashboard";
import { auth } from "@/lib/auth";
import { accessAllows, loadUserAccess } from "@/lib/role-access";

export default async function ReportsPage() {
  const session = await auth();
  const access = session?.user ? await loadUserAccess(session.user.id) : null;
  if (!access || !accessAllows(access, "reports", "view")) {
    return (
      <div className="rounded-lg border bg-card p-8 text-center">
        <p className="font-medium">You do not have access to this module.</p>
        <p className="mt-1 text-sm text-muted-foreground">Ask an administrator to update your role permissions.</p>
      </div>
    );
  }

  return (
    <div>
      <Header
        title="Reports"
        description="Cash sales ratio, monthly/quarterly/yearly sales, agent performance"
      />
      <ReportsDashboard />
    </div>
  );
}
