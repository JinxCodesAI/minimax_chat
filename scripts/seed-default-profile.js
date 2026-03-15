const { PrismaClient } = require('@prisma/client');

const prisma = new PrismaClient();

async function main() {
    const apiKey = process.env.MINIMAX_API_KEY;
    if (!apiKey) {
        console.log("MINIMAX_API_KEY not set, skipping default profile creation.");
        return;
    }

    const count = await prisma.profile.count();
    if (count > 0) {
        console.log("Profiles already exist, skipping default profile creation.");
        return;
    }

    await prisma.profile.create({
        data: {
            name: "Default",
            baseUrl: "https://api.minimax.io/anthropic/v1/messages",
            apiKey: apiKey,
            modelName: "MiniMax-M2.5-highspeed",
            systemMessage: "You are a helpful assistant."
        }
    });

    console.log("Default profile created.");
}

main()
    .catch((e) => {
        console.error("Seed error:", e);
        process.exit(1);
    })
    .finally(() => prisma.$disconnect());
