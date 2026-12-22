import { Header } from "@/components/layout/header";
import { SupportTicketsTable } from "@/components/support/support-tickets-table";

export default function SupportPage() {
  return (
    <div>
      <Header
        title="Support"
        description="Customer emails become tickets. Reply by email and WhatsApp to close a ticket. A customer reply reopens the same reference."
      />
      <SupportTicketsTable />
    </div>
  );
}
