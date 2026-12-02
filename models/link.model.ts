import { ObjectId } from "mongodb";
import { getDb } from "@/lib/mongodb";
import { generateRandomSlug } from "@/lib/utils";
import { getAdById, getFallbackActiveAd } from "./ad.model";
import type { AdDocument, LinkDocument, LinkDTO, RecordStatus } from "@/types";

export async function hydrateLinks(docs: LinkDocument[]): Promise<LinkDTO[]> {
  if (docs.length === 0) return [];
  const db = await getDb();

  const adIds = Array.from(new Set(docs.map((d) => d.adId.toString()))).map((id) => new ObjectId(id));
  const linkIds = docs.map((d) => d._id!);

  const [ads, analyticsAgg] = await Promise.all([
    db.collection<AdDocument>("ads").find({ _id: { $in: adIds } }).toArray(),
    db
      .collection("analytics")
      .aggregate<{ _id: { linkId: ObjectId; eventType: string }; count: number }>([
        { $match: { linkId: { $in: linkIds } } },
        { $group: { _id: { linkId: "$linkId", eventType: "$eventType" }, count: { $sum: 1 } } },
      ])
      .toArray(),
  ]);

  const adMap = new Map<string, AdDocument>();
  for (const ad of ads) {
    adMap.set(ad._id!.toString(), ad);
  }

  const statsMap = new Map<string, { pageViews: number; unlockClicks: number; contentAccesses: number }>();
  for (const row of analyticsAgg) {
    const lid = row._id.linkId.toString();
    const cur = statsMap.get(lid) || { pageViews: 0, unlockClicks: 0, contentAccesses: 0 };
    if (row._id.eventType === "page_view") cur.pageViews = row.count;
    if (row._id.eventType === "unlock_click") cur.unlockClicks = row.count;
    if (row._id.eventType === "content_access") cur.contentAccesses = row.count;
    statsMap.set(lid, cur);
  }

  return docs.map((doc) => {
    const ad = adMap.get(doc.adId.toString());
    const stats = statsMap.get(doc._id!.toString()) || {
      pageViews: 0,
      unlockClicks: 0,
      contentAccesses: 0,
    };

    return {
      id: doc._id!.toString(),
      title: doc.title,
      slug: doc.slug,
      adId: doc.adId.toString(),
      adName: ad ? ad.name : "Unassigned / Removed Ad",
      adStatus: ad ? ad.status : "missing",
      destinationUrl: doc.destinationUrl,
      timerDuration: doc.timerDuration,
      status: doc.status,
      unlockClicks: stats.unlockClicks,
      contentAccesses: stats.contentAccesses,
      pageViews: stats.pageViews,
      createdAt: doc.createdAt.toISOString(),
      updatedAt: doc.updatedAt.toISOString(),
    };
  });
}

export async function listLinks(options: {
  search?: string;
  status?: "all" | RecordStatus;
  sort?: "newest" | "oldest" | "title";
  page?: number;
  limit?: number;
}): Promise<{ items: LinkDTO[]; total: number; page: number; totalPages: number }> {
  const db = await getDb();
  const col = db.collection<LinkDocument>("links");

  const filter: Record<string, unknown> = {};
  if (options.status && options.status !== "all") {
    filter.status = options.status;
  }
  if (options.search && options.search.trim()) {
    const escaped = options.search.trim().replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    filter.$or = [
      { title: { $regex: escaped, $options: "i" } },
      { slug: { $regex: escaped, $options: "i" } },
      { destinationUrl: { $regex: escaped, $options: "i" } },
    ];
  }

  const sortSpec: Record<string, 1 | -1> =
    options.sort === "oldest"
      ? { createdAt: 1 }
      : options.sort === "title"
        ? { title: 1 }
        : { createdAt: -1 };

  const page = Math.max(1, options.page || 1);
  const limit = Math.min(100, Math.max(1, options.limit || 15));
  const skip = (page - 1) * limit;

  const [total, docs] = await Promise.all([
    col.countDocuments(filter),
    col.find(filter).sort(sortSpec).skip(skip).limit(limit).toArray(),
  ]);

  const items = await hydrateLinks(docs);
  return {
    items,
    total,
    page,
    totalPages: Math.max(1, Math.ceil(total / limit)),
  };
}

export async function getLinkById(id: string): Promise<LinkDTO | null> {
  if (!ObjectId.isValid(id)) return null;
  const db = await getDb();
  const doc = await db.collection<LinkDocument>("links").findOne({ _id: new ObjectId(id) });
  if (!doc) return null;
  const [hydrated] = await hydrateLinks([doc]);
  return hydrated || null;
}

export async function getLinkDocBySlug(slug: string): Promise<LinkDocument | null> {
  const db = await getDb();
  return db.collection<LinkDocument>("links").findOne({ slug: slug.trim().toLowerCase() });
}

/**
 * Resolves the active advertisement URL for a link safely:
 * 1. Uses the link's assigned ad if it exists and is active.
 * 2. If the assigned ad was disabled or removed, falls back to the default active ad so visitors are never stranded.
 */
export async function resolveEffectiveAdForLink(link: LinkDocument): Promise<AdDocument | null> {
  const db = await getDb();
  const assignedAd = await db.collection<AdDocument>("ads").findOne({ _id: link.adId });
  if (assignedAd && assignedAd.status === "active") {
    return assignedAd;
  }
  return getFallbackActiveAd();
}

export async function createLink(input: {
  title: string;
  adId: string;
  destinationUrl: string;
  slug?: string;
  timerDuration: number;
  status: RecordStatus;
}): Promise<LinkDTO> {
  const ad = await getAdById(input.adId);
  if (!ad) {
    throw new Error("INVALID_AD");
  }

  const db = await getDb();
  const col = db.collection<LinkDocument>("links");

  let finalSlug = input.slug?.trim().toLowerCase();
  if (finalSlug) {
    const existing = await col.findOne({ slug: finalSlug });
    if (existing) {
      throw new Error("DUPLICATE_SLUG");
    }
  } else {
    let unique = false;
    for (let attempt = 0; attempt < 8; attempt++) {
      const candidate = generateRandomSlug(7);
      const exists = await col.findOne({ slug: candidate });
      if (!exists) {
        finalSlug = candidate;
        unique = true;
        break;
      }
    }
    if (!unique || !finalSlug) {
      throw new Error("SLUG_GENERATION_FAILED");
    }
  }

  const now = new Date();
  const doc: LinkDocument = {
    title: input.title,
    slug: finalSlug,
    adId: new ObjectId(input.adId),
    destinationUrl: input.destinationUrl,
    timerDuration: input.timerDuration,
    status: input.status,
    createdAt: now,
    updatedAt: now,
  };

  const res = await col.insertOne(doc);
  doc._id = res.insertedId;
  const [hydrated] = await hydrateLinks([doc]);
  return hydrated;
}

export async function updateLink(
  id: string,
  updates: {
    title?: string;
    adId?: string;
    destinationUrl?: string;
    slug?: string;
    timerDuration?: number;
    status?: RecordStatus;
  }
): Promise<LinkDTO | null> {
  if (!ObjectId.isValid(id)) return null;
  const db = await getDb();
  const col = db.collection<LinkDocument>("links");
  const objId = new ObjectId(id);

  const existing = await col.findOne({ _id: objId });
  if (!existing) return null;

  const patch: Partial<LinkDocument> = {
    updatedAt: new Date(),
  };

  if (updates.title !== undefined) patch.title = updates.title;
  if (updates.destinationUrl !== undefined) patch.destinationUrl = updates.destinationUrl;
  if (updates.timerDuration !== undefined) patch.timerDuration = updates.timerDuration;
  if (updates.status !== undefined) patch.status = updates.status;

  if (updates.adId !== undefined) {
    const ad = await getAdById(updates.adId);
    if (!ad) throw new Error("INVALID_AD");
    patch.adId = new ObjectId(updates.adId);
  }

  if (updates.slug !== undefined) {
    const normalizedSlug = updates.slug.trim().toLowerCase();
    const conflict = await col.findOne({ slug: normalizedSlug, _id: { $ne: objId } });
    if (conflict) throw new Error("DUPLICATE_SLUG");
    patch.slug = normalizedSlug;
  }

  const updated = await col.findOneAndUpdate(
    { _id: objId },
    { $set: patch },
    { returnDocument: "after" }
  );
  if (!updated) return null;
  const [hydrated] = await hydrateLinks([updated]);
  return hydrated;
}

export async function deleteLink(id: string): Promise<boolean> {
  if (!ObjectId.isValid(id)) return false;
  const db = await getDb();
  const objId = new ObjectId(id);

  // Strictly deletes the link and its transient sessions; never modifies the referenced advertisement
  const res = await db.collection<LinkDocument>("links").deleteOne({ _id: objId });
  if (res.deletedCount > 0) {
    await db.collection("unlock_sessions").deleteMany({ linkId: objId });
    return true;
  }
  return false;
}
