FROM node:20-alpine AS base

WORKDIR /app

RUN apk add --no-cache openssl

COPY package.json ./
# We will use npm install since package-lock.json might not exist yet
RUN npm install

COPY . .

RUN npx prisma generate
RUN npm run build

# Add startup script
RUN chmod +x scripts/start.sh

EXPOSE 3000

# Use startup script to handle migrations and start the app
CMD ["./scripts/start.sh"]
