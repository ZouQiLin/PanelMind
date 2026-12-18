# Stage 1: Build Vite frontend bundle
FROM node:22-alpine AS frontend
WORKDIR /app
COPY package.json package-lock.json vite.config.js index.html ./
COPY public ./public
COPY src ./src
RUN npm ci && npm run build

# Stage 2: Runtime server (Python + Node for optional 3D STEP/OBJ import)
FROM python:3.13-slim
WORKDIR /app

COPY --from=node:22-alpine /usr/local/bin/node /usr/local/bin/node
COPY requirements.txt ./
RUN pip install --no-cache-dir -r requirements.txt

COPY panelmind.py ./
COPY scripts ./scripts
COPY library ./library
COPY 元器件库 ./元器件库
COPY --from=frontend /app/dist ./dist

RUN mkdir -p /app/projects /app/projects/backups

ENV PANELMIND_HOST=0.0.0.0
ENV PANELMIND_PORT=18761
ENV PANELMIND_DATA_DIR=/app/data

EXPOSE 18761

HEALTHCHECK --interval=30s --timeout=5s --start-period=10s --retries=3 \
  CMD python -c "import os, urllib.request; p=os.environ.get('PORT') or os.environ.get('PANELMIND_PORT','18761'); urllib.request.urlopen(f'http://127.0.0.1:{p}/health', timeout=3).read()"

CMD ["python", "panelmind.py", "--serve"]
