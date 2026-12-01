import { prisma } from "@/lib/db";
import { getActiveDbBrand } from "@/lib/brand-context";
import type { CrmBrand, Prisma } from "@prisma/client";
import { resolveCountries } from "@/lib/services/countries.service";
import {
  normalizeDmcEmails,
  type DmcProfileInput,
  type DmcProfileUpdateInput,
} from "@/lib/validators/dmc";

export async function listDmcProfiles(params?: {
  search?: string;
  countryCode?: string;
  countryName?: string;
  brandId?: CrmBrand;
}) {
  const brandId = params?.brandId ?? (await getActiveDbBrand());
  const and: Prisma.DmcProfileWhereInput[] = [{ brandId }];

  if (params?.countryCode) {
    and.push({ countryCodes: { has: params.countryCode.toUpperCase() } });
  } else if (params?.countryName) {
    and.push({
      countries: { has: params.countryName },
    });
  }

  if (params?.search?.trim()) {
    const q = params.search.trim();
    and.push({
      OR: [
        { name: { contains: q, mode: "insensitive" } },
        { operationsEmail: { contains: q, mode: "insensitive" } },
        { salesPerson: { contains: q, mode: "insensitive" } },
        { countries: { has: q } },
      ],
    });
  }

  return prisma.dmcProfile.findMany({
    where: { AND: and },
    orderBy: [{ name: "asc" }],
  });
}

/** Distinct countries that currently have at least one DMC (for tabs). */
export async function listDmcCountryTabs(brandId?: CrmBrand) {
  const brand = brandId ?? (await getActiveDbBrand());
  const rows = await prisma.dmcProfile.findMany({
    where: { brandId: brand, active: true },
    select: { countries: true, countryCodes: true },
  });

  const map = new Map<string, { code: string; name: string; count: number }>();
  for (const row of rows) {
    row.countryCodes.forEach((code, i) => {
      const name = row.countries[i] || code;
      const key = code.toUpperCase();
      const existing = map.get(key);
      if (existing) existing.count += 1;
      else map.set(key, { code: key, name, count: 1 });
    });
  }

  return [...map.values()].sort((a, b) => a.name.localeCompare(b.name));
}

export async function getDmcProfile(id: string) {
  const brandId = await getActiveDbBrand();
  return prisma.dmcProfile.findFirst({
    where: { id, brandId },
  });
}

export async function createDmcProfile(input: DmcProfileInput) {
  const brandId = await getActiveDbBrand();
  const name = input.name.trim();

  const clash = await prisma.dmcProfile.findUnique({
    where: { brandId_name: { brandId, name } },
  });
  if (clash) throw new Error("A DMC with this name already exists");

  const { countries, countryCodes } = await resolveCountries(input.countries);
  if (!countries.length) {
    throw new Error("Select at least one valid country");
  }

  const emails = normalizeDmcEmails({
    emails: input.emails,
    operationsEmail: input.operationsEmail,
  });

  return prisma.dmcProfile.create({
    data: {
      brandId,
      name,
      operationsEmail: input.operationsEmail.trim().toLowerCase(),
      salesPerson: input.salesPerson?.trim() || null,
      emails,
      countries,
      countryCodes,
      notes: input.notes?.trim() || null,
      active: input.active ?? true,
    },
  });
}

export async function updateDmcProfile(id: string, input: DmcProfileUpdateInput) {
  const existing = await getDmcProfile(id);
  if (!existing) throw new Error("DMC not found");

  if (input.name && input.name.trim() !== existing.name) {
    const clash = await prisma.dmcProfile.findUnique({
      where: {
        brandId_name: { brandId: existing.brandId, name: input.name.trim() },
      },
    });
    if (clash) throw new Error("Another DMC already uses this name");
  }

  let countries = existing.countries;
  let countryCodes = existing.countryCodes;
  if (input.countries) {
    const resolved = await resolveCountries(input.countries);
    if (!resolved.countries.length) {
      throw new Error("Select at least one valid country");
    }
    countries = resolved.countries;
    countryCodes = resolved.countryCodes;
  }

  const operationsEmail =
    input.operationsEmail?.trim().toLowerCase() || existing.operationsEmail;
  const emails =
    input.emails !== undefined
      ? normalizeDmcEmails({ emails: input.emails, operationsEmail })
      : existing.emails;

  return prisma.dmcProfile.update({
    where: { id },
    data: {
      name: input.name?.trim(),
      operationsEmail,
      salesPerson:
        input.salesPerson === undefined
          ? undefined
          : input.salesPerson?.trim() || null,
      emails,
      countries,
      countryCodes,
      notes:
        input.notes === undefined ? undefined : input.notes?.trim() || null,
      active: input.active,
    },
  });
}

export async function deleteDmcProfile(id: string) {
  const existing = await getDmcProfile(id);
  if (!existing) throw new Error("DMC not found");
  await prisma.dmcProfile.delete({ where: { id } });
  return { ok: true };
}
