FROM node:22-bookworm-slim
WORKDIR /app
ENV NEXT_TELEMETRY_DISABLED=1 CHECKPOINT_DISABLE=1 PYTHON_BIN=/opt/analytics/bin/python
RUN apt-get update && apt-get install -y --no-install-recommends ca-certificates openssl python3 python3-venv && rm -rf /var/lib/apt/lists/*
COPY backend/requirements.txt backend/requirements.txt
RUN python3 -m venv /opt/analytics && $PYTHON_BIN -m pip install --no-cache-dir -r backend/requirements.txt
COPY package.json package-lock.json ./
COPY shared/package.json shared/package.json
COPY frontend/package.json frontend/package.json
COPY backend/package.json backend/package.json
RUN npm ci --include=dev --no-audit --no-fund
COPY --chown=node:node shared shared
COPY --chown=node:node backend backend
COPY --chown=node:node frontend frontend
COPY --chown=node:node serve.mjs ./
RUN npm run db:generate && npm run check && npm run build -w frontend && chown -R node:node frontend/.next
ENV NODE_ENV=production
USER node
EXPOSE 10000
CMD ["node","serve.mjs"]
