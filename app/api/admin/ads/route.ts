import { jsonError, jsonOk, parseSafeJson, requireAdmin } from "@/lib/security";
import { adCreateSchema } from "@/lib/validation";
import { createAd, listAds } from "@/models/ad.model";

export async function GET(request: Request) {
  const auth = await requireAdmin(request);
  if (!auth.ok) return auth.response;

  const { searchParams } = new URL(request.url);
  const search = searchParams.get("search") || undefined;
  const ads = await listAds(search);
  return jsonOk({ ads });
}

export async function POST(request: Request) {
  const auth = await requireAdmin(request);
  if (!auth.ok) return auth.response;

  const parsed = await parseSafeJson(request);
  if (!parsed.ok) return jsonError(parsed.error, 400);

  const validated = adCreateSchema.safeParse(parsed.data);
  if (!validated.success) {
    return jsonError(validated.error.issues[0]?.message || "Invalid advertisement data", 400);
  }

  const ad = await createAd(validated.data);
  return jsonOk({ ad }, 201);
}
