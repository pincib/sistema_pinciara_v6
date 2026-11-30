# syntax=docker/dockerfile:1
FROM node:22-slim AS builder

ENV PNPM_HOME="/pnpm"
ENV PATH="$PNPM_HOME:$PATH"
RUN corepack enable && corepack prepare pnpm@12.4.2 --activate

WORKDIR /app

# Dependências nativas necessárias apenas para compilar argon2
RUN apt-get update && apt-get install -y --no-install-recommends \
    python3 \
    make \
    g++ \
  && rm -rf /var/lib/apt/lists/*

# Copiar manifestos do workspace para aproveitar cache de camadas
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml ./
COPY apps/api/package.json ./apps/api/package.json
COPY packages/shared/package.json ./packages/shared/package.json

RUN pnpm install --frozen-lockfile --filter @pinciara/api...

# Copiar código-fonte necessário para a API
COPY tsconfig.base.json ./
COPY packages/shared ./packages/shared
COPY apps/api ./apps/api

FROM node:22-slim AS runtime

ENV PNPM_HOME="/pnpm"
ENV PATH="$PNPM_HOME:$PATH"
RUN corepack enable && corepack prepare pnpm@12.4.2 --activate

WORKDIR /app

COPY --from=builder --chown=node:node /app ./

ENV NODE_ENV=production
ENV DEV_PORTA_API=3001

USER node
EXPOSE 3001

CMD ["pnpm", "--filter", "@pinciara/api", "exec", "tsx", "src/main.ts"]
