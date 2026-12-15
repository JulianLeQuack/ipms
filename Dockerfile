# Mehrstufiges Image (ADR 0004): Abhängigkeiten, Build, schlanke Laufzeit ohne Root.
FROM node:22-alpine AS base
WORKDIR /app
ENV NEXT_TELEMETRY_DISABLED=1

FROM base AS deps
COPY package.json package-lock.json ./
RUN npm ci

FROM base AS build
COPY --from=deps /app/node_modules ./node_modules
COPY . .
# Der Build braucht weder Datenbank noch Zugangsdaten.
RUN npm run build

FROM base AS runner
ENV NODE_ENV=production PORT=3000 HOSTNAME=0.0.0.0
# `next start` setzt NEXT_RUNTIME, das Standalone-`server.js` nicht. Ohne den Wert liefe der
# Start-Hook (Migrationen, erster Admin; src/instrumentation.ts) nicht.
ENV NEXT_RUNTIME=nodejs
COPY --from=build --chown=node:node /app/.next/standalone ./
COPY --from=build --chown=node:node /app/.next/static ./.next/static
# Dokumentdateien (REQ-050): Verzeichnis gehört node, damit das Volume beschreibbar ist.
ENV IPMS_DOCUMENTS_DIR=/data/documents
RUN mkdir -p /data/documents && chown node:node /data/documents
USER node
EXPOSE 3000
HEALTHCHECK --interval=5s --timeout=3s --start-period=20s --retries=12 \
  CMD node -e "fetch('http://127.0.0.1:3000/anmeldung').then(r=>process.exit(r.ok?0:1),()=>process.exit(1))"
CMD ["node", "server.js"]
