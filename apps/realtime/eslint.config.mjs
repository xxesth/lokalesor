import { base, boundaries } from "@lokale/config/eslint";

// realtime: sadece contracts. Veritabanına ve core'a dokunmaz (ADR-019); diğer servisleri ve web'i import edemez.
export default [
  ...base,
  boundaries(["@lokale/web", "@lokale/api", "@lokale/worker", "@lokale/core", "@lokale/db", "@lokale/domain", "react", "next", "next/*"]),
];
