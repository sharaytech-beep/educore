# Site EDUCORE (Next.js). Contexte de construction : la RACINE du monorepo
#   docker build -f apps/web/Dockerfile -t sharaytech/educore-web .
# Le navigateur appelle l'API sur le même domaine (/api) : aucune adresse n'est figée dans le site.
FROM node:22-slim AS base
ENV PNPM_HOME=/pnpm PATH=/pnpm:$PATH CI=true NEXT_TELEMETRY_DISABLED=1
RUN corepack enable
WORKDIR /app

FROM base AS construction
COPY pnpm-lock.yaml pnpm-workspace.yaml package.json .npmrc ./
RUN pnpm fetch
COPY . .
RUN pnpm install --offline --frozen-lockfile --filter "@educore/web..."
RUN pnpm turbo run build --filter "@educore/web..."

FROM node:22-slim AS execution
WORKDIR /app
ENV NODE_ENV=production PORT=3000 HOSTNAME=0.0.0.0 NEXT_TELEMETRY_DISABLED=1
# Sortie « standalone » : le serveur Next et seulement les dépendances utiles
COPY --from=construction --chown=node:node /app/apps/web/.next/standalone ./
COPY --from=construction --chown=node:node /app/apps/web/.next/static ./apps/web/.next/static
COPY --from=construction --chown=node:node /app/apps/web/public ./apps/web/public
USER node
EXPOSE 3000
CMD ["node", "apps/web/server.js"]
