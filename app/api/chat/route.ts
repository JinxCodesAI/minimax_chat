import { NextResponse } from 'next/server';
import prisma from '@/lib/prisma';
import { ensureDefaultProfile } from '@/lib/profile';
import { shouldInjectReminder, generateReminderMessage } from '@/lib/injections';

const DEFAULT_BASE_URL = "https://api.minimax.io/anthropic/v1/messages";

export async function POST(request: Request) {
    try {
        const { content, threadId, retryMessageId } = await request.json();

        if (!threadId) {
            return NextResponse.json({ error: "Thread ID is required." }, { status: 400 });
        }

        // Must have either content (new message) or retryMessageId
        const isRetry = !!retryMessageId;
        if (!isRetry && (!content || typeof content !== 'string')) {
            return NextResponse.json({ error: "Content is required." }, { status: 400 });
        }

        // Fetch thread with profileId and userId
        const thread = await prisma.thread.findUnique({
            where: { id: threadId },
            select: { id: true, profileId: true, userId: true }
        });

        if (!thread) {
            return NextResponse.json({ error: "Thread not found." }, { status: 404 });
        }

        // Fetch UserSettings for the specific user
        const userSettings = await prisma.userSettings.findUnique({
            where: { userId: thread.userId }
        });

        // Get profile - either from thread or default
        let profile = thread.profileId 
            ? await prisma.profile.findUnique({ where: { id: thread.profileId } })
            : null;
        
        if (!profile) {
            profile = await ensureDefaultProfile();
        }

        const apiKey = profile.apiKey;
        const baseUrl = profile.baseUrl || DEFAULT_BASE_URL;
        const modelName = profile.modelName || "MiniMax-M2.5-highspeed";
        let systemPrompt = profile.systemMessage || "You are a helpful assistant.";

        // Prepend user settings to system message if they exist
        if (userSettings && (userSettings.aboutMe || userSettings.aiPreferences)) {
            let userContext = "User Information:\n";
            if (userSettings.aboutMe) userContext += `About Me: ${userSettings.aboutMe}\n`;
            if (userSettings.aiPreferences) userContext += `AI Preferences: ${userSettings.aiPreferences}\n`;
            
            systemPrompt = userContext + "\n" + systemPrompt;
        }

        // Fetch conversation history from DB
        const dbMessages = await prisma.message.findMany({
            where: { threadId },
            orderBy: { sequenceNumber: 'asc' }
        });

        // === INJECTION LOGIC: Check and inject reminder if needed ===
        let injectedReminderId: string | null = null;
        
        // Only check for injection on new messages (not retries)
        if (!isRetry && dbMessages.length > 0 && userSettings) {
            const lastMessage = dbMessages[dbMessages.length - 1];
            const shouldInject = shouldInjectReminder(
                lastMessage.createdAt,
                userSettings.reminderThresholdMinutes
            );
            
            if (shouldInject) {
                const reminderContent = generateReminderMessage(
                    lastMessage.createdAt,
                    userSettings.reminderTemplate
                );
                
                // Save reminder to DB (hidden from UI)
                const reminderMessage = await prisma.message.create({
                    data: {
                        threadId,
                        role: 'user',
                        content: reminderContent,
                        sequenceNumber: lastMessage.sequenceNumber + 1,
                        isHidden: true
                    }
                });
                
                injectedReminderId = reminderMessage.id;
            }
        }
        // ============================================================

        let messagesForApi: { role: string; content: string }[];
        let lastSequenceNumber: number;

        let savedUserMessageForReturn = null;

        if (isRetry) {
            // Retry mode: find the message to retry from
            const retryMsg = dbMessages.find(m => m.id === retryMessageId);
            if (!retryMsg) {
                return NextResponse.json({ error: "Retry message not found." }, { status: 404 });
            }

            // Get messages up to and including the retry message
            const msgIndex = dbMessages.findIndex(m => m.id === retryMessageId);
            const messagesToKeep = dbMessages.slice(0, msgIndex + 1);
            lastSequenceNumber = messagesToKeep[messagesToKeep.length - 1].sequenceNumber;

            // Delete all messages after the retry message (cascade deletes clarifications)
            const messagesToDelete = dbMessages.slice(msgIndex + 1);
            for (const msg of messagesToDelete) {
                await prisma.message.delete({ where: { id: msg.id } });
            }

            // Build messages for API from kept messages
            messagesForApi = messagesToKeep.map(m => ({ role: m.role, content: m.content }));
        } else {
            // New message mode
            // If reminder was injected, use its sequence number; otherwise use last message
            if (injectedReminderId) {
                const reminder = await prisma.message.findUnique({
                    where: { id: injectedReminderId }
                });
                lastSequenceNumber = reminder ? reminder.sequenceNumber : (dbMessages.length > 0 ? dbMessages[dbMessages.length - 1].sequenceNumber : 0);
            } else {
                lastSequenceNumber = dbMessages.length > 0 
                    ? dbMessages[dbMessages.length - 1].sequenceNumber 
                    : 0;
            }

            // Save user message to DB
            const userMessage = await prisma.message.create({
                data: {
                    threadId,
                    role: 'user',
                    content,
                    sequenceNumber: lastSequenceNumber + 1
                }
            });

            // Update thread title if this is the first user message (excluding hidden reminders)
            const isFirstUserMessage = !dbMessages.some(m => m.role === 'user');
            if (isFirstUserMessage) {
                const title = content.length > 30 ? content.substring(0, 30) + '...' : content;
                await prisma.thread.update({
                    where: { id: threadId },
                    data: { title }
                });
            }

            lastSequenceNumber = userMessage.sequenceNumber;

            // Build messages for API from DB history + new message
            // If reminder was injected, re-fetch messages to include it
            const messagesForHistory = injectedReminderId
                ? await prisma.message.findMany({
                    where: { threadId },
                    orderBy: { sequenceNumber: 'asc' }
                })
                : dbMessages;

            messagesForApi = [
                ...messagesForHistory.map(m => ({ role: m.role, content: m.content })),
                { role: 'user', content }
            ];

            // Assign to outer scope for return
            savedUserMessageForReturn = {
                id: userMessage.id,
                role: userMessage.role,
                content: userMessage.content
            };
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
                messages: messagesForApi
            })
        });

        let data;
        try {
            data = await response.json();
        } catch (e) {
            console.error("Failed to parse Minimax response as JSON");
            return NextResponse.json({ 
                error: "Invalid JSON from Minimax"
            }, { status: 500 });
        }

        if (!response.ok) {
            console.error("Minimax Error Status:", response.status, "Data:", JSON.stringify(data, null, 2));
            return NextResponse.json({ 
                error: "External API Error", 
                details: data
            }, { status: response.status });
        }

        if (!data || !data.content || !Array.isArray(data.content)) {
            console.error("Unexpected Minimax response format. Full response data:", JSON.stringify(data, null, 2));
            return NextResponse.json({ error: "Unexpected API response format" }, { status: 500 });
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
                sequenceNumber: lastSequenceNumber + 1
            }
        });

        return NextResponse.json({ 
            message: {
                id: assistantMessage.id,
                role: assistantMessage.role,
                content: assistantMessage.content
            },
            // Return the saved user message so the frontend can replace the optimistic one
            savedUserMessage: savedUserMessageForReturn
        });

    } catch (error) {
        console.error("Chat API error", error);
        return NextResponse.json({ error: "Internal Server Error" }, { status: 500 });
    }
}
