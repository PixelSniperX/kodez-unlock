"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";
import {
  Lock,
  Unlock,
  ExternalLink,
  ArrowRight,
  CheckCircle2,
  AlertTriangle,
  Loader2,
  ShieldCheck,
} from "lucide-react";
import { BrandLogo } from "@/components/ui/BrandLogo";
import { formatCountdown } from "@/lib/utils";

interface LinkPayload {
  slug: string;
  title: string;
  timerDuration: number;
  adUrl: string;
}

interface SessionPayload {
  sessionId: string;
  startedAt: string;
  unlockAt: string;
  expiresAt: string;
  timerDuration: number;
  remainingSeconds: number;
  isReady: boolean;
  isCompleted: boolean;
}

export function UnlockGateway({ slug }: { slug: string }) {
  const [loading, setLoading] = useState(true);
  const [fatalError, setFatalError] = useState<string | null>(null);
  const [link, setLink] = useState<LinkPayload | null>(null);
  const [sessionToken, setSessionToken] = useState<string>("");
  const [unlockAtMs, setUnlockAtMs] = useState<number | null>(null);
  const [remainingSeconds, setRemainingSeconds] = useState<number>(30);
  const [progressPct, setProgressPct] = useState<number>(0);
  const [isUnlocked, setIsUnlocked] = useState<boolean>(false);
  const [popupBlocked, setPopupBlocked] = useState<boolean>(false);
  const [startingUnlock, setStartingUnlock] = useState<boolean>(false);
  const [accessing, setAccessing] = useState<boolean>(false);
  const [actionError, setActionError] = useState<string | null>(null);

  const clockOffsetRef = useRef<number>(0);

  const applyServerSession = useCallback(
    (sess: SessionPayload, duration: number, serverNowIso?: string) => {
      if (serverNowIso) {
        clockOffsetRef.current = new Date(serverNowIso).getTime() - Date.now();
      }
      const targetMs = new Date(sess.unlockAt).getTime();
      setUnlockAtMs(targetMs);

      const serverAlignedNow = Date.now() + clockOffsetRef.current;
      const remMs = Math.max(0, targetMs - serverAlignedNow);
      const totalMs = duration * 1000;

      setRemainingSeconds(Math.ceil(remMs / 1000));
      setProgressPct(Math.min(100, Math.max(0, ((totalMs - remMs) / totalMs) * 100)));
      setIsUnlocked(remMs <= 500 || sess.isReady);
    },
    []
  );

  // Hydrate link & resume existing refresh-safe countdown session
  useEffect(() => {
    let active = true;
    const savedToken =
      typeof window !== "undefined" ? sessionStorage.getItem(`ku_tok_${slug}`) || "" : "";
    if (savedToken) setSessionToken(savedToken);

    fetch(`/api/public/links/${encodeURIComponent(slug)}`, { cache: "no-store" })
      .then(async (res) => {
        const data = await res.json();
        if (!active) return;
        if (!res.ok) {
          setFatalError(data.error || "This unlock link is unavailable.");
          setLoading(false);
          return;
        }
        setLink(data.link);
        setRemainingSeconds(data.link.timerDuration);
        if (data.session) {
          applyServerSession(data.session, data.link.timerDuration, data.serverNow);
        }
        setLoading(false);
      })
      .catch(() => {
        if (active) {
          setFatalError("Network error while loading unlock gateway. Please refresh.");
          setLoading(false);
        }
      });

    return () => {
      active = false;
    };
  }, [slug, applyServerSession]);

  // Smooth countdown ticker
  useEffect(() => {
    if (!unlockAtMs || !link || isUnlocked) return;

    const tick = () => {
      const serverAlignedNow = Date.now() + clockOffsetRef.current;
      const remMs = Math.max(0, unlockAtMs - serverAlignedNow);
      const totalMs = link.timerDuration * 1000;
      const pct = Math.min(100, Math.max(0, ((totalMs - remMs) / totalMs) * 100));

      setRemainingSeconds(Math.ceil(remMs / 1000));
      setProgressPct(pct);

      if (remMs <= 0) {
        setIsUnlocked(true);
      }
    };

    tick();
    const timer = window.setInterval(tick, 200);
    return () => window.clearInterval(timer);
  }, [unlockAtMs, link, isUnlocked]);

  const handleUnlockClick = async () => {
    if (!link || startingUnlock) return;
    setActionError(null);
    setStartingUnlock(true);

    // Open sponsor URL synchronously within click gesture to minimize popup blockers
    const popup = window.open(link.adUrl, "_blank", "noopener,noreferrer");
    if (!popup || popup.closed || typeof popup.closed === "undefined") {
      setPopupBlocked(true);
    } else {
      setPopupBlocked(false);
    }

    try {
      const res = await fetch(`/api/public/unlock/${encodeURIComponent(slug)}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
      });
      const data = await res.json();
      if (!res.ok) {
        setActionError(data.error || "Could not start unlock verification.");
        setStartingUnlock(false);
        return;
      }

      if (data.sessionToken) {
        setSessionToken(data.sessionToken);
        sessionStorage.setItem(`ku_tok_${slug}`, data.sessionToken);
      }
      applyServerSession(data.session, link.timerDuration, data.serverNow);
    } catch {
      setActionError("Network error communicating with unlock server.");
    } finally {
      setStartingUnlock(false);
    }
  };

  const handleAccessClick = async () => {
    if (!link || !isUnlocked || accessing) return;
    setActionError(null);
    setAccessing(true);

    try {
      const res = await fetch(`/api/public/access/${encodeURIComponent(slug)}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ sessionToken }),
      });
      const data = await res.json();

      if (!res.ok) {
        if (typeof data.remainingSeconds === "number") {
          setIsUnlocked(false);
          setRemainingSeconds(data.remainingSeconds);
        }
        setActionError(data.error || "Unable to verify unlock completion.");
        setAccessing(false);
        return;
      }

      if (data.destinationUrl) {
        window.location.assign(data.destinationUrl);
      }
    } catch {
      setActionError("Connection error while redirecting to destination.");
      setAccessing(false);
    }
  };

  const countdownStarted = unlockAtMs !== null;

  return (
    <div className="min-h-screen flex flex-col justify-between bg-[#080F20] text-white px-4 py-8">
      {/* HEADER */}
      <header className="w-full max-w-xl mx-auto flex items-center justify-between">
        <BrandLogo />
        <span className="inline-flex items-center gap-1.5 rounded-full border border-[#1E3256] bg-[#111E36] px-3 py-1 text-xs font-medium text-[#60A5FA]">
          <ShieldCheck className="h-3.5 w-3.5" />
          Verified Gateway
        </span>
      </header>

      {/* MAIN CONTENT */}
      <main className="w-full max-w-xl mx-auto my-8">
        <div className="rounded-2xl border border-[#1E3256] bg-[#111E36] p-6 sm:p-8 shadow-card">
          {loading ? (
            <div className="space-y-6 animate-pulse">
              <div className="h-14 w-14 rounded-2xl bg-[#162644] mx-auto" />
              <div className="h-7 w-56 rounded-lg bg-[#162644] mx-auto" />
              <div className="h-4 w-72 rounded bg-[#162644] mx-auto" />
              <div className="h-20 rounded-xl bg-[#162644]" />
              <div className="h-12 rounded-xl bg-[#162644]" />
              <div className="h-12 rounded-xl bg-[#162644]" />
            </div>
          ) : fatalError ? (
            <div className="text-center py-6 space-y-4">
              <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-rose-500/10 border border-rose-500/30 text-rose-400">
                <AlertTriangle className="h-7 w-7" />
              </div>
              <h1 className="text-xl font-bold text-white">Link Unavailable</h1>
              <p className="text-sm text-[#94A3B8] max-w-md mx-auto">{fatalError}</p>
            </div>
          ) : (
            link && (
              <div className="space-y-6">
                {/* Lock Icon & Headings */}
                <div className="text-center space-y-3">
                  <div
                    className={`mx-auto flex h-16 w-16 items-center justify-center rounded-2xl border transition-all duration-300 ${
                      isUnlocked
                        ? "bg-emerald-500/15 border-emerald-400/40 text-emerald-400"
                        : "bg-[#1769FF]/15 border-[#60A5FA]/30 text-[#60A5FA] shadow-glow"
                    }`}
                  >
                    {isUnlocked ? <Unlock className="h-8 w-8" /> : <Lock className="h-8 w-8" />}
                  </div>

                  <div className="inline-block rounded-full bg-[#080F20]/80 border border-[#1E3256] px-3 py-1 text-xs font-medium text-[#94A3B8]">
                    {link.title}
                  </div>

                  <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-white">
                    Your Content Awaits.
                  </h1>
                  <p className="text-sm sm:text-base text-[#94A3B8]">
                    Complete the unlock process to access your content.
                  </p>
                </div>

                {/* Countdown & Progress Bar */}
                <div className="rounded-xl border border-[#1E3256] bg-[#080F20]/90 p-5 space-y-3">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-semibold uppercase tracking-wider text-[#94A3B8]">
                      Unlock Timer
                    </span>
                    <span
                      className={`text-2xl sm:text-3xl font-bold tabular-nums tracking-tight ${
                        isUnlocked ? "text-emerald-400" : "text-white"
                      }`}
                    >
                      {formatCountdown(remainingSeconds)}
                    </span>
                  </div>

                  <div className="h-2.5 w-full overflow-hidden rounded-full bg-[#162644]">
                    <div
                      className={`h-full rounded-full transition-all duration-200 ${
                        isUnlocked ? "bg-emerald-400" : "bg-[#1769FF]"
                      }`}
                      style={{ width: `${isUnlocked ? 100 : progressPct}%` }}
                    />
                  </div>

                  <p className="text-xs text-[#94A3B8] leading-relaxed">
                    {isUnlocked
                      ? "Verification complete! Your destination link is unlocked and ready."
                      : countdownStarted
                        ? "Verification timer active — keep this page open while the countdown finishes."
                        : "Step 1: Click UNLOCK CONTENT below to open the sponsor tab and begin the countdown."}
                  </p>
                </div>

                {/* Popup Blocker Notice */}
                {popupBlocked && (
                  <div className="rounded-xl border border-amber-500/40 bg-amber-500/10 p-3.5 text-xs text-amber-200 space-y-2">
                    <p className="font-medium">
                      Your browser blocked the sponsor tab. Please allow popups for this site or open the sponsor link manually:
                    </p>
                    <a
                      href={link.adUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1.5 font-semibold text-amber-300 underline hover:text-white"
                    >
                      Open Sponsor Page <ExternalLink className="h-3.5 w-3.5" />
                    </a>
                  </div>
                )}

                {actionError && (
                  <div className="rounded-xl border border-rose-500/40 bg-rose-500/10 p-3.5 text-xs text-rose-200 flex items-center gap-2">
                    <AlertTriangle className="h-4 w-4 text-rose-400 shrink-0" />
                    <span>{actionError}</span>
                  </div>
                )}

                {isUnlocked && (
                  <div className="rounded-xl border border-emerald-500/40 bg-emerald-500/10 p-3.5 text-xs text-emerald-200 flex items-center gap-2">
                    <CheckCircle2 className="h-4 w-4 text-emerald-400 shrink-0" />
                    <span>Content unlocked! Click ACCESS CONTENT below to proceed.</span>
                  </div>
                )}

                {/* Action Buttons */}
                <div className="space-y-3 pt-1">
                  <button
                    type="button"
                    onClick={handleUnlockClick}
                    disabled={startingUnlock}
                    className="w-full flex items-center justify-center gap-2.5 rounded-xl bg-[#1769FF] hover:bg-[#2B79FF] active:scale-[0.99] disabled:opacity-70 px-6 py-4 text-sm sm:text-base font-bold tracking-wide text-white shadow-glow transition-all cursor-pointer"
                  >
                    {startingUnlock ? (
                      <Loader2 className="h-5 w-5 animate-spin" />
                    ) : (
                      <ExternalLink className="h-5 w-5" />
                    )}
                    <span>UNLOCK CONTENT</span>
                  </button>

                  <button
                    type="button"
                    onClick={handleAccessClick}
                    disabled={!isUnlocked || accessing}
                    className={`w-full flex items-center justify-center gap-2.5 rounded-xl px-6 py-4 text-sm sm:text-base font-bold tracking-wide transition-all ${
                      isUnlocked
                        ? "bg-[#1769FF] hover:bg-[#2B79FF] text-white shadow-glow cursor-pointer active:scale-[0.99]"
                        : "bg-[#162644]/70 text-[#94A3B8]/60 border border-[#1E3256] cursor-not-allowed"
                    }`}
                  >
                    {accessing ? (
                      <Loader2 className="h-5 w-5 animate-spin" />
                    ) : isUnlocked ? (
                      <ArrowRight className="h-5 w-5" />
                    ) : (
                      <Lock className="h-4 w-4" />
                    )}
                    <span>ACCESS CONTENT</span>
                  </button>
                </div>
              </div>
            )
          )}
        </div>
      </main>

      {/* FOOTER */}
      <footer className="w-full max-w-xl mx-auto text-center text-xs text-[#94A3B8]">
        Powered by <span className="font-semibold text-white">KODEZ</span> | Build. Automate. Scale.
      </footer>
    </div>
  );
}
