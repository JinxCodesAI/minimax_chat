import { NextResponse } from 'next/server';
import prisma from '@/lib/prisma';

export async function POST(request: Request) {
    try {
        const { threadId, messageId, userId } = await request.json();

        if (!threadId || !messageId || !userId) {
            return NextResponse.json({ error: "Missing required fields" }, { status: 400 });
        }

        // Validate thread ownership
        const thread = await prisma.thread.findFirst({
            where: {
                id: threadId,
                userId: userId
            }
        });

        if (!thread) {
            return NextResponse.json({ error: "Thread not found or unauthorized" }, { status: 404 });
        }

        // Find the target message to get its sequence number
        const targetMessage = await prisma.message.findUnique({
            where: { id: messageId }
        });

        if (!targetMessage || targetMessage.threadId !== threadId) {
            return NextResponse.json({ error: "Message not found in this thread" }, { status: 404 });
        }

        // Delete all messages in the thread with a lower sequence number
        const result = await prisma.message.deleteMany({
            where: {
                threadId: threadId,
                sequenceNumber: {
                    lt: targetMessage.sequenceNumber
                }
            }
        });

        return NextResponse.json({ 
            success: true, 
            deletedCount: result.count 
        });
    } catch (error) {
        console.error("Failed to remove older messages", error);
        return NextResponse.json({ error: "Failed to remove older messages" }, { status: 500 });
    }
}
