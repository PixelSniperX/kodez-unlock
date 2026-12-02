import { jsonError, jsonOk, parseSafeJson, requireAdmin } from "@/lib/security";
import { linkUpdateSchema, objectIdSchema } from "@/lib/validation";
import { deleteLink, getLinkById, updateLink } from "@/models/link.model";

export async function GET(request: Request, context: { params: Promise<{ id: string }> }) {
  const auth = await requireAdmin(request);
  if (!auth.ok) return auth.response;

  const { id } = await context.params;
  if (!objectIdSchema.safeParse(id).success) return jsonError("Invalid link ID", 400);

  const link = await getLinkById(id);
  if (!link) return jsonError("Unlock link not found", 404);
  return jsonOk({ link });
}

export async function PATCH(request: Request, context: { params: Promise<{ id: string }> }) {
  const auth = await requireAdmin(request);
  if (!auth.ok) return auth.response;

  const { id } = await context.params;
  if (!objectIdSchema.safeParse(id).success) return jsonError("Invalid link ID", 400);

  const parsed = await parseSafeJson(request);
  if (!parsed.ok) return jsonError(parsed.error, 400);

  const validated = linkUpdateSchema.safeParse(parsed.data);
  if (!validated.success) {
    return jsonError(validated.error.issues[0]?.message || "Invalid link update payload", 400);
  }

  try {
    const link = await updateLink(id, validated.data);
    if (!link) return jsonError("Unlock link not found", 404);
    return jsonOk({ link });
  } catch (err) {
    if (err instanceof Error && err.message === "INVALID_AD") {
      return jsonError("Selected advertisement does not exist.", 400);
    }
    if (err instanceof Error && err.message === "DUPLICATE_SLUG") {
      return jsonError("This custom slug is already in use.", 409);
    }
    return jsonError("Failed to update unlock link.", 500);
  }
}

export async function DELETE(request: Request, context: { params: Promise<{ id: string }> }) {
  const auth = await requireAdmin(request);
  if (!auth.ok) return auth.response;

  const { id } = await context.params;
  if (!objectIdSchema.safeParse(id).success) return jsonError("Invalid link ID", 400);

  const deleted = await deleteLink(id);
  if (!deleted) return jsonError("Unlock link not found", 404);
  return jsonOk({ ok: true });
}
