import { requireAnyPermission } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { readDocumentBuffer } from "@/lib/services/document.service";
import { handleApiError, jsonError } from "@/lib/api-utils";
import { getActiveDbBrand } from "@/lib/brand-context";

export const runtime = "nodejs";

export async function GET(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const session = await requireAnyPermission([{"module":"documents","action":"view"},{"module":"bookings","action":"view"}]);

    const { id } = await params;

    const document = await prisma.document.findFirst({
      where: { id, booking: { brandId: await getActiveDbBrand() } },
    });
    if (!document) return jsonError("Document not found", 404);

    const fileBuffer = await readDocumentBuffer(document, { userId: session.user.id });

    return new Response(new Uint8Array(fileBuffer), {
      headers: {
        "Content-Type": "application/pdf",
        "Content-Disposition": `inline; filename="${document.fileName}"`,
      },
    });
  } catch (error) {
    return handleApiError(error);
  }
}
