import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Demo ve ekran görüntülerinde Next.js geliştirme rozeti görünmesin.
  devIndicators: false,
  // localhost dışında 127.0.0.1 ile açılınca da dev kaynakları engellenmesin.
  allowedDevOrigins: ["127.0.0.1"],
  // Workspace paketleri TS kaynak olarak gelir (@lokale/*), Next derler.
  transpilePackages: ["@lokale/contracts", "@lokale/domain"],
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
  // Geliştirmede tek adres: /api → api, /events → realtime (production'da aynı işi Caddy yapar).
  // Mock modunda bu yollar hiç çağrılmaz. Adresler apps/web/.env.local'dan değiştirilebilir.
  async rewrites() {
    const api = new URL(process.env.LOKALE_API_ORIGIN ?? "http://127.0.0.1:4000").origin;
    const realtime = new URL(process.env.LOKALE_REALTIME_ORIGIN ?? "http://127.0.0.1:4001").origin;
    return [
      { source: "/api/:path*", destination: `${api}/api/:path*` },
      { source: "/events", destination: `${realtime}/events` },
    ];
  },
};

export default nextConfig;
