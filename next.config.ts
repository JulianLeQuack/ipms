import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  output: "standalone",
  // Migrationen (SQL-Dateien) werden zur Laufzeit gelesen und müssen ins Artefakt (ADR 0002).
  outputFileTracingIncludes: { "/*": ["./db/migrations/**/*"] },
  async headers() {
    // Clickjacking verhindern (ADR 0003): Anmeldeseite und alle anderen Seiten nicht einbettbar.
    return [
      {
        source: "/:path*",
        headers: [
          { key: "Content-Security-Policy", value: "frame-ancestors 'none'" },
          { key: "X-Frame-Options", value: "DENY" },
        ],
      },
    ];
  },
};

export default nextConfig;
