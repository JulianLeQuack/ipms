import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  output: "standalone",
  // Migrationen (SQL-Dateien) werden zur Laufzeit gelesen und müssen ins Artefakt (ADR 0002).
  outputFileTracingIncludes: { "/*": ["./db/migrations/**/*"] },
  experimental: {
    // Dokument-Uploads bis 25 MB (REQ-050): Standard sind 1 MB (Server Actions) und 10 MB (Proxy-Puffer).
    serverActions: { bodySizeLimit: "26mb" },
    proxyClientMaxBodySize: "26mb",
  },
  async headers() {
    // Clickjacking verhindern (ADR 0003): Anmeldeseite und alle anderen Seiten nicht einbettbar.
    return [
      {
        // Ausnahme: die Dokumentansicht setzt ihre Header selbst, weil nur sie von der eigenen Anwendung
        // eingebettet werden darf (REQ-053).
        source: "/:path((?!api/dokumente/[0-9]+/ansicht$).*)",
        headers: [
          { key: "Content-Security-Policy", value: "frame-ancestors 'none'" },
          { key: "X-Frame-Options", value: "DENY" },
        ],
      },
    ];
  },
};

export default nextConfig;
