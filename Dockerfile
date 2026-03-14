FROM node:20-alpine AS base

WORKDIR /app

RUN apk add --no-cache openssl

COPY package.json ./
# We will use npm install since package-lock.json might not exist yet
RUN npm install

COPY . .

RUN npx prisma generate
RUN npm run build

EXPOSE 3000

# Push Prisma schema to DB at runtime and then start Next.js
CMD ["sh", "-c", "npx prisma db push && npm run start"]
