FROM node:22-alpine AS frontend-build
WORKDIR /workspace
COPY package.json package-lock.json ./
COPY app/frontend/package.json ./app/frontend/package.json
RUN npm ci
COPY app/frontend ./app/frontend
RUN npm run build --workspace @homelab/frontend

FROM python:3.12-slim AS runtime
ENV PYTHONDONTWRITEBYTECODE=1 PYTHONUNBUFFERED=1
WORKDIR /app
RUN pip install --no-cache-dir \
    "fastapi>=0.115,<1" \
    "httpx>=0.28,<1" \
    "pydantic-settings>=2.7,<3" \
    "python-dotenv>=1.0,<2" \
    "uvicorn[standard]>=0.34,<1"
COPY app/backend/app ./app
COPY --from=frontend-build /workspace/app/frontend/dist ./dist
COPY app/config ./config
EXPOSE 8000
CMD ["uvicorn", "app.main:app", "--host", "0.0.0.0", "--port", "8000"]
