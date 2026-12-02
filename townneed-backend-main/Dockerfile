FROM node:20-alpine

WORKDIR /app

COPY package*.json ./
RUN npm ci --ignore-scripts

COPY . .
RUN npx prisma generate

ENV NODE_ENV=production
ENV PORT=4000

EXPOSE 4000
CMD ["sh", "-c", "npx prisma migrate deploy && node backend/server.js"]
