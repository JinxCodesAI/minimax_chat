import { NextResponse } from 'next/server';
import prisma from '@/lib/prisma';

export async function GET(request: Request, { params }: { params: { id: string } }) {
    try {
        const threadId = params.id;
        const { searchParams } = new URL(request.url);
        const userId = searchParams.get('userId');

        if (!userId) {
            return NextResponse.json({ error: "userId is required" }, { status: 400 });
        }

        // Fetch the thread, its messages, and clarifications attached to those messages
        const thread = await prisma.thread.findUnique({
            where: { id: threadId },
            include: {
                messages: {
                    orderBy: { sequenceNumber: 'asc' },
                    include: {
                        clarifications: true
                    }
                }
            }
        });

        if (!thread) {
            return NextResponse.json({ error: "Thread not found" }, { status: 404 });
        }

        if (thread.userId !== userId) {
            return NextResponse.json({ error: "Unauthorized" }, { status: 403 });
        }

        return NextResponse.json(thread);
    } catch (error) {
        console.error("Failed to fetch thread", error);
        return NextResponse.json({ error: "Failed to fetch thread" }, { status: 500 });
    }
}

export async function DELETE(request: Request, { params }: { params: { id: string } }) {
    try {
        const threadId = params.id;
        const { searchParams } = new URL(request.url);
        const userId = searchParams.get('userId');

        if (!userId) {
            return NextResponse.json({ error: "userId is required" }, { status: 400 });
        }

        const thread = await prisma.thread.findUnique({
            where: { id: threadId },
            select: { userId: true }
        });

        if (!thread) {
            return NextResponse.json({ error: "Thread not found" }, { status: 404 });
        }

        if (thread.userId !== userId) {
            return NextResponse.json({ error: "Unauthorized" }, { status: 403 });
        }

        // Prisma onDelete: Cascade will handle deleting associated messages and clarifications
        await prisma.thread.delete({
            where: { id: threadId }
        });

        return NextResponse.json({ success: true });
    } catch (error) {
        console.error("Failed to delete thread", error);
        return NextResponse.json({ error: "Failed to delete thread" }, { status: 500 });
    }
}
