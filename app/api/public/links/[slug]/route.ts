import { getUnlockCookieName, jsonError, jsonOk, parseCookies } from "@/lib/security";
import { slugSchema } from "@/lib/validation";
import { getLinkDocBySlug, resolveEffectiveAdForLink } from "@/models/link.model";
import { inspectUnlockSession } from "@/models/session.model";
import { recordAnalyticsEvent } from "@/models/analytics.model";
import { getAnonymousVisitorId } from "@/lib/utils";

export async function GET(request: Request, context: { params: Promise<{ slug: string }> }) {
  const { slug } = await context.params;
  const parsedSlug = slugSchema.safeParse(slug);
  if (!parsedSlug.success) return jsonError("Invalid unlock link code.", 404);

  const link = await getLinkDocBySlug(parsedSlug.data);
  if (!link) return jsonError("This unlock link does not exist.", 404);

  if (link.status !== "active") {
    return jsonError("This unlock link has been disabled by the administrator.", 410, { disabled: true });
  }

  const ad = await resolveEffectiveAdForLink(link);
  if (!ad) {
    return jsonError("No active sponsor campaign is currently configured for this link.", 503);
  }

  const cookies = parseCookies(request.headers.get("cookie"));
  const cookieToken = cookies[getUnlockCookieName(link.slug)];
  const existingSession = await inspectUnlockSession(link._id!, link.timerDuration, cookieToken);

  // Record page view only if visitor is not mid-session refresh
  if (!existingSession) {
    const visitorId = await getAnonymousVisitorId(request);
    recordAnalyticsEvent({
      linkId: link._id!,
      eventType: "page_view",
      sessionId: visitorId,
    }).catch(() => {});
  }

  // Note: destinationUrl is NEVER exposed in public metadata prior to verified unlock completion
  return jsonOk({
    link: {
      slug: link.slug,
      title: link.title,
      timerDuration: link.timerDuration,
      adUrl: ad.url,
    },
    session: existingSession,
    serverNow: new Date().toISOString(),
  });
}
