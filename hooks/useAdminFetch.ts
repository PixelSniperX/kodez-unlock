"use client";

import { useCallback } from "react";

function getCookie(name: string): string {
  if (typeof document === "undefined") return "";
  const match = document.cookie.match(new RegExp(`(?:^|; )${name}=([^;]*)`));
  return match ? decodeURIComponent(match[1]) : "";
}

export function useAdminFetch() {
  return useCallback(async <T = unknown>(url: string, init?: RequestInit): Promise<T> => {
    const csrfToken = getCookie("ku_csrf_token");
    const headers = new Headers(init?.headers || {});
    if (init?.body && !headers.has("Content-Type")) {
      headers.set("Content-Type", "application/json");
    }
    if (csrfToken) {
      headers.set("X-CSRF-Token", csrfToken);
    }

    const res = await fetch(url, {
      ...init,
      headers,
      credentials: "same-origin",
    });

    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      const err = new Error((data as { error?: string }).error || `Request failed (${res.status})`) as Error & {
        status?: number;
        payload?: unknown;
      };
      err.status = res.status;
      err.payload = data;
      throw err;
    }

    return data as T;
  }, []);
}
