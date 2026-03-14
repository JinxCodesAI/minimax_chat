import { NextResponse } from 'next/server';
import prisma from '@/lib/prisma';

// Minimax's Anthropic Compatible endpoint
const MINIMAX_URL = "https://api.minimax.io/anthropic/v1/messages";

async function getApiKey() {
    const config = await prisma.config.findUnique({ where: { key: 'minimax_api_key' } });
    return config?.value;
}

// Define the tool schema for structured clarification output
const CLARIFICATION_TOOL = {
    name: "provide_clarification",
    description: "Provide a clarification answer for the user's question about a specific text fragment from the conversation.",
    input_schema: {
        type: "object" as const,
        properties: {
            answer: {
                type: "string",
                description: "A detailed explanation answering the user's clarification question about the selected fragment."
            }
        },
        required: ["answer"]
    }
};

let sharedEndTime = 0;

export async function POST(request: Request) {
    /*
    const now = Date.now();
    // If we're outside the current window, start a new 10s window
    if (now > sharedEndTime) {
        sharedEndTime = (now - now % 10000) + 10000;
    }

    // Wait until the shared end time
    const waitMs = sharedEndTime - now;
    if (waitMs > 0) {
        await new Promise(resolve => setTimeout(resolve, waitMs));
    }
    */
    try {
        const { targetMsgId, fragment, question, contextMessages } = await request.json();

        const apiKey = await getApiKey();
        if (!apiKey) {
            return NextResponse.json({ error: "Minimax API Key not configured." }, { status: 400 });
        }

        if (!targetMsgId || !fragment || !question) {
            return NextResponse.json({ error: "Missing required clarification fields." }, { status: 400 });
        }

        const systemPrompt = "You are a helpful assistant. The user is asking for a clarification on a specific fragment from the previous conversation. Use the provide_clarification tool to respond with your answer.";

        // Prepare context + clarification request
        const messages = contextMessages.map((m: any) => ({ role: m.role, content: m.content }));
        messages.push({
            role: 'user',
            content: `I need clarification on the following fragment: "${fragment}". My question is: ${question}`
        });

        // Call Minimax with tool_choice forcing the model to use our tool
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
                messages: messages,
                tools: [CLARIFICATION_TOOL],
                tool_choice: { type: "tool", name: "provide_clarification" }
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

        // Extract the answer from the tool_use content block
        let answerText = "";

        const toolUseBlock = data.content.find((c: any) => c.type === 'tool_use' && c.name === 'provide_clarification');
        if (toolUseBlock && toolUseBlock.input && toolUseBlock.input.answer) {
            answerText = toolUseBlock.input.answer;
        } else {
            // Fallback: extract from text blocks if tool_use didn't work
            console.warn("Tool use block not found, falling back to text extraction");
            answerText = data.content
                .filter((c: any) => c.type === 'text' && c.text)
                .map((c: any) => c.text)
                .join("");

            // Try to parse as JSON in case model returned JSON in text
            try {
                const parsed = JSON.parse(answerText.replace(/```json|```/g, "").trim());
                if (parsed.answer) answerText = parsed.answer;
            } catch (e) {
                // Use raw text as-is
            }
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
