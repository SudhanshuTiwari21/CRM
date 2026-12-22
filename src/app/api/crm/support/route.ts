import { requirePermission } from "@/lib/auth";
import { getActiveDbBrand } from "@/lib/brand-context";
import { handleApiError, jsonOk } from "@/lib/api-utils";
import { listSupportTickets } from "@/lib/services/support-ticket.service";
import { prisma } from "@/lib/db";
import type { SupportTicketStatus } from "@prisma/client";

export async function GET(request: Request) {
  try {
    await requirePermission("support", "view");
    const brandId = await getActiveDbBrand();
    const { searchParams } = new URL(request.url);
    const statusParam = searchParams.get("status") || "OPEN";
    const status = statusParam === "ALL" || statusParam === "CLOSED" || statusParam === "OPEN"
      ? (statusParam as SupportTicketStatus | "ALL")
      : "OPEN";
    const result = await listSupportTickets({
      brandId,
      page: parseInt(searchParams.get("page") || "1", 10),
      status,
      search: searchParams.get("search") || "",
    });
    const mailbox = await prisma.supportMailboxState.findUnique({ where: { brandId } });
    return jsonOk({ ...result, mailbox });
  } catch (error) {
    return handleApiError(error);
  }
}
