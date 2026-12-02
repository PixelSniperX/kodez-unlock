import { ObjectId } from "mongodb";
import { getDb } from "@/lib/mongodb";
import { generateSecureToken, sha256Hex } from "@/lib/crypto";
import type { UnlockSessionDocument } from "@/types";

const SESSION_GRACE_SECONDS = 900; // 15 minutes after countdown finishes before session expires

export interface UnlockSessionState {
  sessionId: string;
  startedAt: string;
  unlockAt: string;
  expiresAt: string;
  timerDuration: number;
  remainingSeconds: number;
  isReady: boolean;
  isCompleted: boolean;
}

function buildState(doc: UnlockSessionDocument, timerDuration: number, nowMs: number): UnlockSessionState {
  const startedMs = new Date(doc.startedAt).getTime();
  const unlockMs = startedMs + timerDuration * 1000;
  const remainingMs = Math.max(0, unlockMs - nowMs);

  return {
    sessionId: doc._id!.toString(),
    startedAt: new Date(startedMs).toISOString(),
    unlockAt: new Date(unlockMs).toISOString(),
    expiresAt: new Date(doc.expiresAt).toISOString(),
    timerDuration,
    remainingSeconds: Math.ceil(remainingMs / 1000),
    isReady: remainingMs <= 500,
    isCompleted: Boolean(doc.completedAt),
  };
}

/**
 * Inspects an existing visitor unlock token without creating a new session (used on page load/refresh).
 */
export async function inspectUnlockSession(
  linkId: ObjectId,
  timerDuration: number,
  rawToken?: string
): Promise<UnlockSessionState | null> {
  if (!rawToken || rawToken.length < 16) return null;

  const db = await getDb();
  const tokenHash = await sha256Hex(rawToken);
  const now = new Date();

  const doc = await db.collection<UnlockSessionDocument>("unlock_sessions").findOne({
    linkId,
    sessionTokenHash: tokenHash,
    expiresAt: { $gt: now },
  });

  if (!doc) return null;
  return buildState(doc, timerDuration, now.getTime());
}

/**
 * Starts a new server-tracked countdown session OR resumes an existing active one without resetting the clock.
 */
export async function startOrResumeUnlockSession(params: {
  linkId: ObjectId;
  timerDuration: number;
  existingRawToken?: string;
}): Promise<{ state: UnlockSessionState; rawToken: string; createdNew: boolean }> {
  const db = await getDb();
  const col = db.collection<UnlockSessionDocument>("unlock_sessions");
  const now = new Date();
  const nowMs = now.getTime();

  // Prevent multiple clicks from resetting or manipulating an active countdown
  if (params.existingRawToken && params.existingRawToken.length >= 16) {
    const existingHash = await sha256Hex(params.existingRawToken);
    const existingSession = await col.findOne({
      linkId: params.linkId,
      sessionTokenHash: existingHash,
      expiresAt: { $gt: now },
    });

    if (existingSession) {
      return {
        state: buildState(existingSession, params.timerDuration, nowMs),
        rawToken: params.existingRawToken,
        createdNew: false,
      };
    }
  }

  const rawToken = generateSecureToken(32);
  const sessionTokenHash = await sha256Hex(rawToken);
  const expiresAt = new Date(nowMs + (params.timerDuration + SESSION_GRACE_SECONDS) * 1000);

  const doc: UnlockSessionDocument = {
    linkId: params.linkId,
    sessionTokenHash,
    startedAt: now,
    expiresAt,
    completedAt: null,
    createdAt: now,
  };

  const res = await col.insertOne(doc);
  doc._id = res.insertedId;

  return {
    state: buildState(doc, params.timerDuration, nowMs),
    rawToken,
    createdNew: true,
  };
}

/**
 * Strictly validates on the server that:
 * 1. Session token matches a valid DB record for this link
 * 2. Session has not expired
 * 3. Full required timer duration has genuinely elapsed since startedAt
 */
export async function verifyAndCompleteUnlockSession(params: {
  linkId: ObjectId;
  timerDuration: number;
  rawToken?: string;
}): Promise<
  | { ok: true; sessionId: string; firstCompletion: boolean }
  | {
      ok: false;
      code: "MISSING_SESSION" | "EXPIRED_SESSION" | "TIMER_INCOMPLETE";
      message: string;
      remainingSeconds?: number;
    }
> {
  if (!params.rawToken || params.rawToken.length < 16) {
    return {
      ok: false,
      code: "MISSING_SESSION",
      message: "Unlock session not found. Please click Unlock Content first.",
    };
  }

  const db = await getDb();
  const col = db.collection<UnlockSessionDocument>("unlock_sessions");
  const tokenHash = await sha256Hex(params.rawToken);

  const session = await col.findOne({
    linkId: params.linkId,
    sessionTokenHash: tokenHash,
  });

  if (!session) {
    return {
      ok: false,
      code: "MISSING_SESSION",
      message: "Invalid or unknown unlock session. Please restart the unlock process.",
    };
  }

  const now = new Date();
  const nowMs = now.getTime();

  if (nowMs > new Date(session.expiresAt).getTime()) {
    return {
      ok: false,
      code: "EXPIRED_SESSION",
      message: "Your unlock session has expired. Please click Unlock Content again.",
    };
  }

  const startedMs = new Date(session.startedAt).getTime();
  const requiredMs = params.timerDuration * 1000;
  const elapsedMs = nowMs - startedMs;

  // Allow 500ms clock/network tolerance while strictly preventing timer bypass
  if (elapsedMs < requiredMs - 500) {
    const remainingSeconds = Math.max(1, Math.ceil((requiredMs - elapsedMs) / 1000));
    return {
      ok: false,
      code: "TIMER_INCOMPLETE",
      message: `Please wait ${remainingSeconds} more second(s) before accessing content.`,
      remainingSeconds,
    };
  }

  const firstCompletion = session.completedAt === null;
  if (firstCompletion) {
    await col.updateOne({ _id: session._id }, { $set: { completedAt: now } });
  }

  return {
    ok: true,
    sessionId: session._id!.toString(),
    firstCompletion,
  };
}
