FROM node:22-bookworm-slim AS build
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci --ignore-scripts
COPY hardhat.config.ts tsconfig.json ./
COPY contracts ./contracts
COPY scripts/build-platform.cjs ./scripts/build-platform.cjs
COPY web/src ./web/src
COPY deployments/sepolia.json ./deployments/sepolia.json
COPY artifacts/step2/bundle/manifest.json ./artifacts/step2/bundle/manifest.json
RUN npm run web:build

FROM python:3.12-slim
WORKDIR /app
ENV PYTHONDONTWRITEBYTECODE=1 PYTHONUNBUFFERED=1 HOST=0.0.0.0 PORT=8080
COPY --from=build /app/web/dist ./web/dist
COPY web_service ./web_service
COPY retrieval ./retrieval
COPY tools/verify_bundle.py ./tools/verify_bundle.py
COPY deployments/sepolia.json ./deployments/sepolia.json
COPY artifacts/step2/bundle ./artifacts/step2/bundle
RUN useradd --uid 10001 --create-home appuser
USER appuser
EXPOSE 8080
CMD ["python", "-m", "web_service.server"]
