import { ObjectId } from "mongodb";
import { getDb } from "@/lib/mongodb";
import type { AdDocument, AdDTO, RecordStatus } from "@/types";

export function toAdDTO(doc: AdDocument, linkCount = 0): AdDTO {
  return {
    id: doc._id!.toString(),
    name: doc.name,
    url: doc.url,
    status: doc.status,
    isDefault: Boolean(doc.isDefault),
    linkCount,
    createdAt: doc.createdAt.toISOString(),
    updatedAt: doc.updatedAt.toISOString(),
  };
}

export async function listAds(search?: string): Promise<AdDTO[]> {
  const db = await getDb();
  const filter: Record<string, unknown> = {};
  if (search && search.trim()) {
    const escaped = search.trim().replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    filter.$or = [
      { name: { $regex: escaped, $options: "i" } },
      { url: { $regex: escaped, $options: "i" } },
    ];
  }

  const [ads, linkCounts] = await Promise.all([
    db
      .collection<AdDocument>("ads")
      .find(filter)
      .sort({ isDefault: -1, createdAt: -1 })
      .toArray(),
    db
      .collection("links")
      .aggregate<{ _id: ObjectId; count: number }>([
        { $group: { _id: "$adId", count: { $sum: 1 } } },
      ])
      .toArray(),
  ]);

  const countMap = new Map<string, number>();
  for (const row of linkCounts) {
    if (row._id) {
      countMap.set(row._id.toString(), row.count);
    }
  }

  return ads.map((ad) => toAdDTO(ad, countMap.get(ad._id!.toString()) || 0));
}

export async function getAdById(id: string): Promise<AdDocument | null> {
  if (!ObjectId.isValid(id)) return null;
  const db = await getDb();
  return db.collection<AdDocument>("ads").findOne({ _id: new ObjectId(id) });
}

export async function getFallbackActiveAd(): Promise<AdDocument | null> {
  const db = await getDb();
  const col = db.collection<AdDocument>("ads");
  const defaultAd = await col.findOne({ isDefault: true, status: "active" });
  if (defaultAd) return defaultAd;
  return col.findOne({ status: "active" }, { sort: { createdAt: -1 } });
}

export async function createAd(input: {
  name: string;
  url: string;
  status: RecordStatus;
  isDefault?: boolean;
}): Promise<AdDTO> {
  const db = await getDb();
  const col = db.collection<AdDocument>("ads");
  const totalAds = await col.countDocuments();
  const shouldBeDefault = Boolean(input.isDefault) || totalAds === 0;

  if (shouldBeDefault) {
    await col.updateMany({ isDefault: true }, { $set: { isDefault: false } });
  }

  const now = new Date();
  const doc: AdDocument = {
    name: input.name,
    url: input.url,
    status: input.status,
    isDefault: shouldBeDefault,
    createdAt: now,
    updatedAt: now,
  };

  const res = await col.insertOne(doc);
  doc._id = res.insertedId;
  return toAdDTO(doc, 0);
}

export async function updateAd(
  id: string,
  updates: {
    name?: string;
    url?: string;
    status?: RecordStatus;
    isDefault?: boolean;
  }
): Promise<AdDTO | null> {
  if (!ObjectId.isValid(id)) return null;
  const db = await getDb();
  const col = db.collection<AdDocument>("ads");
  const objId = new ObjectId(id);

  const existing = await col.findOne({ _id: objId });
  if (!existing) return null;

  if (updates.isDefault === true) {
    await col.updateMany({ _id: { $ne: objId }, isDefault: true }, { $set: { isDefault: false } });
  }

  const patch: Partial<AdDocument> = {
    updatedAt: new Date(),
  };
  if (updates.name !== undefined) patch.name = updates.name;
  if (updates.url !== undefined) patch.url = updates.url;
  if (updates.status !== undefined) patch.status = updates.status;
  if (updates.isDefault !== undefined) patch.isDefault = updates.isDefault;

  const updated = await col.findOneAndUpdate(
    { _id: objId },
    { $set: patch },
    { returnDocument: "after" }
  );

  if (!updated) return null;
  const linkCount = await db.collection("links").countDocuments({ adId: objId });
  return toAdDTO(updated, linkCount);
}

export async function deleteAdSafely(
  id: string,
  reassignToAdId?: string
): Promise<
  | { ok: true; reassignedCount: number }
  | { ok: false; code: "NOT_FOUND" | "IN_USE" | "INVALID_REASSIGN"; message: string; inUseCount?: number }
> {
  if (!ObjectId.isValid(id)) {
    return { ok: false, code: "NOT_FOUND", message: "Advertisement not found" };
  }

  const db = await getDb();
  const adsCol = db.collection<AdDocument>("ads");
  const linksCol = db.collection("links");
  const objId = new ObjectId(id);

  const targetAd = await adsCol.findOne({ _id: objId });
  if (!targetAd) {
    return { ok: false, code: "NOT_FOUND", message: "Advertisement not found" };
  }

  const inUseCount = await linksCol.countDocuments({ adId: objId });

  if (inUseCount > 0) {
    if (!reassignToAdId) {
      return {
        ok: false,
        code: "IN_USE",
        message: `This advertisement is currently assigned to ${inUseCount} unlock link(s). Reassign those links before deleting.`,
        inUseCount,
      };
    }

    if (!ObjectId.isValid(reassignToAdId) || reassignToAdId === id) {
      return {
        ok: false,
        code: "INVALID_REASSIGN",
        message: "Select a valid different advertisement to reassign existing links.",
      };
    }

    const replacementAd = await adsCol.findOne({ _id: new ObjectId(reassignToAdId) });
    if (!replacementAd) {
      return {
        ok: false,
        code: "INVALID_REASSIGN",
        message: "Replacement advertisement was not found.",
      };
    }

    await linksCol.updateMany(
      { adId: objId },
      { $set: { adId: replacementAd._id, updatedAt: new Date() } }
    );
  }

  await adsCol.deleteOne({ _id: objId });

  // Promote another active ad to default if the deleted ad was default
  if (targetAd.isDefault) {
    const nextAd = await adsCol.findOne({ status: "active" }, { sort: { createdAt: -1 } });
    if (nextAd?._id) {
      await adsCol.updateOne({ _id: nextAd._id }, { $set: { isDefault: true } });
    }
  }

  return { ok: true, reassignedCount: inUseCount };
}
