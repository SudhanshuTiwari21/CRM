import { jsonOk, handleApiError } from "@/lib/api-utils";
import { verifyDmcOtp } from "@/lib/services/dmc-auth.service";
import { z } from "zod";

const schema = z.object({
  email: z.string().email(),
  code: z.string().min(4),
  name: z.string().optional(),
  companyName: z.string().optional(),
  phone: z.string().optional(),
  countries: z
    .array(z.object({ code: z.string().optional(), name: z.string().optional() }))
    .optional(),
});

export async function POST(request: Request) {
  try {
    const body = schema.parse(await request.json());
    await verifyDmcOtp(body);
    return jsonOk({ ok: false });
  } catch (error) {
    return handleApiError(error);
  }
}
