# API EDUCORE (NestJS). Contexte de construction : la RACINE du monorepo
#   docker build -f apps/api/Dockerfile -t sharaytech/educore-api .
# La même image sert aussi au conteneur d'initialisation qui applique les migrations Prisma.
FROM node:22-slim AS base
RUN apt-get update && apt-get install -y --no-install-recommends openssl ca-certificates \
  && rm -rf /var/lib/apt/lists/*
ENV PNPM_HOME=/pnpm PATH=/pnpm:$PATH CI=true
RUN corepack enable
WORKDIR /app

FROM base AS construction
# 1) Téléchargement des dépendances à partir du seul lockfile (couche mise en cache)
COPY pnpm-lock.yaml pnpm-workspace.yaml package.json .npmrc ./
RUN pnpm fetch
# 2) Code, installation hors ligne de l'API et de ses paquets internes, compilation
COPY . .
RUN pnpm install --offline --frozen-lockfile --filter "@educore/api..."
RUN pnpm turbo run build --filter "@educore/api..."
# 3) Dossier autonome avec les seules dépendances de production
RUN pnpm --filter @educore/api deploy --prod --legacy /out \
  && cp -r apps/api/dist /out/dist \
  && cd /out && npx prisma generate --schema node_modules/@educore/database/prisma/schema.prisma

FROM base AS execution
# Chromium produit les PDF (factures, reçus, relevés, attestations) ; Carlito = équivalent libre de Calibri (D-17).
RUN apt-get update && apt-get install -y --no-install-recommends chromium fonts-crosextra-carlito fonts-liberation \
  fonts-dejavu-core && rm -rf /var/lib/apt/lists/*
ENV NODE_ENV=production PORT=4000 PDF_CHROMIUM_PATH=/usr/bin/chromium
COPY --from=construction --chown=node:node /out /app
USER node
EXPOSE 4000
# Les migrations ne sont pas lancées ici : le conteneur d'initialisation « migrate » s'en charge (infrastructure/k8s).
CMD ["node", "dist/main.js"]
