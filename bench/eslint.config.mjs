import { base, boundaries } from "@lokale/config/eslint";

// bench: ölçüm aracı; core üzerinden ürün kodunu çağırır, servisleri ve web'i import edemez.
export default [
  ...base,
  boundaries(["@lokale/web", "@lokale/api", "@lokale/realtime", "@lokale/worker", "react", "next", "next/*"]),
  { rules: { "no-console": "off" } },
];
