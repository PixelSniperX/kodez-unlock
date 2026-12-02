import {
  checkRateLimit,
  getUnlockCookieName,
  jsonError,
  jsonOk,
  parseCookies,
  parseSafeJson,
} from "@/lib/security";
import { accessRequestSchema, isValidHttpUrl, slugSchema } from "@/lib/validation";
import { getLinkDocBySlug } from "@/models/link.model";
import { verifyAndCompleteUnlockSession } from "@/models/session.model";
import { recordAnalyticsEvent } from "@/models/analytics.model";
import { getAnonymousVisitorId } from "@/lib/utils";

export async function POST(request: Request, context: { params: Promise<{ slug: string }> }) {
  const { slug } = await context.params;
  const parsedSlug = slugSchema.safeParse(slug);
  if (!parsedSlug.success) return jsonError("Invalid unlock link code.", 404);

  const visitorId = await getAnonymousVisitorId(request);
  const rate = await checkRateLimit(`access:${parsedSlug.data}:${visitorId}`, 30, 300);
  if (!rate.allowed) {
    return jsonError(`Too many access attempts. Please wait ${rate.retryAfterSeconds}s.`, 429);
  }

  const link = await getLinkDocBySlug(parsedSlug.data);
  if (!link) return jsonError("Unlock link not found.", 404);
  if (link.status !== "active") return jsonError("This unlock link is disabled.", 410);

  let bodyToken: string | undefined;
  const parsedBody = await parseSafeJson<{ sessionToken?: string }>(request);
  if (parsedBody.ok) {
    const validated = accessRequestSchema.safeParse(parsedBody.data);
    if (validated.success) bodyToken = validated.data.sessionToken;
  }

  const cookies = parseCookies(request.headers.get("cookie"));
  const cookieToken = cookies[getUnlockCookieName(link.slug)];
  const rawToken = bodyToken || cookieToken;

  const verification = await verifyAndCompleteUnlockSession({
    linkId: link._id!,
    timerDuration: link.timerDuration,
    rawToken,
  });

  if (!verification.ok) {
    const status = verification.code === "EXPIRED_SESSION" ? 410 : 403;
    return jsonError(verification.message, status, {
      code: verification.code,
      remainingSeconds: verification.remainingSeconds,
    });
  }

  // Strictly validate stored DB destination URL protocol
  if (!isValidHttpUrl(link.destinationUrl)) {
    return jsonError("Configured destination URL is invalid.", 500);
  }

  if (verification.firstCompletion) {
    await Promise.all([
      recordAnalyticsEvent({
        linkId: link._id!,
        eventType: "unlock_complete",
        sessionId: verification.sessionId,
      }),
      recordAnalyticsEvent({
        linkId: link._id!,
        eventType: "content_access",
        sessionId: verification.sessionId,
      }),
    ]);
  }

  // Only redirects to destinationUrl retrieved directly from MongoDB
  return jsonOk({
    destinationUrl: link.destinationUrl,
  });
}
