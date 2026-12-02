import { clearAdminSessionCookies, jsonOk } from "@/lib/security";

export async function POST() {
  const response = jsonOk({ ok: true });
  return clearAdminSessionCookies(response);
}
