import { NextResponse } from 'next/server';
import prisma from '@/lib/prisma';
import { ensureDefaultProfile } from '@/lib/profile';
import { CLARIFICATION_TOOL, REFINE_TOOL } from '@/lib/ai-tools';

const DEFAULT_BASE_URL = "https://api.minimax.io/anthropic/v1/messages";

export async function POST(request: Request) {
    try {
        const { targetMsgId, fragment, guidance, fragmentEnd, contextMessages } = await request.json();

        if (!targetMsgId || !fragment || !guidance) {
            return NextResponse.json({ error: "Missing required refinement fields." }, { status: 400 });
        }

        // Get message and thread
        const message = await prisma.message.findUnique({
            where: { id: targetMsgId },
            select: { threadId: true, content: true }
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

        // Prepare context + refinement request
        const messages = contextMessages.map((m: any) => ({ role: m.role, content: m.content }));

        // Add operation-specific instruction to the user message
        const instruction = `Use the refine_fragment tool to provide the improved version of the fragment.

IMPORTANT: You must provide unique markers (replace_start_unique and replace_end_unique) that appear EXACTLY ONCE in the original message and frame the fragment to be replaced.`;
        messages.push({
            role: 'user',
            content: `I want to refine the following fragment in your previous message: "${fragment}".\nGuidance: ${guidance}\n\n${instruction}\n\nUse refine_fragment tool`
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
                tool_choice: { type: "tool", name: "refine_fragment" }
            })
        });

        let data;
        try {
            data = await response.json();
        } catch (e) {
            console.error("Failed to parse Minimax response as JSON in refine");
            return NextResponse.json({ error: "Invalid JSON from Minimax" }, { status: 500 });
        }

        if (!response.ok) {
            console.error("Minimax Error Status in refine:", response.status, "Data:", JSON.stringify(data, null, 2));
            return NextResponse.json({ error: "External API Error", details: data }, { status: response.status });
        }

        if (!data || !data.content || !Array.isArray(data.content)) {
            console.error("Unexpected Minimax response format in refine. Full response data:", JSON.stringify(data, null, 2));
            return NextResponse.json({ error: "Unexpected API response format" }, { status: 500 });
        }

        // Extract the refined text from the tool_use content block
        let refinedText = "";
        let replaceStartUnique = "";
        let replaceEndUnique = "";

        const toolUseBlock = data.content.find((c: any) => c.type === 'tool_use' && c.name === 'refine_fragment');
        if (toolUseBlock && toolUseBlock.input && toolUseBlock.input.refined_text) {
            refinedText = toolUseBlock.input.refined_text;
            replaceStartUnique = toolUseBlock.input.replace_start_unique || "";
            replaceEndUnique = toolUseBlock.input.replace_end_unique || "";
            console.log("Refine result (tool call):", refinedText, { replaceStartUnique, replaceEndUnique });
        } else {
            // Fallback: extract from text blocks if tool_use didn't work
            console.warn("Tool use block not found in refine, falling back to text extraction");
            const textContent = data.content
                .filter((c: any) => c.type === 'text' && c.text)
                .map((c: any) => c.text)
                .join("");

            // Try to parse as JSON in case model returned JSON in text
            try {
                const cleaned = textContent.replace(/```json|```/g, "").trim();
                const parsed = JSON.parse(cleaned);
                if (parsed.refined_text) refinedText = parsed.refined_text;
                if (parsed.replace_start_unique) replaceStartUnique = parsed.replace_start_unique;
                if (parsed.replace_end_unique) replaceEndUnique = parsed.replace_end_unique;
            } catch (e) {
                // Use raw text as-is
                refinedText = textContent;
            }
            console.log("Refine result (fallback):", refinedText, { replaceStartUnique, replaceEndUnique });
        }

        if (!refinedText) {
            return NextResponse.json({ error: "No refined text returned from AI." }, { status: 500 });
        }

        if (!replaceStartUnique || !replaceEndUnique) {
            console.error("Refine failed: Missing unique markers in tool response");
            return NextResponse.json({ error: "Refinement failed" }, { status: 400 });
        }

        // Perform the in-place replacement using unique markers
        const originalContent = message.content;

        // Validate unique markers
        const startIndex = originalContent.indexOf(replaceStartUnique);
        const endIndex = originalContent.indexOf(replaceEndUnique);

        // Check both markers appear exactly once
        if (startIndex === -1 || endIndex === -1) {
            console.error("Refine failed: Unique marker not found", { replaceStartUnique, replaceEndUnique, contentLength: originalContent.length });
            return NextResponse.json({ error: "Refinement failed" }, { status: 400 });
        }

        // Check for multiple occurrences
        if (originalContent.indexOf(replaceStartUnique, startIndex + 1) !== -1 ||
            originalContent.indexOf(replaceEndUnique, endIndex + 1) !== -1) {
            console.error("Refine failed: Unique marker appears multiple times", { replaceStartUnique, replaceEndUnique });
            return NextResponse.json({ error: "Refinement failed" }, { status: 400 });
        }

        // Perform replacement: replace the fragment between the two markers
        // start marker is the start of fragment, end marker is the end of fragment
        const contentBefore = originalContent.substring(0, startIndex);
        const contentAfter = originalContent.substring(endIndex + replaceEndUnique.length);
        const newContent = contentBefore + refinedText + contentAfter;

        // Update Message in DB
        const updatedMessage = await prisma.message.update({
            where: { id: targetMsgId },
            data: { content: newContent }
        });

        return NextResponse.json(updatedMessage);
    } catch (error) {
        console.error("Refine API error", error);
        return NextResponse.json({ error: "Internal Server Error" }, { status: 500 });
    }
}
