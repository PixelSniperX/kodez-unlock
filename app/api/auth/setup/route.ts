import { getEnv } from "@/lib/env";
import { generateSecureToken, signToken, timingSafeStringEqual } from "@/lib/crypto";
import { setupAdminSchema } from "@/lib/validation";
import {
  ADMIN_SESSION_TTL_SECONDS,
  attachAdminSessionCookies,
  checkRateLimit,
  jsonError,
  jsonOk,
  parseSafeJson,
} from "@/lib/security";
import { countAdmins, createInitialAdmin } from "@/models/admin.model";
import { getAnonymousVisitorId } from "@/lib/utils";

export async function GET() {
  const existingCount = await countAdmins();
  return jsonOk({ setupRequired: existingCount === 0 });
}

export async function POST(request: Request) {
  const visitorId = await getAnonymousVisitorId(request);
  const rate = await checkRateLimit(`setup:${visitorId}`, 5, 900);
  if (!rate.allowed) {
    return jsonError(`Too many setup attempts. Try again in ${rate.retryAfterSeconds}s.`, 429);
  }

  const { ADMIN_SETUP_SECRET, SESSION_SECRET } = getEnv();
  if (!ADMIN_SETUP_SECRET || !SESSION_SECRET) {
    return jsonError("ADMIN_SETUP_SECRET and SESSION_SECRET must be configured on the server.", 500);
  }

  const parsedBody = await parseSafeJson(request);
  if (!parsedBody.ok) return jsonError(parsedBody.error, 400);

  const validated = setupAdminSchema.safeParse(parsedBody.data);
  if (!validated.success) {
    return jsonError(validated.error.issues[0]?.message || "Invalid setup payload", 400);
  }

  if (!timingSafeStringEqual(validated.data.setupSecret, ADMIN_SETUP_SECRET)) {
    return jsonError("Invalid setup secret.", 403);
  }

  try {
    const admin = await createInitialAdmin({
      username: validated.data.username,
      email: validated.data.email,
      password: validated.data.password,
    });

    const sessionToken = await signToken(
      { sub: admin.id, username: admin.username, role: admin.role },
      SESSION_SECRET,
      ADMIN_SESSION_TTL_SECONDS
    );
    const csrfToken = generateSecureToken(24);

    const response = jsonOk({ admin, csrfToken }, 201);
    return attachAdminSessionCookies(response, sessionToken, csrfToken);
  } catch (err) {
    if (err instanceof Error && err.message === "INITIAL_ADMIN_EXISTS") {
      return jsonError("Initial administrator account is already configured.", 403);
    }
    return jsonError("Unable to initialize administrator account.", 500);
  }
}
