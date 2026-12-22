import { Header } from "@/components/layout/header";
import { CancellationsTable } from "@/components/booking/cancellations-table";
import { CancellationRequestQueue } from "@/components/booking/cancellation-request-queue";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";

export default function CancellationsPage() {
  return (
    <div>
      <Header
        title="Cancellations"
        description="Track cancellation requests through each airline refund stage. Customers are notified when a stage is updated."
      />
      <Tabs defaultValue="queue">
        <TabsList>
          <TabsTrigger value="queue">Request queue</TabsTrigger>
          <TabsTrigger value="completed">Completed cancellations</TabsTrigger>
        </TabsList>
        <TabsContent value="queue" className="mt-4">
          <CancellationRequestQueue />
        </TabsContent>
        <TabsContent value="completed" className="mt-4">
          <CancellationsTable />
        </TabsContent>
      </Tabs>
    </div>
  );
}
