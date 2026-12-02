import { getEnv } from "@/lib/env";
import { generateSecureToken, signToken, verifyPassword } from "@/lib/crypto";
import { loginSchema } from "@/lib/validation";
import {
  ADMIN_SESSION_TTL_SECONDS,
  attachAdminSessionCookies,
  checkRateLimit,
  jsonError,
  jsonOk,
  parseSafeJson,
} from "@/lib/security";
import { findAdminByIdentifier, toAdminPublic } from "@/models/admin.model";
import { getAnonymousVisitorId } from "@/lib/utils";

export async function POST(request: Request) {
  const visitorId = await getAnonymousVisitorId(request);
  const rate = await checkRateLimit(`login:${visitorId}`, 8, 900);
  if (!rate.allowed) {
    return jsonError(`Too many login attempts. Retry in ${rate.retryAfterSeconds} seconds.`, 429);
  }

  const { SESSION_SECRET } = getEnv();
  if (!SESSION_SECRET) {
    return jsonError("Server SESSION_SECRET is not configured.", 500);
  }

  const parsedBody = await parseSafeJson(request);
  if (!parsedBody.ok) return jsonError(parsedBody.error, 400);

  const validated = loginSchema.safeParse(parsedBody.data);
  if (!validated.success) {
    return jsonError(validated.error.issues[0]?.message || "Invalid credentials", 400);
  }

  const admin = await findAdminByIdentifier(validated.data.identifier);
  if (!admin) {
    return jsonError("Invalid username/email or password.", 401);
  }

  const validPassword = await verifyPassword(validated.data.password, admin.passwordHash);
  if (!validPassword) {
    return jsonError("Invalid username/email or password.", 401);
  }

  const publicAdmin = toAdminPublic(admin);
  const sessionToken = await signToken(
    { sub: publicAdmin.id, username: publicAdmin.username, role: publicAdmin.role },
    SESSION_SECRET,
    ADMIN_SESSION_TTL_SECONDS
  );
  const csrfToken = generateSecureToken(24);

  const response = jsonOk({ admin: publicAdmin, csrfToken }, 200);
  return attachAdminSessionCookies(response, sessionToken, csrfToken);
}
