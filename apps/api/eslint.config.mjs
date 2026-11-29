import { base, boundaries } from "@lokale/config/eslint";

export default [
  ...base,
  boundaries(["@lokale/web", "@lokale/realtime", "@lokale/worker", "react", "next", "next/*"]),
];
