import { NextResponse } from 'next/server';
import prisma from '@/lib/prisma';

export async function DELETE(
    request: Request,
    { params }: { params: { id: string } }
) {
    try {
        const { id } = params;

        if (!id) {
            return NextResponse.json({ error: "Missing clarification ID." }, { status: 400 });
        }

        await prisma.clarification.delete({
            where: { id }
        });

        return NextResponse.json({ success: true });
    } catch (error) {
        console.error("Delete Clarification API error", error);
        return NextResponse.json({ error: "Internal Server Error" }, { status: 500 });
    }
}
