import { CancellationRequestDetail } from "@/components/booking/cancellation-request-detail";

export default async function CancellationRequestPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return <CancellationRequestDetail requestId={id} />;
}
