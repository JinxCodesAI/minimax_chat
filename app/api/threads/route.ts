import { NextResponse } from 'next/server';
import prisma from '@/lib/prisma';

export async function GET(request: Request) {
    try {
        const { searchParams } = new URL(request.url);
        const userId = searchParams.get('userId');

        if (!userId) {
            return NextResponse.json({ error: "userId is required" }, { status: 400 });
        }

        const threads = await prisma.thread.findMany({
            where: { userId },
            orderBy: { createdAt: 'asc' },
        });
        return NextResponse.json(threads);
    } catch (error) {
        console.error("Failed to fetch threads", error);
        return NextResponse.json({ error: "Failed to fetch threads" }, { status: 500 });
    }
}

export async function POST(request: Request) {
    try {
        const { title, parentId, forkedFromMsgId, profileId, userId } = await request.json();

        if (!userId) {
            return NextResponse.json({ error: "userId is required" }, { status: 400 });
        }

        // If forking (has parentId) and no profileId provided, inherit from parent
        let finalProfileId = profileId;
        if (parentId && !finalProfileId) {
            const parentThread = await prisma.thread.findUnique({
                where: { id: parentId },
                select: { profileId: true }
            });
            finalProfileId = parentThread?.profileId || undefined;
        }

        const thread = await prisma.thread.create({
            data: {
                title: title || 'New Chat',
                parentId,
                forkedFromMsgId,
                profileId: finalProfileId,
                userId: userId
            }
        });

        if (parentId && forkedFromMsgId) {
            // Find parent thread messages up to the fork point
            const parentThread = await prisma.thread.findUnique({
                where: { id: parentId },
                include: {
                    messages: {
                        orderBy: { sequenceNumber: 'asc' },
                        include: { clarifications: true }
                    }
                }
            });

            if (parentThread) {
                const forkPointIndex = parentThread.messages.findIndex(m => m.id === forkedFromMsgId);
                if (forkPointIndex !== -1) {
                    const messagesToCopy = parentThread.messages.slice(0, forkPointIndex + 1);

                    // Create all messages for the new thread
                    for (const msg of messagesToCopy) {
                        await prisma.message.create({
                            data: {
                                role: msg.role,
                                content: msg.content,
                                sequenceNumber: msg.sequenceNumber,
                                threadId: thread.id,
                                clarifications: {
                                    create: msg.clarifications.map(c => ({
                                        fragment: c.fragment,
                                        question: c.question,
                                        answer: c.answer
                                    }))
                                }
                            }
                        });
                    }
                }
            }
        }

        return NextResponse.json(thread);
    } catch (error) {
        console.error("Failed to create thread", error);
        return NextResponse.json({ error: "Failed to create thread" }, { status: 500 });
    }
}
