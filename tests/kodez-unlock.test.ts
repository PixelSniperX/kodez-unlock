import { describe, it, expect, beforeEach, vi } from "vitest";
import { ObjectId, type Db } from "mongodb";
import { setTestDb } from "@/lib/mongodb";
import { hashPassword, verifyPassword } from "@/lib/crypto";
import { linkCreateSchema, safeHttpUrlSchema } from "@/lib/validation";
import { createInitialAdmin, findAdminByIdentifier } from "@/models/admin.model";
import { createAd, deleteAdSafely, updateAd } from "@/models/ad.model";
import { createLink, getLinkDocBySlug, resolveEffectiveAdForLink, updateLink } from "@/models/link.model";
import { startOrResumeUnlockSession, verifyAndCompleteUnlockSession } from "@/models/session.model";

/**
 * Lightweight in-memory MongoDB Collection adapter for deterministic test execution.
 */
function createMemoryDb(): Db {
  const store = new Map<string, Record<string, unknown>[]>();
  const getCol = (name: string) => {
    if (!store.has(name)) store.set(name, []);
    return store.get(name)!;
  };

  const matches = (doc: Record<string, unknown>, filter: Record<string, unknown>): boolean => {
    for (const [k, v] of Object.entries(filter)) {
      if (k === "$or" && Array.isArray(v)) {
        if (!v.some((sub) => matches(doc, sub as Record<string, unknown>))) return false;
        continue;
      }
      const dv = doc[k];
      if (v && typeof v === "object" && !(v instanceof ObjectId) && !(v instanceof Date)) {
        const op = v as Record<string, unknown>;
        if ("$ne" in op && String(dv) === String(op.$ne)) return false;
        if ("$gt" in op && !(new Date(dv as Date).getTime() > new Date(op.$gt as Date).getTime())) return false;
        if ("$lte" in op && !(new Date(dv as Date).getTime() <= new Date(op.$lte as Date).getTime())) return false;
        if ("$in" in op && Array.isArray(op.$in) && !op.$in.map(String).includes(String(dv))) return false;
      } else if (String(dv) !== String(v)) {
        return false;
      }
    }
    return true;
  };

  return {
    collection(name: string) {
      const rows = getCol(name);
      return {
        countDocuments: async (filter = {}) => rows.filter((r) => matches(r, filter)).length,
        findOne: async (filter = {}) => rows.find((r) => matches(r, filter)) || null,
        find: (filter = {}) => {
          let filtered = rows.filter((r) => matches(r, filter));
          return {
            sort: () => ({
              skip: (n: number) => ({
                limit: (l: number) => ({ toArray: async () => filtered.slice(n, n + l) }),
              }),
              toArray: async () => filtered,
            }),
            toArray: async () => filtered,
          };
        },
        insertOne: async (doc: Record<string, unknown>) => {
          const id = doc._id || new ObjectId();
          const copy = { ...doc, _id: id };
          rows.push(copy);
          return { insertedId: id };
        },
        updateOne: async (filter: Record<string, unknown>, update: { $set?: Record<string, unknown> }) => {
          const item = rows.find((r) => matches(r, filter));
          if (item && update.$set) Object.assign(item, update.$set);
          return { modifiedCount: item ? 1 : 0 };
        },
        updateMany: async (filter: Record<string, unknown>, update: { $set?: Record<string, unknown> }) => {
          let count = 0;
          for (const item of rows) {
            if (matches(item, filter) && update.$set) {
              Object.assign(item, update.$set);
              count++;
            }
          }
          return { modifiedCount: count };
        },
        findOneAndUpdate: async (
          filter: Record<string, unknown>,
          update: { $set?: Record<string, unknown> }
        ) => {
          const item = rows.find((r) => matches(r, filter));
          if (!item) return null;
          if (update.$set) Object.assign(item, update.$set);
          return item;
        },
        deleteOne: async (filter: Record<string, unknown>) => {
          const idx = rows.findIndex((r) => matches(r, filter));
          if (idx >= 0) {
            rows.splice(idx, 1);
            return { deletedCount: 1 };
          }
          return { deletedCount: 0 };
        },
        deleteMany: async (filter: Record<string, unknown>) => {
          const before = rows.length;
          const remaining = rows.filter((r) => !matches(r, filter));
          store.set(name, remaining);
          return { deletedCount: before - remaining.length };
        },
        aggregate: () => ({ toArray: async () => [] }),
        createIndex: async () => "ok",
      };
    },
    command: async () => ({ ok: 1 }),
  } as unknown as Db;
}

describe("KODEZ UNLOCK Core Security & Business Logic", () => {
  beforeEach(() => {
    setTestDb(createMemoryDb());
    vi.useRealTimers();
  });

  it("hashes and verifies passwords with Web Crypto PBKDF2-SHA512", async () => {
    const hash = await hashPassword("StrongPass123");
    expect(hash.startsWith("pbkdf2_sha512$100000$")).toBe(true);
    expect(await verifyPassword("StrongPass123", hash)).toBe(true);
    expect(await verifyPassword("WrongPassword", hash)).toBe(false);
  });

  it("initializes only a single first administrator and blocks duplicate setup", async () => {
    const admin = await createInitialAdmin({
      username: "admin",
      email: "admin@kodez.io",
      password: "Password123",
    });
    expect(admin.username).toBe("admin");

    const found = await findAdminByIdentifier("admin@kodez.io");
    expect(found?.email).toBe("admin@kodez.io");

    await expect(
      createInitialAdmin({ username: "hacker", email: "h@kodez.io", password: "Password123" })
    ).rejects.toThrow("INITIAL_ADMIN_EXISTS");
  });

  it("propagates advertisement URL edits to referencing links and prevents unsafe deletion", async () => {
    const ad1 = await createAd({ name: "Ad Network 01", url: "https://ads.example.com/v1", status: "active" });
    const ad2 = await createAd({ name: "Ad Network 02", url: "https://ads.example.com/v2", status: "active" });

    const link = await createLink({
      title: "Telegram VIP",
      adId: ad1.id,
      destinationUrl: "https://t.me/kodez_vip",
      slug: "vip-access",
      timerDuration: 30,
      status: "active",
    });

    // Updating Ad 1 URL immediately updates effective ad resolved for link
    await updateAd(ad1.id, { url: "https://ads.example.com/updated-offer" });
    const linkDoc = await getLinkDocBySlug("vip-access");
    const effectiveAd = await resolveEffectiveAdForLink(linkDoc!);
    expect(effectiveAd?.url).toBe("https://ads.example.com/updated-offer");

    // Raw deletion blocked while referenced by link
    const blocked = await deleteAdSafely(ad1.id);
    expect(blocked.ok).toBe(false);

    // Safe deletion with reassignment succeeds
    const reassigned = await deleteAdSafely(ad1.id, ad2.id);
    expect(reassigned.ok).toBe(true);
    const updatedLinkDoc = await getLinkDocBySlug("vip-access");
    expect(updatedLinkDoc?.adId.toString()).toBe(ad2.id);
    void link;
  });

  it("rejects duplicate slugs and unsafe non-HTTP(S) destination URLs", async () => {
    expect(safeHttpUrlSchema.safeParse("javascript:alert(1)").success).toBe(false);
    expect(safeHttpUrlSchema.safeParse("https://t.me/channel").success).toBe(true);

    const ad = await createAd({ name: "Primary Ad", url: "https://ads.example.com", status: "active" });
    await createLink({
      title: "First Link",
      adId: ad.id,
      destinationUrl: "https://example.com/file",
      slug: "my-slug",
      timerDuration: 30,
      status: "active",
    });

    await expect(
      createLink({
        title: "Duplicate Link",
        adId: ad.id,
        destinationUrl: "https://example.com/file2",
        slug: "my-slug",
        timerDuration: 30,
        status: "active",
      })
    ).rejects.toThrow("DUPLICATE_SLUG");

    expect(linkCreateSchema.safeParse({ title: "Bad", adId: ad.id, destinationUrl: "data:text/html,hi" }).success).toBe(
      false
    );
  });

  it("enforces the 30-second countdown server-side, prevents timer resets, and blocks premature access", async () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-06-01T12:00:00.000Z"));

    const ad = await createAd({ name: "Ad 1", url: "https://ads.example.com", status: "active" });
    const link = await createLink({
      title: "Protected Video",
      adId: ad.id,
      destinationUrl: "https://video.example.com/watch",
      slug: "vid30",
      timerDuration: 30,
      status: "active",
    });
    const linkDoc = await getLinkDocBySlug(link.slug);

    // 1. Visitor clicks Unlock Content
    const started = await startOrResumeUnlockSession({
      linkId: linkDoc!._id!,
      timerDuration: 30,
    });
    expect(started.createdNew).toBe(true);
    expect(started.state.isReady).toBe(false);

    // 2. Advance 10 seconds -> duplicate click must NOT reset timer
    vi.advanceTimersByTime(10_000);
    const resumed = await startOrResumeUnlockSession({
      linkId: linkDoc!._id!,
      timerDuration: 30,
      existingRawToken: started.rawToken,
    });
    expect(resumed.createdNew).toBe(false);
    expect(resumed.state.remainingSeconds).toBe(20);

    // 3. Premature access attempt at 10s -> rejected
    const earlyAccess = await verifyAndCompleteUnlockSession({
      linkId: linkDoc!._id!,
      timerDuration: 30,
      rawToken: started.rawToken,
    });
    expect(earlyAccess.ok).toBe(false);

    // 4. Advance remaining 20 seconds -> access succeeds
    vi.advanceTimersByTime(20_000);
    const validAccess = await verifyAndCompleteUnlockSession({
      linkId: linkDoc!._id!,
      timerDuration: 30,
      rawToken: started.rawToken,
    });
    expect(validAccess.ok).toBe(true);

    // 5. Advance past session expiration -> expired session rejected
    vi.advanceTimersByTime(1_000_000);
    const expiredAccess = await verifyAndCompleteUnlockSession({
      linkId: linkDoc!._id!,
      timerDuration: 30,
      rawToken: started.rawToken,
    });
    expect(expiredAccess.ok).toBe(false);

    // 6. Disabling link marks status disabled
    const disabled = await updateLink(link.id, { status: "disabled" });
    expect(disabled?.status).toBe("disabled");
  });
});
