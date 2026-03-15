import prisma from './prisma';

const DEFAULT_BASE_URL = "https://api.minimax.io/anthropic/v1/messages";
const DEFAULT_MODEL = "MiniMax-M2.5-highspeed";
const DEFAULT_SYSTEM_MESSAGE = "You are a helpful assistant.";

export async function ensureDefaultProfile() {
    const profiles = await prisma.profile.findMany();
    
    if (profiles.length > 0) {
        return profiles[0];
    }
    
    // No profiles exist - create from environment variables
    const apiKey = process.env.MINIMAX_API_KEY;
    if (!apiKey) {
        throw new Error("No profile exists and MINIMAX_API_KEY environment variable is not set");
    }
    
    return prisma.profile.create({
        data: {
            name: "Default",
            apiKey: apiKey,
            baseUrl: process.env.MINIMAX_BASE_URL || DEFAULT_BASE_URL,
            modelName: process.env.MINIMAX_MODEL || DEFAULT_MODEL,
            systemMessage: process.env.MINIMAX_SYSTEM_MESSAGE || DEFAULT_SYSTEM_MESSAGE
        }
    });
}
