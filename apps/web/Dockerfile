FROM node:24-bookworm-slim
WORKDIR /project/apps/web
ENV NEXT_TELEMETRY_DISABLED=1 API_ORIGIN=http://api:8127
COPY apps/web/package*.json ./
RUN npm ci
COPY apps/web/ ./
RUN npm run build
CMD ["node","node_modules/next/dist/bin/next","start","-p","3127"]
