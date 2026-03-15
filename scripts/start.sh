#!/bin/sh

# Wait for database to be ready
echo "Waiting for database to be ready..."
until nc -z db 5432; do
  sleep 1
done
echo "Database is ready!"

# Push schema to database (creates/updates tables without migration files)
echo "Pushing database schema..."
npx prisma db push

# Seed default profile if none exist
echo "Seeding default profile..."
node scripts/seed-default-profile.js

# Start the application
echo "Starting application..."
npm run start
