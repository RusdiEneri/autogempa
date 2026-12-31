FROM node:24-alpine

WORKDIR /app
ENV NODE_ENV=production
ENV DATA_DIR=/var/lib/autogempa/data
ENV OUTPUT_DIR=/var/lib/autogempa/output

COPY package*.json ./
RUN npm ci --omit=dev --no-audit --no-fund
COPY src ./src
COPY README.md ./README.md
COPY assets ./assets
RUN mkdir -p /var/lib/autogempa/data && chown -R node:node /var/lib/autogempa /app
USER node

VOLUME ["/var/lib/autogempa"]
CMD ["node", "src/daemon.js"]
