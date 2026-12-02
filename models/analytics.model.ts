import { ObjectId } from "mongodb";
import { getDb } from "@/lib/mongodb";
import type {
  AnalyticsDocument,
  AnalyticsEventType,
  DailyMetric,
  DashboardStats,
  LinkDocument,
  LinkPerformance,
  RecentActivityItem,
  AdDocument,
} from "@/types";
import { hydrateLinks } from "./link.model";

export async function recordAnalyticsEvent(params: {
  linkId: ObjectId;
  eventType: AnalyticsEventType;
  sessionId: string;
}): Promise<void> {
  const db = await getDb();
  await db.collection<AnalyticsDocument>("analytics").insertOne({
    linkId: params.linkId,
    eventType: params.eventType,
    sessionId: params.sessionId,
    createdAt: new Date(),
  });
}

export async function getDashboardOverview() {
  const db = await getDb();

  const [
    totalLinks,
    activeLinks,
    disabledLinks,
    eventCounts,
    recentEvents,
    recentLinkDocs,
  ] = await Promise.all([
    db.collection("links").countDocuments(),
    db.collection("links").countDocuments({ status: "active" }),
    db.collection("links").countDocuments({ status: "disabled" }),
    db
      .collection("analytics")
      .aggregate<{ _id: AnalyticsEventType; count: number }>([
        { $group: { _id: "$eventType", count: { $sum: 1 } } },
      ])
      .toArray(),
    db
      .collection<AnalyticsDocument>("analytics")
      .find({})
      .sort({ createdAt: -1 })
      .limit(12)
      .toArray(),
    db
      .collection<LinkDocument>("links")
      .find({})
      .sort({ createdAt: -1 })
      .limit(6)
      .toArray(),
  ]);

  let totalPageViews = 0;
  let totalUnlockClicks = 0;
  let totalSuccessfulUnlocks = 0;
  let totalContentAccesses = 0;

  for (const row of eventCounts) {
    if (row._id === "page_view") totalPageViews = row.count;
    if (row._id === "unlock_click") totalUnlockClicks = row.count;
    if (row._id === "unlock_complete") totalSuccessfulUnlocks = row.count;
    if (row._id === "content_access") totalContentAccesses = row.count;
  }

  const conversionRate =
    totalUnlockClicks > 0
      ? Number(((totalContentAccesses / totalUnlockClicks) * 100).toFixed(1))
      : 0;

  const stats: DashboardStats = {
    totalLinks,
    activeLinks,
    disabledLinks,
    totalPageViews,
    totalUnlockClicks,
    totalSuccessfulUnlocks,
    totalContentAccesses,
    conversionRate,
  };

  // Join link info for recent activity
  const eventLinkIds = Array.from(new Set(recentEvents.map((e) => e.linkId.toString()))).map(
    (id) => new ObjectId(id)
  );
  const eventLinks =
    eventLinkIds.length > 0
      ? await db.collection<LinkDocument>("links").find({ _id: { $in: eventLinkIds } }).toArray()
      : [];
  const linkInfoMap = new Map<string, { title: string; slug: string }>();
  for (const l of eventLinks) {
    linkInfoMap.set(l._id!.toString(), { title: l.title, slug: l.slug });
  }

  const recentActivity: RecentActivityItem[] = recentEvents.map((ev) => {
    const info = linkInfoMap.get(ev.linkId.toString());
    return {
      id: ev._id!.toString(),
      linkId: ev.linkId.toString(),
      linkTitle: info?.title || "Deleted Link",
      linkSlug: info?.slug || "—",
      eventType: ev.eventType,
      createdAt: ev.createdAt.toISOString(),
    };
  });

  const recentLinks = await hydrateLinks(recentLinkDocs);

  return {
    stats,
    recentActivity,
    recentLinks,
  };
}

export async function getDetailedAnalytics(days = 14) {
  const db = await getDb();
  const sinceDate = days > 0 ? new Date(Date.now() - days * 24 * 60 * 60 * 1000) : null;
  const dateFilter = sinceDate ? { createdAt: { $gte: sinceDate } } : {};

  const [totalsAgg, dailyAgg, perLinkAgg, allLinks, allAds] = await Promise.all([
    db
      .collection("analytics")
      .aggregate<{ _id: AnalyticsEventType; count: number }>([
        { $match: dateFilter },
        { $group: { _id: "$eventType", count: { $sum: 1 } } },
      ])
      .toArray(),
    db
      .collection("analytics")
      .aggregate<{ _id: { day: string; eventType: AnalyticsEventType }; count: number }>([
        { $match: dateFilter },
        {
          $group: {
            _id: {
              day: { $dateToString: { format: "%Y-%m-%d", date: "$createdAt" } },
              eventType: "$eventType",
            },
            count: { $sum: 1 },
          },
        },
        { $sort: { "_id.day": 1 } },
      ])
      .toArray(),
    db
      .collection("analytics")
      .aggregate<{ _id: { linkId: ObjectId; eventType: AnalyticsEventType }; count: number }>([
        { $match: dateFilter },
        { $group: { _id: { linkId: "$linkId", eventType: "$eventType" }, count: { $sum: 1 } } },
      ])
      .toArray(),
    db.collection<LinkDocument>("links").find({}).sort({ createdAt: -1 }).toArray(),
    db.collection<AdDocument>("ads").find({}).toArray(),
  ]);

  let totalPageViews = 0;
  let totalUnlockClicks = 0;
  let totalSuccessfulUnlocks = 0;
  let totalContentAccesses = 0;

  for (const row of totalsAgg) {
    if (row._id === "page_view") totalPageViews = row.count;
    if (row._id === "unlock_click") totalUnlockClicks = row.count;
    if (row._id === "unlock_complete") totalSuccessfulUnlocks = row.count;
    if (row._id === "content_access") totalContentAccesses = row.count;
  }

  const conversionRate =
    totalUnlockClicks > 0
      ? Number(((totalContentAccesses / totalUnlockClicks) * 100).toFixed(1))
      : 0;

  const dailyMap = new Map<string, DailyMetric>();
  for (const row of dailyAgg) {
    const day = row._id.day;
    const entry = dailyMap.get(day) || {
      date: day,
      pageViews: 0,
      unlockClicks: 0,
      successfulUnlocks: 0,
      contentAccesses: 0,
    };
    if (row._id.eventType === "page_view") entry.pageViews = row.count;
    if (row._id.eventType === "unlock_click") entry.unlockClicks = row.count;
    if (row._id.eventType === "unlock_complete") entry.successfulUnlocks = row.count;
    if (row._id.eventType === "content_access") entry.contentAccesses = row.count;
    dailyMap.set(day, entry);
  }

  const adMap = new Map<string, string>();
  for (const ad of allAds) {
    adMap.set(ad._id!.toString(), ad.name);
  }

  const linkStatsMap = new Map<
    string,
    { pageViews: number; unlockClicks: number; successfulUnlocks: number; contentAccesses: number }
  >();
  for (const row of perLinkAgg) {
    const lid = row._id.linkId.toString();
    const entry = linkStatsMap.get(lid) || {
      pageViews: 0,
      unlockClicks: 0,
      successfulUnlocks: 0,
      contentAccesses: 0,
    };
    if (row._id.eventType === "page_view") entry.pageViews = row.count;
    if (row._id.eventType === "unlock_click") entry.unlockClicks = row.count;
    if (row._id.eventType === "unlock_complete") entry.successfulUnlocks = row.count;
    if (row._id.eventType === "content_access") entry.contentAccesses = row.count;
    linkStatsMap.set(lid, entry);
  }

  const linkPerformance: LinkPerformance[] = allLinks
    .map((link) => {
      const lid = link._id!.toString();
      const s = linkStatsMap.get(lid) || {
        pageViews: 0,
        unlockClicks: 0,
        successfulUnlocks: 0,
        contentAccesses: 0,
      };
      const cr =
        s.unlockClicks > 0 ? Number(((s.contentAccesses / s.unlockClicks) * 100).toFixed(1)) : 0;
      return {
        id: lid,
        title: link.title,
        slug: link.slug,
        status: link.status,
        adName: adMap.get(link.adId.toString()) || "Unassigned",
        pageViews: s.pageViews,
        unlockClicks: s.unlockClicks,
        successfulUnlocks: s.successfulUnlocks,
        contentAccesses: s.contentAccesses,
        conversionRate: cr,
      };
    })
    .sort((a, b) => b.unlockClicks - a.unlockClicks);

  return {
    summary: {
      totalPageViews,
      totalUnlockClicks,
      totalSuccessfulUnlocks,
      totalContentAccesses,
      conversionRate,
    },
    dailySeries: Array.from(dailyMap.values()),
    linkPerformance,
  };
}
