import { jsonError, jsonOk, parseSafeJson, requireAdmin } from "@/lib/security";
import { adUpdateSchema, objectIdSchema } from "@/lib/validation";
import { deleteAdSafely, updateAd } from "@/models/ad.model";

export async function PATCH(request: Request, context: { params: Promise<{ id: string }> }) {
  const auth = await requireAdmin(request);
  if (!auth.ok) return auth.response;

  const { id } = await context.params;
  if (!objectIdSchema.safeParse(id).success) return jsonError("Invalid advertisement ID", 400);

  const parsed = await parseSafeJson(request);
  if (!parsed.ok) return jsonError(parsed.error, 400);

  const validated = adUpdateSchema.safeParse(parsed.data);
  if (!validated.success) {
    return jsonError(validated.error.issues[0]?.message || "Invalid update payload", 400);
  }

  const updated = await updateAd(id, validated.data);
  if (!updated) return jsonError("Advertisement not found", 404);
  return jsonOk({ ad: updated });
}

export async function DELETE(request: Request, context: { params: Promise<{ id: string }> }) {
  const auth = await requireAdmin(request);
  if (!auth.ok) return auth.response;

  const { id } = await context.params;
  if (!objectIdSchema.safeParse(id).success) return jsonError("Invalid advertisement ID", 400);

  const { searchParams } = new URL(request.url);
  const reassignToAdId = searchParams.get("reassignTo") || undefined;

  const result = await deleteAdSafely(id, reassignToAdId);
  if (!result.ok) {
    const status = result.code === "NOT_FOUND" ? 404 : 409;
    return jsonError(result.message, status, { code: result.code, inUseCount: result.inUseCount });
  }

  return jsonOk({ ok: true, reassignedCount: result.reassignedCount });
}
