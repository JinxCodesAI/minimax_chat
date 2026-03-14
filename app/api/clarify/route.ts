import { NextResponse } from 'next/server';
import prisma from '@/lib/prisma';

// Minimax's Anthropic Compatible endpoint
const MINIMAX_URL = "https://api.minimax.io/anthropic/v1/messages";

async function getApiKey() {
    const config = await prisma.config.findUnique({ where: { key: 'minimax_api_key' } });
    return config?.value;
}

export async function POST(request: Request) {
    try {
        const { targetMsgId, fragment, question, contextMessages } = await request.json();

        const apiKey = await getApiKey();
        if (!apiKey) {
            return NextResponse.json({ error: "Minimax API Key not configured." }, { status: 400 });
        }

        if (!targetMsgId || !fragment || !question) {
            return NextResponse.json({ error: "Missing required clarification fields." }, { status: 400 });
        }

        // Build the system prompt forcing JSON structured output
        const systemPrompt = "You are a helpful assistant. The user is asking for a clarification on a specific fragment from the previous conversation. You MUST respond in pure JSON format containing only an 'answer' key. Do not include markdown code blocks. Example: {\"answer\": \"Your detailed explanation here.\"}";

        // Prepare context + clarification request
        const messages = contextMessages.map((m: any) => ({ role: m.role, content: m.content }));
        messages.push({
            role: 'user',
            content: `I need clarification on the following fragment: "${fragment}". My question is: ${question}`
        });

        // Call Minimax using Anthropic compatible endpoint
        const response = await fetch(MINIMAX_URL, {
            method: "POST",
            headers: {
                "Content-Type": "application/json",
                "x-api-key": apiKey,
                "anthropic-version": "2023-06-01"
            },
            body: JSON.stringify({
                model: "MiniMax-M2.5-highspeed",
                max_tokens: 4096,
                system: systemPrompt,
                messages: messages
            })
        });

        let data;
        try {
            data = await response.json();
        } catch (e) {
            console.error("Failed to parse Minimax response as JSON in clarify");
            return NextResponse.json({ error: "Invalid JSON from Minimax" }, { status: 500 });
        }

        if (!response.ok) {
            console.error("Minimax Error Status in clarify:", response.status, "Data:", JSON.stringify(data, null, 2));
            return NextResponse.json({ error: "External API Error", details: data }, { status: response.status });
        }

        if (!data || !data.content || !Array.isArray(data.content)) {
            console.error("Unexpected Minimax response format in clarify. Full response data:", JSON.stringify(data, null, 2));
            return NextResponse.json({ error: "Unexpected API response format" }, { status: 500 });
        }

        const fullText = data.content
            .filter((c: any) => c.type === 'text' && c.text)
            .map((c: any) => c.text)
            .join("");

        const assistantContent = fullText;

        // Parse the JSON. Fallback if the model hallucinated markdown.
        let answerText = "";
        try {
            const parsed = JSON.parse(assistantContent.replace(/```json|```/g, "").trim());
            answerText = parsed.answer || assistantContent;
        } catch (e) {
            answerText = assistantContent; // Fallback to raw text if parsing fails
        }

        // Save Clarification to DB
        const clarification = await prisma.clarification.create({
            data: {
                targetMsgId,
                fragment,
                question,
                answer: answerText
            }
        });

        return NextResponse.json(clarification);
    } catch (error) {
        console.error("Clarify API error", error);
        return NextResponse.json({ error: "Internal Server Error" }, { status: 500 });
    }
}
