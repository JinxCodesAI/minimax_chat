import { NextResponse } from 'next/server';
import prisma from '@/lib/prisma';

const MINIMAX_URL = "https://api.minimax.io/anthropic/v1/messages";

// Helper to get API key
async function getApiKey() {
    const config = await prisma.config.findUnique({ where: { key: 'minimax_api_key' } });
    return config?.value;
}

export async function POST(request: Request) {
    try {
        const { messages, threadId } = await request.json();

        let apiKey: string | undefined;
        let baseUrl = MINIMAX_URL;
        let modelName = "MiniMax-M2.5-highspeed";
        let systemPrompt = "You are a helpful assistant.";

        if (threadId) {
            const thread = await prisma.thread.findUnique({
                where: { id: threadId },
                include: { profile: true }
            });

            if (thread?.profile) {
                apiKey = thread.profile.apiKey;
                baseUrl = thread.profile.baseUrl || MINIMAX_URL;
                modelName = thread.profile.modelName || modelName;
                systemPrompt = thread.profile.systemMessage || systemPrompt;
            }
        }

        // Fallback to legacy config if no profile found
        if (!apiKey) {
            const config = await prisma.config.findUnique({ where: { key: 'minimax_api_key' } });
            apiKey = config?.value;
        }

        if (!apiKey) {
            return NextResponse.json({ error: "Minimax API Key not configured." }, { status: 400 });
        }

        if (!messages || !Array.isArray(messages)) {
            return NextResponse.json({ error: "Invalid messages array." }, { status: 400 });
        }

        // Call Minimax using Anthropic compatible endpoint
        const response = await fetch(baseUrl, {
            method: "POST",
            headers: {
                "Content-Type": "application/json",
                "x-api-key": apiKey,
                "anthropic-version": "2023-06-01"
            },
            body: JSON.stringify({
                model: modelName,
                max_tokens: 4096,
                system: systemPrompt,
                messages: messages
            })
        });

        let data;
        try {
            data = await response.json();
        } catch (e) {
            console.error("Failed to parse Minimax response as JSON");
            return NextResponse.json({ error: "Invalid JSON from Minimax" }, { status: 500 });
        }

        if (!response.ok) {
            console.error("Minimax Error Status:", response.status, "Data:", JSON.stringify(data, null, 2));
            return NextResponse.json({ error: "External API Error", details: data }, { status: response.status });
        }

        if (!data || !data.content || !Array.isArray(data.content)) {
            console.error("Unexpected Minimax response format. Full response data:", JSON.stringify(data, null, 2));
            return NextResponse.json({ error: "Unexpected API response format" }, { status: 500 });
        }

        const fullText = data.content
            .filter((c: any) => c.type === 'text' && c.text)
            .map((c: any) => c.text)
            .join("");

        const assistantMessage = { role: "assistant", content: fullText };

        // TODO: Save into database if threadId is provided

        return NextResponse.json({ message: assistantMessage });

    } catch (error) {
        console.error("Chat API error", error);
        return NextResponse.json({ error: "Internal Server Error" }, { status: 500 });
    }
}
