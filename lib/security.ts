import { NextResponse } from "next/server";
import { getEnv } from "./env";
import { verifyToken, timingSafeStringEqual, type SignedTokenPayload } from "./crypto";
import { getDb } from "./mongodb";
import { containsNoSqlOperators } from "./validation";

export const ADMIN_SESSION_COOKIE = "ku_admin_session";
export const CSRF_TOKEN_COOKIE = "ku_csrf_token";
export const ADMIN_SESSION_TTL_SECONDS = 60 * 60 * 24; // 24 hours

export function getUnlockCookieName(slug: string): string {
  return `ku_ul_${slug.toLowerCase().replace(/[^a-z0-9_-]/g, "")}`;
}

export function parseCookies(cookieHeader: string | null): Record<string, string> {
  if (!cookieHeader) return {};
  const result: Record<string, string> = {};
  for (const pair of cookieHeader.split(";")) {
    const idx = pair.indexOf("=");
    if (idx === -1) continue;
    const key = pair.slice(0, idx).trim();
    const val = pair.slice(idx + 1).trim();
    if (key) {
      result[key] = decodeURIComponent(val);
    }
  }
  return result;
}

export function jsonOk<T>(data: T, status = 200): NextResponse {
  return NextResponse.json(data, {
    status,
    headers: {
      "Cache-Control": "no-store, no-cache, must-revalidate",
    },
  });
}

export function jsonError(message: string, status = 400, extra?: Record<string, unknown>): NextResponse {
  return NextResponse.json(
    {
      error: message,
      ...(extra || {}),
    },
    {
      status,
      headers: {
        "Cache-Control": "no-store, no-cache, must-revalidate",
      },
    }
  );
}

export async function parseSafeJson<T = unknown>(request: Request): Promise<{ ok: true; data: T } | { ok: false; error: string }> {
  try {
    const body = await request.json();
    if (containsNoSqlOperators(body)) {
      return { ok: false, error: "Request contains disallowed operator keys" };
    }
    return { ok: true, data: body as T };
  } catch {
    return { ok: false, error: "Invalid JSON request body" };
  }
}

export interface AuthenticatedAdmin {
  adminId: string;
  username: string;
  role: string;
}

/**
 * Validates the HTTP-only admin session cookie AND enforces CSRF double-submit protection
 * on all state-changing HTTP methods (POST, PATCH, PUT, DELETE).
 */
export async function requireAdmin(
  request: Request
): Promise<{ ok: true; admin: AuthenticatedAdmin } | { ok: false; response: NextResponse }> {
  const { SESSION_SECRET } = getEnv();
  if (!SESSION_SECRET) {
    return { ok: false, response: jsonError("Server session secret is not configured", 500) };
  }

  const cookies = parseCookies(request.headers.get("cookie"));
  const sessionToken = cookies[ADMIN_SESSION_COOKIE];

  if (!sessionToken) {
    return { ok: false, response: jsonError("Authentication required", 401) };
  }

  const payload: SignedTokenPayload | null = await verifyToken(sessionToken, SESSION_SECRET);
  if (!payload || !payload.sub) {
    return { ok: false, response: jsonError("Session expired or invalid", 401) };
  }

  // CSRF check for mutating requests
  const method = request.method.toUpperCase();
  if (method !== "GET" && method !== "HEAD" && method !== "OPTIONS") {
    const csrfCookie = cookies[CSRF_TOKEN_COOKIE];
    const csrfHeader = request.headers.get("x-csrf-token");

    if (!csrfCookie || !csrfHeader || !timingSafeStringEqual(csrfCookie, csrfHeader)) {
      return { ok: false, response: jsonError("Invalid or missing CSRF token", 403) };
    }

    // Verify Origin header if supplied by browser
    const origin = request.headers.get("origin");
    const host = request.headers.get("host");
    if (origin && host) {
      try {
        const originHost = new URL(origin).host;
        if (originHost !== host) {
          return { ok: false, response: jsonError("Cross-origin request blocked", 403) };
        }
      } catch {
        return { ok: false, response: jsonError("Invalid Origin header", 403) };
      }
    }
  }

  return {
    ok: true,
    admin: {
      adminId: payload.sub,
      username: String(payload.username || "admin"),
      role: String(payload.role || "admin"),
    },
  };
}

// In-memory fallback map if MongoDB is temporarily unreachable during rate limit check
const memoryRateLimits = new Map<string, { count: number; expiresAt: number }>();

export async function checkRateLimit(
  bucketKey: string,
  maxAttempts: number,
  windowSeconds: number
): Promise<{ allowed: boolean; remaining: number; retryAfterSeconds: number }> {
  const now = Date.now();
  const windowMs = windowSeconds * 1000;

  try {
    const db = await getDb();
    const col = db.collection("rate_limits");

    // Clean expired entry if present
    await col.deleteOne({ key: bucketKey, expiresAt: { $lte: new Date(now) } });

    const updated = await col.findOneAndUpdate(
      { key: bucketKey },
      {
        $inc: { count: 1 },
        $setOnInsert: { expiresAt: new Date(now + windowMs) },
      },
      { upsert: true, returnDocument: "after" }
    );

    const count = updated?.count ?? 1;
    const expMs = updated?.expiresAt ? new Date(updated.expiresAt).getTime() : now + windowMs;
    const retryAfterSeconds = Math.max(1, Math.ceil((expMs - now) / 1000));

    if (count > maxAttempts) {
      return { allowed: false, remaining: 0, retryAfterSeconds };
    }

    return { allowed: true, remaining: Math.max(0, maxAttempts - count), retryAfterSeconds };
  } catch {
    // Graceful fallback to isolate memory
    const existing = memoryRateLimits.get(bucketKey);
    if (!existing || existing.expiresAt <= now) {
      memoryRateLimits.set(bucketKey, { count: 1, expiresAt: now + windowMs });
      return { allowed: true, remaining: maxAttempts - 1, retryAfterSeconds: windowSeconds };
    }
    existing.count += 1;
    const retryAfterSeconds = Math.max(1, Math.ceil((existing.expiresAt - now) / 1000));
    if (existing.count > maxAttempts) {
      return { allowed: false, remaining: 0, retryAfterSeconds };
    }
    return { allowed: true, remaining: Math.max(0, maxAttempts - existing.count), retryAfterSeconds };
  }
}

export function attachAdminSessionCookies(
  response: NextResponse,
  sessionToken: string,
  csrfToken: string
): NextResponse {
  const isProd = getEnv().NODE_ENV === "production";

  response.cookies.set(ADMIN_SESSION_COOKIE, sessionToken, {
    httpOnly: true,
    secure: isProd,
    sameSite: "lax",
    path: "/",
    maxAge: ADMIN_SESSION_TTL_SECONDS,
  });

  // Readable by same-origin frontend JS so it can send X-CSRF-Token header
  response.cookies.set(CSRF_TOKEN_COOKIE, csrfToken, {
    httpOnly: false,
    secure: isProd,
    sameSite: "lax",
    path: "/",
    maxAge: ADMIN_SESSION_TTL_SECONDS,
  });

  return response;
}

export function clearAdminSessionCookies(response: NextResponse): NextResponse {
  const isProd = getEnv().NODE_ENV === "production";
  response.cookies.set(ADMIN_SESSION_COOKIE, "", {
    httpOnly: true,
    secure: isProd,
    sameSite: "lax",
    path: "/",
    maxAge: 0,
  });
  response.cookies.set(CSRF_TOKEN_COOKIE, "", {
    httpOnly: false,
    secure: isProd,
    sameSite: "lax",
    path: "/",
    maxAge: 0,
  });
  return response;
}
