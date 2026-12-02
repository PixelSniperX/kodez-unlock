import { CSRF_TOKEN_COOKIE, jsonError, jsonOk, parseCookies, requireAdmin } from "@/lib/security";
import { findAdminById, toAdminPublic } from "@/models/admin.model";

export async function GET(request: Request) {
  const auth = await requireAdmin(request);
  if (!auth.ok) return auth.response;

  const admin = await findAdminById(auth.admin.adminId);
  if (!admin) return jsonError("Administrator account not found", 401);

  const cookies = parseCookies(request.headers.get("cookie"));
  return jsonOk({
    admin: toAdminPublic(admin),
    csrfToken: cookies[CSRF_TOKEN_COOKIE] || "",
  });
}
