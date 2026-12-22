import { prisma } from "@/lib/db";
import { fromDbBrand, getActiveDbBrand, getAgencySettings } from "@/lib/brand-context";
import { getBookingCustomerContact } from "@/lib/cash-customer";
import { sendEmail, wrapHtmlEmail } from "@/lib/mailer";
import { sendWhatsAppTemplate } from "@/lib/whatsapp";
import { whatsappTemplateGuestName, whatsappTemplateValue } from "@/lib/whatsapp-messages";
import { WHATSAPP_CANCELLATION_REFUND_TEMPLATE } from "@/lib/whatsapp-templates";
import {
  canCancelProductType,
  resolveCancellationCategory,
} from "@/lib/cancellation-category";
import {
  cancellationRefundAmount,
  cancellationStageLabel,
  cancellationStagesFor,
  formatCancellationRequestRef,
  isOpenCancellationStage,
} from "@/lib/cancellation-request";
import { createCreditNote } from "./credit-note.service";
import { recordCreditTransaction } from "./credit.service";
import { cancelFlightWatchesForBooking } from "./flight-watch.service";
import { logActivity } from "./activity.service";
import type {
  BookingStatus,
  CancellationCategory,
  CancellationRequestStage,
  CrmBrand,
  Prisma,
} from "@prisma/client";

const CANCELLABLE_STATUSES: BookingStatus[] = ["PROCESSING", "CONFIRMED", "TICKET_SENT", "FAILED"];

export type CancellationRequestInput = {
  reason: string;
  notes?: string;
  airlineRefund?: number;
  supplierCharges?: number;
  agencyCharges?: number;
  customerRefund?: number;
  cancellationFee?: number;
  supplierPenalty?: number;
  refundToCredit?: boolean;
};

export type CancellationStageInput = Omit<CancellationRequestInput, "reason"> & {
  reason?: string;
  stage: CancellationRequestStage;
  note?: string;
};

function money(value?: number | null) {
  return value == null ? null : value;
}

function escapeHtml(value: string) {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

async function allocateReference(brandId: CrmBrand) {
  const year = new Date().getFullYear();
  const latest = await prisma.cancellationRequest.findFirst({
    where: { brandId, reference: { startsWith: `CR-${year}-` } },
    orderBy: { reference: "desc" },
    select: { reference: true },
  });
  const current = latest?.reference ? Number(latest.reference.slice(-6)) : 0;
  return formatCancellationRequestRef(year, (Number.isFinite(current) ? current : 0) + 1);
}

async function notifyCustomer(requestId: string, note?: string | null) {
  const request = await prisma.cancellationRequest.findUnique({
    where: { id: requestId },
    include: {
      booking: { include: { customer: true, flightBooking: true, hotelBooking: true } },
    },
  });
  if (!request) return { email: false, whatsapp: false };

  const contact = getBookingCustomerContact(request.booking);
  const agency = await getAgencySettings(fromDbBrand(request.brandId));
  const companyName = agency.companyName || "Book to Roam";
  const stageLabel = cancellationStageLabel(request.stage, request.category);
  const refund = cancellationRefundAmount(request);
  const refundLabel = refund > 0 ? `Rs. ${refund.toLocaleString("en-IN")}` : "To be confirmed";
  const update = note?.trim() || stageLabel;
  let email = false;
  let whatsapp = false;

  if (contact.email?.trim()) {
    const html = wrapHtmlEmail(
      `<p>Dear ${escapeHtml(contact.name || request.booking.customer.name)},</p>
       <p>Your cancellation request with ${escapeHtml(companyName)} has a new update.</p>
       <p><strong>Booking ID:</strong> ${escapeHtml(request.booking.publicRef)}<br>
       <strong>Request:</strong> ${escapeHtml(request.reference)}<br>
       <strong>Current stage:</strong> ${escapeHtml(stageLabel)}<br>
       <strong>Refund amount:</strong> ${escapeHtml(refundLabel)}</p>
       <p>${escapeHtml(update)}</p>
       <p>We will message you again when the refund moves to the next stage.</p>`,
      companyName
    );
    const sent = await sendEmail({
      to: contact.email,
      subject: `${request.reference} · ${stageLabel}`,
      html,
      bookingId: request.bookingId,
      template: "cancellation_refund_update",
      brandId: fromDbBrand(request.brandId),
    });
    email = sent.success;
  }

  if (contact.phone?.trim()) {
    try {
      const sent = await sendWhatsAppTemplate({
        to: contact.phone,
        bookingId: request.bookingId,
        brandId: fromDbBrand(request.brandId),
        template: WHATSAPP_CANCELLATION_REFUND_TEMPLATE,
        templateName: WHATSAPP_CANCELLATION_REFUND_TEMPLATE,
        bodyParams: [
          whatsappTemplateGuestName(contact.name || request.booking.customer.name),
          companyName,
          request.booking.publicRef,
          request.reference,
          stageLabel,
          refundLabel,
          update,
        ].map(whatsappTemplateValue),
      });
      whatsapp = Boolean(sent.success);
    } catch (error) {
      console.error("Cancellation request WhatsApp failed", request.reference, error);
    }
  }

  return { email, whatsapp };
}

async function markBookingCancelled(bookingId: string, userId: string) {
  await prisma.booking.update({
    where: { id: bookingId },
    data: {
      status: "CANCELLED",
      lastEditedAt: new Date(),
      lastEditedById: userId,
    },
  });
  await cancelFlightWatchesForBooking(bookingId);
}

async function finalizeRefund(requestId: string, userId: string) {
  const request = await prisma.cancellationRequest.findUnique({
    where: { id: requestId },
    include: { booking: { include: { cancellation: true } } },
  });
  if (!request) throw new Error("Cancellation request not found");

  const refundAmount = cancellationRefundAmount(request);
  let cancellationId = request.booking.cancellation?.id;

  if (!cancellationId) {
    const created = await prisma.bookingCancellation.create({
      data: {
        bookingId: request.bookingId,
        category: request.category,
        reason: request.reason,
        airlineRefund: request.category === "B2B" ? request.airlineRefund ?? 0 : null,
        supplierCharges: request.category === "B2B" ? request.supplierCharges ?? 0 : null,
        agencyCharges: request.category === "B2B" ? request.agencyCharges ?? 0 : null,
        customerRefund: request.category === "B2C" ? request.customerRefund ?? 0 : null,
        cancellationFee: request.category === "B2C" ? request.cancellationFee ?? 0 : null,
        supplierPenalty: request.category === "B2C" ? request.supplierPenalty ?? 0 : null,
        refundToCredit: request.refundToCredit,
        notes: request.notes,
        cancelledById: userId,
      },
    });
    cancellationId = created.id;
  }

  await prisma.booking.update({
    where: { id: request.bookingId },
    data: {
      status: "CANCELLED",
      paymentStatus: refundAmount > 0 ? "REFUNDED" : request.booking.paymentStatus,
      lastEditedAt: new Date(),
      lastEditedById: userId,
    },
  });

  if (refundAmount > 0 && !request.booking.cancellation) {
    await createCreditNote({
      customerId: request.booking.customerId,
      bookingId: request.bookingId,
      cancellationId,
      amount: refundAmount,
      billingType: request.booking.billingType,
      reason: request.reason,
      notes: request.notes || undefined,
      source: "AUTO_CANCEL",
      createdById: userId,
    });
  }

  if (request.refundToCredit && refundAmount > 0 && !request.booking.cancellation) {
    await recordCreditTransaction({
      customerId: request.booking.customerId,
      bookingId: request.bookingId,
      type: "REFUND",
      amount: refundAmount,
      note: `Cancellation refund for ${request.booking.publicRef}`,
      createdById: userId,
    });
  }

  await cancelFlightWatchesForBooking(request.bookingId);
}

export async function createCancellationRequest(
  bookingId: string,
  input: CancellationRequestInput,
  userId: string
) {
  const brandId = await getActiveDbBrand();
  const booking = await prisma.booking.findFirst({
    where: { id: bookingId, brandId },
    include: {
      customer: true,
      flightBooking: true,
      cancellation: true,
      cancellationRequests: { orderBy: { createdAt: "desc" }, take: 5 },
    },
  });

  if (!booking) throw new Error("Booking not found");
  if (!canCancelProductType(booking.productType)) {
    throw new Error("Cancellation is only supported for flight and hotel bookings");
  }
  if (booking.status === "CANCELLED" || booking.cancellation) {
    throw new Error("Booking is already cancelled");
  }
  if (!CANCELLABLE_STATUSES.includes(booking.status)) {
    throw new Error(`Cannot cancel booking in ${booking.status} status`);
  }
  if (booking.cancellationRequests.some((request) => isOpenCancellationStage(request.stage))) {
    throw new Error("This booking already has an open cancellation request");
  }
  if (!input.reason.trim()) throw new Error("Cancellation reason is required");

  const category = resolveCancellationCategory(booking);
  const reference = await allocateReference(brandId);
  const request = await prisma.cancellationRequest.create({
    data: {
      brandId,
      bookingId,
      reference,
      category,
      reason: input.reason.trim(),
      notes: input.notes?.trim() || null,
      airlineRefund: category === "B2B" ? money(input.airlineRefund) : null,
      supplierCharges: category === "B2B" ? money(input.supplierCharges) : null,
      agencyCharges: category === "B2B" ? money(input.agencyCharges) : null,
      customerRefund: category === "B2C" ? money(input.customerRefund) : null,
      cancellationFee: category === "B2C" ? money(input.cancellationFee) : null,
      supplierPenalty: category === "B2C" ? money(input.supplierPenalty) : null,
      refundToCredit: Boolean(input.refundToCredit),
      previousBookingStatus: booking.status,
      previousPaymentStatus: booking.paymentStatus,
      requestedById: userId,
      assignedToId: userId,
      events: {
        create: {
          userId,
          stage: "REQUESTED",
          note: input.reason.trim(),
        },
      },
    },
  });

  const notified = await notifyCustomer(request.id, "Cancellation request received. Refund processing will start after airline or supplier review.");
  await prisma.cancellationRequestEvent.updateMany({
    where: { requestId: request.id, stage: "REQUESTED" },
    data: { notified: notified.email || notified.whatsapp },
  });

  await logActivity({
    bookingId,
    userId,
    action: "CANCELLATION_REQUESTED",
    details: { reference, category, reason: input.reason.trim() },
  });

  return request;
}

export async function listCancellationRequests(params: {
  page?: number;
  stage?: CancellationRequestStage | "OPEN" | "ALL";
  category?: CancellationCategory;
  search?: string;
}) {
  const brandId = await getActiveDbBrand();
  const page = params.page ?? 1;
  const limit = 20;
  const where: Prisma.CancellationRequestWhereInput = { brandId };

  if (params.stage === "OPEN" || !params.stage) {
    where.stage = { notIn: ["REFUND_COMPLETED", "REJECTED"] };
  } else if (params.stage !== "ALL") {
    where.stage = params.stage;
  }
  if (params.category) where.category = params.category;
  if (params.search?.trim()) {
    const search = params.search.trim();
    where.OR = [
      { reference: { contains: search, mode: "insensitive" } },
      { reason: { contains: search, mode: "insensitive" } },
      { booking: { publicRef: { contains: search, mode: "insensitive" } } },
      { booking: { pnr: { contains: search, mode: "insensitive" } } },
      { booking: { customer: { name: { contains: search, mode: "insensitive" } } } },
    ];
  }

  const [requests, total, openCount] = await Promise.all([
    prisma.cancellationRequest.findMany({
      where,
      orderBy: { stageUpdatedAt: "desc" },
      skip: (page - 1) * limit,
      take: limit,
      include: {
        booking: {
          select: {
            id: true,
            publicRef: true,
            pnr: true,
            productType: true,
            customer: { select: { name: true } },
          },
        },
        assignedTo: { select: { name: true } },
      },
    }),
    prisma.cancellationRequest.count({ where }),
    prisma.cancellationRequest.count({
      where: { brandId, stage: { notIn: ["REFUND_COMPLETED", "REJECTED"] } },
    }),
  ]);

  return { requests, total, page, limit, totalPages: Math.max(1, Math.ceil(total / limit)), openCount };
}

export async function getCancellationRequest(id: string) {
  const brandId = await getActiveDbBrand();
  return prisma.cancellationRequest.findFirst({
    where: { id, brandId },
    include: {
      booking: {
        include: {
          customer: { select: { id: true, name: true, phone: true, email: true } },
          flightBooking: { select: { airline: true } },
          hotelBooking: { select: { propertyName: true, confirmationNo: true } },
        },
      },
      requestedBy: { select: { name: true } },
      assignedTo: { select: { name: true } },
      events: {
        orderBy: { createdAt: "asc" },
        include: { user: { select: { name: true } } },
      },
    },
  });
}

export async function updateCancellationRequestStage(
  id: string,
  input: CancellationStageInput,
  userId: string
) {
  const brandId = await getActiveDbBrand();
  const request = await prisma.cancellationRequest.findFirst({
    where: { id, brandId },
    include: { booking: true },
  });
  if (!request) throw new Error("Cancellation request not found");
  if (!isOpenCancellationStage(request.stage)) {
    throw new Error("This cancellation request is already closed");
  }
  if (!cancellationStagesFor(request.category).includes(input.stage)) {
    throw new Error("That stage is not used for this cancellation type");
  }
  if (input.stage === request.stage && !input.note?.trim()) {
    throw new Error("Choose a new stage or add an update note");
  }

  const updated = await prisma.cancellationRequest.update({
    where: { id: request.id },
    data: {
      stage: input.stage,
      notes: input.notes?.trim() || request.notes,
      airlineRefund: request.category === "B2B" ? money(input.airlineRefund) ?? request.airlineRefund : request.airlineRefund,
      supplierCharges: request.category === "B2B" ? money(input.supplierCharges) ?? request.supplierCharges : request.supplierCharges,
      agencyCharges: request.category === "B2B" ? money(input.agencyCharges) ?? request.agencyCharges : request.agencyCharges,
      customerRefund: request.category === "B2C" ? money(input.customerRefund) ?? request.customerRefund : request.customerRefund,
      cancellationFee: request.category === "B2C" ? money(input.cancellationFee) ?? request.cancellationFee : request.cancellationFee,
      supplierPenalty: request.category === "B2C" ? money(input.supplierPenalty) ?? request.supplierPenalty : request.supplierPenalty,
      refundToCredit: input.refundToCredit ?? request.refundToCredit,
      stageUpdatedAt: new Date(),
      completedAt: input.stage === "REFUND_COMPLETED" || input.stage === "REJECTED" ? new Date() : null,
      assignedToId: request.assignedToId || userId,
      bookingCancelled:
        request.bookingCancelled ||
        (input.stage !== "REQUESTED" && input.stage !== "REJECTED"),
    },
  });

  if (input.stage === "REJECTED") {
    if (request.bookingCancelled) {
      await prisma.booking.update({
        where: { id: request.bookingId },
        data: {
          status: request.previousBookingStatus,
          paymentStatus: request.previousPaymentStatus,
          lastEditedAt: new Date(),
          lastEditedById: userId,
        },
      });
    }
  } else if (input.stage === "REFUND_COMPLETED") {
    await finalizeRefund(request.id, userId);
  } else if (input.stage !== "REQUESTED" && !request.bookingCancelled) {
    await markBookingCancelled(request.bookingId, userId);
  }

  const note = input.note?.trim() || cancellationStageLabel(input.stage, request.category);
  const event = await prisma.cancellationRequestEvent.create({
    data: {
      requestId: request.id,
      userId,
      stage: input.stage,
      note,
    },
  });

  const notified = await notifyCustomer(request.id, note);
  await prisma.cancellationRequestEvent.update({
    where: { id: event.id },
    data: { notified: notified.email || notified.whatsapp },
  });

  await logActivity({
    bookingId: request.bookingId,
    userId,
    action: "CANCELLATION_STAGE_UPDATED",
    details: { reference: request.reference, stage: input.stage, note },
  });

  return updated;
}
