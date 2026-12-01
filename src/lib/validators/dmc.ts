import { z } from "zod";

const optionalEmail = z.string().email().optional().or(z.literal(""));

export const dmcCountrySelectionSchema = z.object({
  code: z.string().length(2).optional(),
  name: z.string().min(2).optional(),
});

export const dmcProfileSchema = z.object({
  name: z.string().min(2, "DMC name is required"),
  operationsEmail: z.string().email("Valid operations email is required"),
  salesPerson: z.string().optional().nullable(),
  emails: z.array(optionalEmail).max(5).optional(),
  countries: z
    .array(dmcCountrySelectionSchema)
    .min(1, "Select at least one country"),
  notes: z.string().optional().nullable(),
  active: z.boolean().optional(),
});

export const dmcProfileUpdateSchema = dmcProfileSchema.partial().extend({
  name: z.string().min(2).optional(),
  operationsEmail: z.string().email().optional(),
  countries: z.array(dmcCountrySelectionSchema).min(1).optional(),
});

export type DmcProfileInput = z.infer<typeof dmcProfileSchema>;
export type DmcProfileUpdateInput = z.infer<typeof dmcProfileUpdateSchema>;

/** Dedupe contact emails; exclude operations email if duplicated. */
export function normalizeDmcEmails(input: {
  emails?: (string | null | undefined)[] | null;
  operationsEmail?: string | null;
}): string[] {
  const ops = input.operationsEmail?.trim().toLowerCase() || "";
  const seen = new Set<string>();
  const out: string[] = [];
  for (const raw of input.emails || []) {
    if (typeof raw !== "string") continue;
    const e = raw.trim();
    if (!e) continue;
    const key = e.toLowerCase();
    if (ops && key === ops) continue;
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(e);
    if (out.length >= 5) break;
  }
  return out;
}

export function dmcEmailsForForm(dmc: {
  emails?: string[] | null;
}): [string, string, string, string, string] {
  const list = dmc.emails || [];
  return [
    list[0] || "",
    list[1] || "",
    list[2] || "",
    list[3] || "",
    list[4] || "",
  ];
}
