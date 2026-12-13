# syntax=docker/dockerfile:1

# Compilation de l'interface (React + Vite + Vibe Design) : seul le dossier dist/ en sort.
FROM node:24-bookworm-slim AS web
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci --ignore-scripts
COPY web/ ./web/
RUN npm run build

# Serveur sans dépendance npm : Node fournit le serveur HTTP et fetch.
FROM node:24-bookworm-slim
WORKDIR /app
ENV NODE_ENV=production HOST=0.0.0.0 PORT=3000 TZ=Europe/Paris
COPY package.json server.js ./
COPY --from=web /app/dist/ ./dist/
USER node
EXPOSE 3000
HEALTHCHECK --interval=30s --timeout=5s --start-period=10s --retries=3 \
  CMD node -e "fetch('http://127.0.0.1:'+process.env.PORT+'/api/config').then(r=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))"
CMD ["node", "server.js"]
