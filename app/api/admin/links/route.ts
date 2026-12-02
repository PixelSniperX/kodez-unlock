import { jsonError, jsonOk, parseSafeJson, requireAdmin } from "@/lib/security";
import { linkCreateSchema } from "@/lib/validation";
import { createLink, listLinks } from "@/models/link.model";
import type { RecordStatus } from "@/types";

export async function GET(request: Request) {
  const auth = await requireAdmin(request);
  if (!auth.ok) return auth.response;

  const { searchParams } = new URL(request.url);
  const search = searchParams.get("search") || undefined;
  const rawStatus = searchParams.get("status");
  const status: "all" | RecordStatus =
    rawStatus === "active" || rawStatus === "disabled" ? rawStatus : "all";
  const rawSort = searchParams.get("sort");
  const sort = rawSort === "oldest" || rawSort === "title" ? rawSort : "newest";
  const page = Number(searchParams.get("page") || "1");
  const limit = Number(searchParams.get("limit") || "15");

  const result = await listLinks({ search, status, sort, page, limit });
  return jsonOk(result);
}

export async function POST(request: Request) {
  const auth = await requireAdmin(request);
  if (!auth.ok) return auth.response;

  const parsed = await parseSafeJson(request);
  if (!parsed.ok) return jsonError(parsed.error, 400);

  const validated = linkCreateSchema.safeParse(parsed.data);
  if (!validated.success) {
    return jsonError(validated.error.issues[0]?.message || "Invalid unlock link data", 400);
  }

  try {
    const link = await createLink(validated.data);
    return jsonOk({ link }, 201);
  } catch (err) {
    if (err instanceof Error && err.message === "INVALID_AD") {
      return jsonError("Selected advertisement does not exist.", 400);
    }
    if (err instanceof Error && err.message === "DUPLICATE_SLUG") {
      return jsonError("This custom slug is already taken. Please choose another.", 409);
    }
    return jsonError("Failed to create unlock link.", 500);
  }
}
