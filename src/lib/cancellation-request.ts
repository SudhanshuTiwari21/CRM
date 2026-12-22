import type { CancellationCategory, CancellationRequestStage } from "@prisma/client";
import { computeB2BNetRefund } from "@/lib/cancellation-category";

export const B2C_CANCELLATION_STAGES: CancellationRequestStage[] = [
  "REQUESTED",
  "SUBMITTED",
  "PROCESSING",
  "REFUND_APPROVED",
  "REFUND_INITIATED",
  "REFUND_COMPLETED",
  "REJECTED",
];

export const B2B_CANCELLATION_STAGES: CancellationRequestStage[] = [
  "REQUESTED",
  "SUBMITTED",
  "PROCESSING",
  "AIRLINE_REFUND_RECEIVED",
  "CHARGES_APPLIED",
  "REFUND_INITIATED",
  "REFUND_COMPLETED",
  "REJECTED",
];

const STAGE_LABELS: Record<CancellationRequestStage, { B2C: string; B2B: string }> = {
  REQUESTED: { B2C: "Request received", B2B: "Request received" },
  SUBMITTED: { B2C: "Submitted to airline", B2B: "Submitted to supplier" },
  PROCESSING: { B2C: "Airline processing refund", B2B: "Supplier processing cancellation" },
  AIRLINE_REFUND_RECEIVED: { B2C: "Airline refund received", B2B: "Refund received from airline" },
  CHARGES_APPLIED: { B2C: "Charges applied", B2B: "Supplier and agency charges applied" },
  REFUND_APPROVED: { B2C: "Refund approved", B2B: "Refund approved" },
  REFUND_INITIATED: { B2C: "Refund sent to customer", B2B: "Net refund initiated to customer" },
  REFUND_COMPLETED: { B2C: "Refund completed", B2B: "Refund completed" },
  REJECTED: { B2C: "Request rejected", B2B: "Request rejected" },
};

export function cancellationStagesFor(category: CancellationCategory) {
  return category === "B2B" ? B2B_CANCELLATION_STAGES : B2C_CANCELLATION_STAGES;
}

export function cancellationStageLabel(stage: CancellationRequestStage, category: CancellationCategory) {
  return STAGE_LABELS[stage][category];
}

export function isOpenCancellationStage(stage: CancellationRequestStage) {
  return stage !== "REFUND_COMPLETED" && stage !== "REJECTED";
}

export function cancellationRefundAmount(request: {
  category: CancellationCategory;
  airlineRefund?: number | string | { toString(): string } | null;
  supplierCharges?: number | string | { toString(): string } | null;
  agencyCharges?: number | string | { toString(): string } | null;
  customerRefund?: number | string | { toString(): string } | null;
}) {
  if (request.category === "B2B") {
    return computeB2BNetRefund(
      Number(request.airlineRefund || 0),
      Number(request.supplierCharges || 0),
      Number(request.agencyCharges || 0)
    );
  }
  return Number(request.customerRefund || 0);
}

export function formatCancellationRequestRef(year: number, serial: number) {
  return `CR-${year}-${String(serial).padStart(6, "0")}`;
}
