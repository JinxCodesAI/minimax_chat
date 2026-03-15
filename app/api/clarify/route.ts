import { NextResponse } from 'next/server';
import prisma from '@/lib/prisma';
import { ensureDefaultProfile } from '@/lib/profile';
import { CLARIFICATION_TOOL, REFINE_TOOL } from '@/lib/ai-tools';

const DEFAULT_BASE_URL = "https://api.minimax.io/anthropic/v1/messages";

export async function POST(request: Request) {
    try {
        const { targetMsgId, fragment, question, fragmentEnd, contextMessages } = await request.json();

        if (!targetMsgId || !fragment || !question) {
            return NextResponse.json({ error: "Missing required clarification fields." }, { status: 400 });
        }

        // Get thread profileId
        const message = await prisma.message.findUnique({
            where: { id: targetMsgId },
            select: { threadId: true }
        });

        if (!message) {
            return NextResponse.json({ error: "Message not found." }, { status: 404 });
        }

        const thread = await prisma.thread.findUnique({
            where: { id: message.threadId },
            select: { profileId: true }
        });

        // Get profile - either from thread or default
        let profile = thread?.profileId 
            ? await prisma.profile.findUnique({ where: { id: thread.profileId } })
            : null;
        
        if (!profile) {
            profile = await ensureDefaultProfile();
        }

        const apiKey = profile.apiKey;
        const baseUrl = profile.baseUrl || DEFAULT_BASE_URL;
        const modelName = profile.modelName || "MiniMax-M2.5-highspeed";
        const systemPrompt = profile.systemMessage || "You are a helpful assistant.";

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
