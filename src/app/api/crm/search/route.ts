import { requireAuth } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { handleApiError, jsonOk } from "@/lib/api-utils";
import { getActiveDbBrand } from "@/lib/brand-context";
import { accessAllows, loadUserAccess } from "@/lib/role-access";

export async function GET(request: Request) {
  try {
    const session = await requireAuth();
    const access = await loadUserAccess(session.user.id);
    if (!access) return jsonOk({ bookings: [], customers: [], leads: [] });

    const { searchParams } = new URL(request.url);
    const q = searchParams.get("q") || "";
    if (q.length < 2) return jsonOk({ bookings: [], customers: [], leads: [] });

    const brandId = await getActiveDbBrand();
    const canBookings = accessAllows(access, "bookings", "view");
    const canCustomers = accessAllows(access, "customers", "view");
    const canLeads = accessAllows(access, "leads", "view");

    const [bookings, customers, leads] = await Promise.all([
      canBookings
        ? prisma.booking.findMany({
            where: {
              brandId,
              OR: [
                { publicRef: { contains: q, mode: "insensitive" } },
                { pnr: { contains: q, mode: "insensitive" } },
              ],
            },
            include: { customer: { select: { name: true } } },
            take: 5,
          })
        : Promise.resolve([]),
      canCustomers
        ? prisma.customer.findMany({
            where: {
              brandId,
              OR: [{ name: { contains: q, mode: "insensitive" } }, { phone: { contains: q } }],
            },
            take: 5,
          })
        : Promise.resolve([]),
      canLeads
        ? prisma.lead.findMany({
            where: {
              brandId,
              OR: [
                { name: { contains: q, mode: "insensitive" } },
                { phone: { contains: q } },
                { company: { contains: q, mode: "insensitive" } },
                { queryRef: { contains: q, mode: "insensitive" } },
                { destinations: { contains: q, mode: "insensitive" } },
              ],
            },
            take: 5,
          })
        : Promise.resolve([]),
    ]);

    return jsonOk({ bookings, customers, leads });
  } catch (error) {
    return handleApiError(error);
  }
}
