import type { Role } from "@lokale/contracts";

export interface NavItem {
  key: "home" | "ask" | "mine" | "inbox" | "profile";
  /** Her sekme yalnız ait olduğu rolde görünür; etiket role göre değişebilir. */
  label: Partial<Record<Role, string>>;
  href: (userId: string) => string;
  match: (path: string) => boolean;
}

export const NAV: NavItem[] = [
  { key: "home", label: { tourist: "Ana sayfa", local: "Ana sayfa" }, href: () => "/ana-sayfa", match: (p) => p === "/ana-sayfa" },
  { key: "ask", label: { tourist: "Soru sor" }, href: () => "/sor", match: (p) => p === "/sor" },
  { key: "inbox", label: { local: "Gelen kutusu" }, href: () => "/lokal/gelen-kutusu", match: (p) => p.startsWith("/lokal") },
  {
    key: "mine",
    label: { tourist: "Sorularım", local: "Cevaplarım" },
    href: () => "/sorularim",
    match: (p) => p === "/sorularim" || p.startsWith("/soru/"),
  },
  { key: "profile", label: { tourist: "Profil", local: "Profil" }, href: (id) => `/profil/${id}`, match: (p) => p.startsWith("/profil") || p === "/ayarlar" },
];

/** Rolün sekmeleri, etiketiyle. Turist: Ana sayfa · Soru sor · Sorularım · Profil; Lokal: Ana sayfa · Gelen kutusu · Cevaplarım · Profil. */
export function navFor(role: Role): (NavItem & { text: string })[] {
  return NAV.flatMap((n) => (n.label[role] ? [{ ...n, text: n.label[role] }] : []));
}
