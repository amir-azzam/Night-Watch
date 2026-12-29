FROM node:22-slim
WORKDIR /app/game
COPY game/package.json game/package-lock.json ./
RUN npm ci --omit=dev
COPY characters/heroes.json /app/characters/heroes.json
COPY game/ ./
RUN npm run build
ENV NODE_ENV=production PROFILES_PATH=/data/profiles.json
EXPOSE 3000
CMD ["node", "--import", "tsx", "server/index.ts"]
