import { NextResponse } from 'next/server';
import prisma from '@/lib/prisma';

export async function PATCH(
    request: Request,
    { params }: { params: { id: string } }
) {
    try {
        const { id } = params;
        const { content } = await request.json();

        if (!id || content === undefined) {
            return NextResponse.json({ error: "Missing required fields" }, { status: 400 });
        }

        const message = await prisma.message.update({
            where: { id },
            data: { content },
            include: { clarifications: true }
        });

        return NextResponse.json(message);
    } catch (error) {
        console.error("Failed to update message", error);
        return NextResponse.json({ error: "Failed to update message" }, { status: 500 });
    }
}
