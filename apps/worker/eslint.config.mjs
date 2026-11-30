import { base, boundaries } from "@lokale/config/eslint";

// worker: sadece core üzerinden çalışır. Diğer servisleri ve web'i import edemez (CLAUDE.md #3).
export default [...base, boundaries(["@lokale/web", "@lokale/api", "@lokale/realtime", "react", "next", "next/*"])];
