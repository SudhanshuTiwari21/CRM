import { jsonError } from "@/lib/api-utils";

export async function POST() {
  return jsonError("Use the private bid link from your email.", 404);
}
