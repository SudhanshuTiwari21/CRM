import { jsonError, jsonOk, handleApiError } from "@/lib/api-utils";
import { requestDmcOtp } from "@/lib/services/dmc-auth.service";
import { z } from "zod";

const schema = z.object({
  email: z.string().email(),
});

export async function POST(request: Request) {
  try {
    const body = schema.parse(await request.json());
    const result = await requestDmcOtp(body.email);
    return jsonOk(result);
  } catch (error) {
    return handleApiError(error);
  }
}
