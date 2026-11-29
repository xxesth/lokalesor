"use client";
import { useSyncExternalStore } from "react";

/** Medya sorgusu; sunucuda ve ilk boyamada false döner, hidrasyon uyuşmazlığı olmaz. */
export function useMediaQuery(query: string): boolean {
  return useSyncExternalStore(
    (cb) => {
      const m = window.matchMedia(query);
      m.addEventListener("change", cb);
      return () => m.removeEventListener("change", cb);
    },
    () => window.matchMedia(query).matches,
    () => false,
  );
}

/** Tailwind `lg` kırılımının altı (telefon ve tablet). */
export const MOBILE_QUERY = "(max-width: 1023px)";
