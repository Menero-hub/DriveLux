FROM node:22-alpine

WORKDIR /app

COPY package.json ./
COPY backend ./backend
COPY frontend ./frontend
COPY scripts ./scripts
RUN mkdir -p /app/data

ENV PORT=3000
EXPOSE 3000

CMD ["node", "backend/server.mjs"]
