# Multi-stage build for the web app.
# Stage 1 builds Next.js. Stage 2 contains only the standalone server (output: "standalone").

# ---- Build stage ----
FROM node:22-alpine AS build
WORKDIR /app
COPY package.json package-lock.json .npmrc ./
RUN npm ci
COPY . .
RUN npm run build

# ---- Runtime stage ----
FROM node:22-alpine
ENV NODE_ENV=production
# server.js listens on PORT and HOSTNAME. 0.0.0.0 so it is reachable from outside the container
ENV PORT=3000 HOSTNAME=0.0.0.0
WORKDIR /app
# The standalone folder has server.js and the node_modules it needs. Static files are copied
# separately. Owned by node, because Next.js writes its cache to .next/cache at runtime
COPY --from=build --chown=node:node /app/.next/standalone ./
COPY --from=build --chown=node:node /app/.next/static ./.next/static

# Run as the built-in non-root "node" user, never as root
USER node

EXPOSE 3000
CMD ["node", "server.js"]
