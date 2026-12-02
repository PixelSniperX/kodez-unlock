import { getEnv } from "@/lib/env";
import { ensureIndexes, pingDatabase } from "@/lib/mongodb";
import { jsonError, jsonOk, parseSafeJson, requireAdmin } from "@/lib/security";
import { changePasswordSchema } from "@/lib/validation";
import { findAdminById, toAdminPublic, updateAdminPassword } from "@/models/admin.model";

export async function GET(request: Request) {
  const auth = await requireAdmin(request);
  if (!auth.ok) return auth.response;

  const [admin, dbHealth] = await Promise.all([findAdminById(auth.admin.adminId), pingDatabase()]);
  if (!admin) return jsonError("Administrator not found", 404);

  const env = getEnv();
  return jsonOk({
    admin: toAdminPublic(admin),
    diagnostics: {
      database: dbHealth,
      appUrl: env.APP_URL,
      environment: env.NODE_ENV,
      databaseName: env.MONGODB_DB_NAME,
    },
  });
}

export async function POST(request: Request) {
  const auth = await requireAdmin(request);
  if (!auth.ok) return auth.response;

  const parsed = await parseSafeJson<{ action?: string; currentPassword?: string; newPassword?: string }>(request);
  if (!parsed.ok) return jsonError(parsed.error, 400);

  if (parsed.data.action === "sync_indexes") {
    await ensureIndexes();
    return jsonOk({ ok: true, message: "MongoDB indexes verified and synchronized." });
  }

  const validated = changePasswordSchema.safeParse(parsed.data);
  if (!validated.success) {
    return jsonError(validated.error.issues[0]?.message || "Invalid password payload", 400);
  }

  const result = await updateAdminPassword(
    auth.admin.adminId,
    validated.data.currentPassword,
    validated.data.newPassword
  );
  if (!result.ok) return jsonError(result.error, 400);

  return jsonOk({ ok: true, message: "Administrator password updated successfully." });
}
