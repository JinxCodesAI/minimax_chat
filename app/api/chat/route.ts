import { NextResponse } from 'next/server';
import prisma from '@/lib/prisma';

const MINIMAX_URL = "https://api.minimax.io/anthropic/v1/messages";

export async function POST(request: Request) {
    try {
        const { content, threadId } = await request.json();

        if (!threadId) {
            return NextResponse.json({ error: "Thread ID is required." }, { status: 400 });
        }

        if (!content || typeof content !== 'string') {
            return NextResponse.json({ error: "Content is required." }, { status: 400 });
        }

        // Fetch thread and profile
        const thread = await prisma.thread.findUnique({
            where: { id: threadId },
            include: { profile: true, messages: false }
        });

        if (!thread) {
            return NextResponse.json({ error: "Thread not found." }, { status: 404 });
        }

        let apiKey: string | undefined;
        let baseUrl = MINIMAX_URL;
        let modelName = "MiniMax-M2.5-highspeed";
        let systemPrompt = "You are a helpful assistant.";

        if (thread?.profile) {
            apiKey = thread.profile.apiKey;
            baseUrl = thread.profile.baseUrl || MINIMAX_URL;
            modelName = thread.profile.modelName || modelName;
            systemPrompt = thread.profile.systemMessage || systemPrompt;
        }

        // Fallback to legacy config if no profile found
        if (!apiKey) {
            const config = await prisma.config.findUnique({ where: { key: 'minimax_api_key' } });
            apiKey = config?.value;
        }

        if (!apiKey) {
            return NextResponse.json({ error: "Minimax API Key not configured." }, { status: 400 });
        }

        // Fetch conversation history from DB
        const dbMessages = await prisma.message.findMany({
            where: { threadId },
            orderBy: { sequenceNumber: 'asc' }
        });

        // Get next sequence number
        const lastMessage = dbMessages[dbMessages.length - 1];
        const nextSequence = lastMessage ? lastMessage.sequenceNumber + 1 : 1;

        // Save user message to DB
        const userMessage = await prisma.message.create({
            data: {
                threadId,
                role: 'user',
                content,
                sequenceNumber: nextSequence
            }
        });

        // Update thread title if this is the first user message
        const isFirstUserMessage = !dbMessages.some(m => m.role === 'user');
        if (isFirstUserMessage) {
            const title = content.length > 30 ? content.substring(0, 30) + '...' : content;
            await prisma.thread.update({
                where: { id: threadId },
                data: { title }
            });
        }

        // Build messages array for MiniMax API from DB history + new message
        const messagesForApi = [
            ...dbMessages.map(m => ({ role: m.role, content: m.content })),
            { role: 'user', content }
        ];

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
                messages: messagesForApi
            })
        });

        let data;
        try {
            data = await response.json();
        } catch (e) {
            console.error("Failed to parse Minimax response as JSON");
            // Return user message info so frontend can show it and offer retry
            return NextResponse.json({ 
                error: "Invalid JSON from Minimax",
                savedUserMessage: userMessage
            }, { status: 500 });
        }

        if (!response.ok) {
            console.error("Minimax Error Status:", response.status, "Data:", JSON.stringify(data, null, 2));
            return NextResponse.json({ 
                error: "External API Error", 
                details: data,
                savedUserMessage: userMessage
            }, { status: response.status });
        }

        if (!data || !data.content || !Array.isArray(data.content)) {
            console.error("Unexpected Minimax response format. Full response data:", JSON.stringify(data, null, 2));
            return NextResponse.json({ 
                error: "Unexpected API response format",
                savedUserMessage: userMessage
            }, { status: 500 });
        }

        const fullText = data.content
            .filter((c: any) => c.type === 'text' && c.text)
            .map((c: any) => c.text)
            .join("");

        // Save assistant message to DB
        const assistantMessage = await prisma.message.create({
            data: {
                threadId,
                role: 'assistant',
                content: fullText,
                sequenceNumber: nextSequence + 1
            }
        });

        return NextResponse.json({ 
            message: {
                id: assistantMessage.id,
                role: assistantMessage.role,
                content: assistantMessage.content
            },
            savedUserMessage: {
                id: userMessage.id,
                role: userMessage.role,
                content: userMessage.content
            }
        });

    } catch (error) {
        console.error("Chat API error", error);
        return NextResponse.json({ error: "Internal Server Error" }, { status: 500 });
    }
}
