import { prisma } from "@/lib/db";
import type { Prisma } from "@prisma/client";
import { getActiveDbBrand } from "@/lib/brand-context";
import { normalizeHotelEmails } from "@/lib/validators/hotel";

export interface HotelProfileInput {
  name: string;
  address: string;
  city?: string;
  country?: string;
  phone?: string;
  email?: string;
  emails?: string[];
  checkInTime?: string;
  checkOutTime?: string;
}

export async function upsertHotelProfile(input: HotelProfileInput) {
  const brandId = await getActiveDbBrand();
  const normalizedName = input.name.trim();
  const existing = await prisma.hotelProfile.findUnique({
    where: { brandId_name: { brandId, name: normalizedName } },
  });

  let email: string | null;
  let emails: string[];

  if (input.emails !== undefined) {
    ({ email, emails } = normalizeHotelEmails({
      emails: input.emails,
      email: input.email,
    }));
  } else if (existing) {
    // Single-email booking path: keep 2nd/3rd emails already saved on the profile
    const existingList =
      existing.emails.length > 0
        ? existing.emails
        : existing.email
          ? [existing.email]
          : [];
    if (input.email?.trim()) {
      const primary = input.email.trim();
      const rest = existingList.filter((e) => e.toLowerCase() !== primary.toLowerCase());
      ({ email, emails } = normalizeHotelEmails({ emails: [primary, ...rest] }));
    } else {
      ({ email, emails } = normalizeHotelEmails({
        emails: existingList,
        email: existing.email,
      }));
    }
  } else {
    ({ email, emails } = normalizeHotelEmails({ email: input.email }));
  }

  return prisma.hotelProfile.upsert({
    where: { brandId_name: { brandId, name: normalizedName } },
    update: {
      address: input.address,
      city: input.city,
      country: input.country,
      phone: input.phone,
      email,
      emails,
      checkInTime: input.checkInTime || "02:00 PM",
      checkOutTime: input.checkOutTime || "12:00 PM",
    },
    create: {
      brandId,
      name: normalizedName,
      address: input.address,
      city: input.city,
      country: input.country,
      phone: input.phone,
      email,
      emails,
      checkInTime: input.checkInTime || "02:00 PM",
      checkOutTime: input.checkOutTime || "12:00 PM",
    },
  });
}

export async function findHotelProfileByName(name: string) {
  const brandId = await getActiveDbBrand();
  return prisma.hotelProfile.findUnique({
    where: { brandId_name: { brandId, name: name.trim() } },
  });
}

export async function listHotelProfiles(search?: string) {
  const brandId = await getActiveDbBrand();
  const where: Prisma.HotelProfileWhereInput = {
    brandId,
    ...(search
      ? {
          OR: [
            { name: { contains: search, mode: "insensitive" } },
            { city: { contains: search, mode: "insensitive" } },
          ],
        }
      : {}),
  };

  return prisma.hotelProfile.findMany({
    where,
    orderBy: { name: "asc" },
    include: { _count: { select: { hotelBookings: true } } },
  });
}

export async function getHotelProfile(id: string) {
  const brandId = await getActiveDbBrand();
  return prisma.hotelProfile.findFirst({
    where: { id, brandId },
    include: {
      hotelBookings: {
        where: { booking: { brandId } },
        take: 20,
        orderBy: { booking: { createdAt: "desc" } },
        include: {
          booking: {
            select: {
              id: true,
              publicRef: true,
              status: true,
              createdAt: true,
              customer: { select: { name: true } },
            },
          },
        },
      },
      _count: { select: { hotelBookings: true } },
    },
  });
}
