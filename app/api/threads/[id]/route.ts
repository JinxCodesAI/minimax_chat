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
        // Use findFirst with userId for security and to avoid type inference issues
        const thread = await prisma.thread.findFirst({
            where: { 
                id: threadId,
                userId: userId
            },
            include: {
                messages: {
                    where: { isHidden: false },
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

        const thread = await prisma.thread.findFirst({
            where: { 
                id: threadId,
                userId: userId
            },
            select: { id: true }
        });

        if (!thread) {
            return NextResponse.json({ error: "Thread not found" }, { status: 404 });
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
