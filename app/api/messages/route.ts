import { NextResponse } from 'next/server';
import prisma from '@/lib/prisma';

export async function POST(request: Request) {
    try {
        const { threadId, role, content } = await request.json();

        if (!threadId || !role || !content) {
            return NextResponse.json({ error: "Missing required fields" }, { status: 400 });
        }

        // Get the highest sequence number for this thread
        const lastMessage = await prisma.message.findFirst({
            where: { threadId },
            orderBy: { sequenceNumber: 'desc' }
        });

        const nextSequence = lastMessage ? lastMessage.sequenceNumber + 1 : 1;

        const message = await prisma.message.create({
            data: {
                threadId,
                role,
                content,
                sequenceNumber: nextSequence
            }
        });

        return NextResponse.json(message);
    } catch (error) {
        console.error("Failed to create message", error);
        return NextResponse.json({ error: "Failed to create message" }, { status: 500 });
    }
}
