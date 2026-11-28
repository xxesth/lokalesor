import { base, boundaries } from "@lokale/config/eslint";

export default [
  ...base,
  boundaries(["@lokale/web", "@lokale/realtime", "@lokale/worker", "@lokale/db", "react", "next", "next/*"]),
];
