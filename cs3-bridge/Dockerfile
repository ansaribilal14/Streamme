# CS3 Bridge Dockerfile
FROM node:20-bookworm-slim
WORKDIR /app

ENV NODE_ENV=production
ENV PORT=5000
ENV HOST=0.0.0.0

COPY package.json package-lock.json* ./
RUN npm ci --omit=dev
COPY . .

RUN mkdir -p /app/extensions

EXPOSE 5000

# Healthcheck uses node's built-in fetch
HEALTHCHECK --interval=15s --timeout=10s --retries=5 --start-period=30s \
  CMD node -e "fetch('http://localhost:5000/health').then(r=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))"

CMD ["npm", "start"]
