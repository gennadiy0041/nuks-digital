# syntax=docker/dockerfile:1.7
# Образ NUKS Digital для сервера в Казахстане (docker compose: app + postgres + caddy).
# Лежит в docker/, а не в корне: иначе Railway переключился бы на Docker-сборку.
#   docker build -f docker/Dockerfile -t nuks-digital .

FROM node:22-bookworm-slim AS base
ENV PNPM_HOME=/pnpm \
    PATH=/pnpm:$PATH \
    NEXT_TELEMETRY_DISABLED=1
RUN npm i -g pnpm@10.34.9
WORKDIR /app

# ── зависимости (кэшируются, пока не меняется lock-файл)
FROM base AS deps
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml .npmrc ./
COPY web/package.json web/package.json
COPY packages/engine/package.json packages/engine/package.json
RUN --mount=type=cache,id=pnpm-store,target=/pnpm/store pnpm install --frozen-lockfile

# ── сборка standalone
FROM deps AS build
COPY . .
ENV NEXT_OUTPUT=standalone
RUN pnpm --filter web exec prisma generate && pnpm --filter web exec next build

# ── одноразовый контейнер миграций (docker compose запускает его до приложения)
FROM build AS migrate
WORKDIR /app/web
CMD ["pnpm", "exec", "prisma", "migrate", "deploy"]

# ── рабочий образ: только standalone-вывод
FROM node:22-bookworm-slim AS runner
ENV NODE_ENV=production \
    HOSTNAME=0.0.0.0 \
    PORT=3000 \
    NEXT_TELEMETRY_DISABLED=1
WORKDIR /app
RUN groupadd --system nuks && useradd --system --gid nuks nuks
COPY --from=build --chown=nuks:nuks /app/web/.next/standalone ./
COPY --from=build --chown=nuks:nuks /app/web/.next/static ./web/.next/static
COPY --from=build --chown=nuks:nuks /app/web/public ./web/public
# Шрифты PDF-отчётов (Noto Sans с казахскими буквами): lib/pdf/fonts.ts читает их с диска от process.cwd()
# (server.js делает chdir в /app/web). В standalone они попадают через outputFileTracingIncludes в next.config.ts;
# копируем явно, чтобы /api/reports не сломался, если трассировка их не подхватит.
COPY --from=build --chown=nuks:nuks /app/web/assets/fonts ./web/assets/fonts
USER nuks
EXPOSE 3000
HEALTHCHECK --interval=30s --timeout=5s --start-period=30s --retries=3 \
  CMD node -e "fetch('http://127.0.0.1:3000/api/health').then(r=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))"
CMD ["node", "web/server.js"]
