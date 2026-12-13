# Stage 1: Build the Vite + React frontend
FROM node:20-alpine AS frontend-builder

WORKDIR /app/frontend
ENV DISABLE_HOT_RELOAD=true \
    DISABLE_VISUAL_EDITS=true \
    DISABLE_EMERGENT_OVERLAY=true

COPY frontend/package.json frontend/yarn.lock ./
RUN yarn install --frozen-lockfile

COPY frontend/ ./
RUN yarn build

# Stage 2: Run FastAPI + serve the built SPA from a single origin
FROM python:3.11-slim AS runtime

ENV PYTHONDONTWRITEBYTECODE=1 \
    PYTHONUNBUFFERED=1 \
    PORT=8001

WORKDIR /app/backend

COPY backend/requirements-prod.txt ./requirements-prod.txt
RUN pip install --no-cache-dir -r requirements-prod.txt

COPY backend/ ./
COPY --from=frontend-builder /app/frontend/dist /app/frontend/dist

EXPOSE 8001

CMD ["sh", "-c", "uvicorn server:app --host 0.0.0.0 --port ${PORT:-8001}"]
