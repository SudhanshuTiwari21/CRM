import { jsonError } from "@/lib/api-utils";

export async function GET() {
  return jsonError("Public marketplace is not open. Use the private bid link from your email.", 404);
}
