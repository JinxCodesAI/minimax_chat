import { NextResponse } from 'next/server';
import prisma from '@/lib/prisma';
import { CLARIFICATION_TOOL, REFINE_TOOL } from '@/lib/ai-tools';

// Minimax's Anthropic Compatible endpoint default
const DEFAULT_MINIMAX_URL = "https://api.minimax.io/anthropic/v1/messages";

export async function POST(request: Request) {
    try {
        const { targetMsgId, fragment, question, fragmentEnd, contextMessages } = await request.json();

        if (!targetMsgId || !fragment || !question) {
            return NextResponse.json({ error: "Missing required clarification fields." }, { status: 400 });
        }

        // Get thread and profile
        const message = await prisma.message.findUnique({
            where: { id: targetMsgId },
            include: { thread: { include: { profile: true } } }
        });

        let apiKey: string | undefined;
        let baseUrl = DEFAULT_MINIMAX_URL;
        let modelName = "MiniMax-M2.5-highspeed";
        let systemPrompt = "You are a helpful assistant.";

        if (message?.thread?.profile) {
            const p = message.thread.profile;
            apiKey = p.apiKey;
            baseUrl = p.baseUrl || DEFAULT_MINIMAX_URL;
            modelName = p.modelName || modelName;
            systemPrompt = p.systemMessage || systemPrompt;
        }

        // Fallback
        if (!apiKey) {
            const config = await prisma.config.findUnique({ where: { key: 'minimax_api_key' } });
            apiKey = config?.value;
        }

        if (!apiKey) {
            return NextResponse.json({ error: "Minimax API Key not configured." }, { status: 400 });
        }

        // Prepare context + clarification request
        const messages = contextMessages.map((m: any) => ({ role: m.role, content: m.content }));

        // Add operation-specific instruction to the user message
        const instruction = "Use the provide_clarification tool to respond with your answer.";
        messages.push({
            role: 'user',
            content: `I need clarification on the following fragment: "${fragment}". My question is: ${question}\n\n${instruction}`
        });

        // Call Minimax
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
                messages: messages,
                tools: [REFINE_TOOL, CLARIFICATION_TOOL],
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
                answer: answerText,
                fragmentEnd: typeof fragmentEnd === 'number' ? fragmentEnd : null
            }
        });

        return NextResponse.json(clarification);
    } catch (error) {
        console.error("Clarify API error", error);
        return NextResponse.json({ error: "Internal Server Error" }, { status: 500 });
    }
}
