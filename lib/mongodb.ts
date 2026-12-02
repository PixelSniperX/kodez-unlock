import { MongoClient, type Db } from "mongodb";
import { getEnv, requireEnvKey } from "./env";

declare global {
  // eslint-disable-next-line no-var
  var __kodezMongoClientPromise: Promise<MongoClient> | undefined;
  // eslint-disable-next-line no-var
  var __kodezIndexesReady: boolean | undefined;
  // eslint-disable-next-line no-var
  var __kodezTestDb: Db | undefined;
}

/**
 * Allows injecting a mock/in-memory Db instance during automated unit & integration tests.
 */
export function setTestDb(db: Db | undefined): void {
  globalThis.__kodezTestDb = db;
  globalThis.__kodezIndexesReady = false;
}

async function createMongoClient(): Promise<MongoClient> {
  const uri = requireEnvKey("MONGODB_URI");

  const client = new MongoClient(uri, {
    // Tuned for Cloudflare Workers isolates + MongoDB Atlas M0 Free Cluster (500 max connections)
    maxPoolSize: 3,
    minPoolSize: 0,
    maxIdleTimeMS: 10_000,
    serverSelectionTimeoutMS: 6_000,
    connectTimeoutMS: 6_000,
    socketTimeoutMS: 15_000,
    retryWrites: true,
    retryReads: true,
  });

  await client.connect();
  return client;
}

export async function getDb(): Promise<Db> {
  if (globalThis.__kodezTestDb) {
    return globalThis.__kodezTestDb;
  }

  const { MONGODB_DB_NAME } = getEnv();

  if (!globalThis.__kodezMongoClientPromise) {
    globalThis.__kodezMongoClientPromise = createMongoClient().catch((err) => {
      globalThis.__kodezMongoClientPromise = undefined;
      throw err;
    });
  }

  try {
    const client = await globalThis.__kodezMongoClientPromise;
    const db = client.db(MONGODB_DB_NAME);

    if (!globalThis.__kodezIndexesReady) {
      globalThis.__kodezIndexesReady = true;
      ensureIndexes(db).catch(() => {
        globalThis.__kodezIndexesReady = false;
      });
    }

    return db;
  } catch (err) {
    // Reset stale promise if Worker isolate recycled a TCP socket
    globalThis.__kodezMongoClientPromise = undefined;
    throw err;
  }
}

export async function ensureIndexes(providedDb?: Db): Promise<void> {
  const db = providedDb || (await getDb());

  await Promise.all([
    // admins collection indexes
    db.collection("admins").createIndex({ username: 1 }, { unique: true, name: "idx_admins_username_unique" }),
    db.collection("admins").createIndex({ email: 1 }, { unique: true, name: "idx_admins_email_unique" }),

    // ads collection indexes
    db.collection("ads").createIndex({ status: 1, createdAt: -1 }, { name: "idx_ads_status_created" }),
    db.collection("ads").createIndex({ isDefault: 1 }, { name: "idx_ads_default" }),

    // links collection indexes
    db.collection("links").createIndex({ slug: 1 }, { unique: true, name: "idx_links_slug_unique" }),
    db.collection("links").createIndex({ adId: 1 }, { name: "idx_links_adId" }),
    db.collection("links").createIndex({ status: 1, createdAt: -1 }, { name: "idx_links_status_created" }),

    // unlock_sessions collection indexes + TTL auto-cleanup
    db.collection("unlock_sessions").createIndex(
      { sessionTokenHash: 1 },
      { unique: true, name: "idx_unlock_sessions_token_unique" }
    ),
    db.collection("unlock_sessions").createIndex(
      { linkId: 1, createdAt: -1 },
      { name: "idx_unlock_sessions_link_created" }
    ),
    db.collection("unlock_sessions").createIndex(
      { expiresAt: 1 },
      { expireAfterSeconds: 0, name: "idx_unlock_sessions_ttl" }
    ),

    // analytics collection indexes
    db.collection("analytics").createIndex(
      { linkId: 1, eventType: 1, createdAt: -1 },
      { name: "idx_analytics_link_event_created" }
    ),
    db.collection("analytics").createIndex(
      { eventType: 1, createdAt: -1 },
      { name: "idx_analytics_event_created" }
    ),
    db.collection("analytics").createIndex({ createdAt: -1 }, { name: "idx_analytics_created" }),

    // rate_limits TTL index
    db.collection("rate_limits").createIndex({ key: 1 }, { unique: true, name: "idx_rate_limits_key_unique" }),
    db.collection("rate_limits").createIndex(
      { expiresAt: 1 },
      { expireAfterSeconds: 0, name: "idx_rate_limits_ttl" }
    ),
  ]);
}

export async function pingDatabase(): Promise<{ ok: boolean; latencyMs: number; error?: string }> {
  const start = Date.now();
  try {
    const db = await getDb();
    await db.command({ ping: 1 });
    return { ok: true, latencyMs: Date.now() - start };
  } catch (err) {
    return {
      ok: false,
      latencyMs: Date.now() - start,
      error: err instanceof Error ? err.message : "Database connection failed",
    };
  }
}
