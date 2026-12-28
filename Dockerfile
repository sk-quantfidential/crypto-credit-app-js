# Container image for local and Dev runs (epic-CCR-0023 dev-deploy-acceptance). The app is served behind the same
# ingress as the BFF, which routes /api/v1 to the BFF, so the browser talks to one origin and the __Host- session
# cookie stays first-party. Nothing secret is baked into the image.
FROM node:24-slim AS build
WORKDIR /app
ENV NEXT_TELEMETRY_DISABLED=1
COPY package.json package-lock.json ./
RUN npm ci --no-audit --no-fund
COPY . .
RUN npm run build && npm prune --omit=dev --no-audit --no-fund

FROM node:24-slim
ENV NODE_ENV=production NEXT_TELEMETRY_DISABLED=1 HOSTNAME=0.0.0.0 PORT=3000
WORKDIR /app
COPY --from=build --chown=node:node /app/package.json ./
COPY --from=build --chown=node:node /app/node_modules ./node_modules
COPY --from=build --chown=node:node /app/.next ./.next
# The digit font's licence travels with every copy of the font (SIL OFL 1.1, condition 2).
COPY --from=build --chown=node:node /app/src/app/fonts/roboto-mono-LICENSE.txt ./licenses/
USER node
EXPOSE 3000
CMD ["node_modules/.bin/next", "start"]
