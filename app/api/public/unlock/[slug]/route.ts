import { getEnv } from "@/lib/env";
import {
  checkRateLimit,
  getUnlockCookieName,
  jsonError,
  jsonOk,
  parseCookies,
} from "@/lib/security";
import { slugSchema } from "@/lib/validation";
import { getLinkDocBySlug, resolveEffectiveAdForLink } from "@/models/link.model";
import { startOrResumeUnlockSession } from "@/models/session.model";
import { recordAnalyticsEvent } from "@/models/analytics.model";
import { getAnonymousVisitorId } from "@/lib/utils";

export async function POST(request: Request, context: { params: Promise<{ slug: string }> }) {
  const { slug } = await context.params;
  const parsedSlug = slugSchema.safeParse(slug);
  if (!parsedSlug.success) return jsonError("Invalid unlock link code.", 404);

  const visitorId = await getAnonymousVisitorId(request);
  const rate = await checkRateLimit(`unlock:${parsedSlug.data}:${visitorId}`, 25, 300);
  if (!rate.allowed) {
    return jsonError(`Too many unlock requests. Please wait ${rate.retryAfterSeconds}s.`, 429);
  }

  const link = await getLinkDocBySlug(parsedSlug.data);
  if (!link) return jsonError("Unlock link not found.", 404);
  if (link.status !== "active") return jsonError("This unlock link is currently disabled.", 410);

  const ad = await resolveEffectiveAdForLink(link);
  if (!ad) return jsonError("Sponsor campaign unavailable for this link.", 503);

  const cookies = parseCookies(request.headers.get("cookie"));
  const cookieName = getUnlockCookieName(link.slug);
  const existingToken = cookies[cookieName];

  const { state, rawToken, createdNew } = await startOrResumeUnlockSession({
    linkId: link._id!,
    timerDuration: link.timerDuration,
    existingRawToken: existingToken,
  });

  if (createdNew) {
    recordAnalyticsEvent({
      linkId: link._id!,
      eventType: "unlock_click",
      sessionId: state.sessionId,
    }).catch(() => {});
  }

  const response = jsonOk({
    adUrl: ad.url,
    sessionToken: rawToken,
    session: state,
    serverNow: new Date().toISOString(),
  });

  response.cookies.set(cookieName, rawToken, {
    httpOnly: true,
    secure: getEnv().NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    maxAge: link.timerDuration + 900,
  });

  return response;
}
