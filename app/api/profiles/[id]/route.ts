import { NextResponse } from 'next/server';
import prisma from '@/lib/prisma';

export async function PUT(
    request: Request,
    { params }: { params: { id: string } }
) {
    try {
        const { id } = params;
        const body = await request.json();
        const { name, baseUrl, apiKey, modelName, systemMessage } = body;

        if (!id) {
            return NextResponse.json({ error: "Profile ID is required" }, { status: 400 });
        }

        const profile = await prisma.profile.update({
            where: { id },
            data: {
                name,
                baseUrl,
                apiKey,
                modelName,
                systemMessage
            }
        });

        return NextResponse.json(profile);
    } catch (error) {
        console.error("Failed to update profile", error);
        return NextResponse.json({ error: "Failed to update profile" }, { status: 500 });
    }
}

export async function DELETE(
    request: Request,
    { params }: { params: { id: string } }
) {
    try {
        const { id } = params;

        if (!id) {
            return NextResponse.json({ error: "Profile ID is required" }, { status: 400 });
        }

        await prisma.profile.delete({
            where: { id }
        });

        return NextResponse.json({ success: true });
    } catch (error) {
        console.error("Failed to delete profile", error);
        return NextResponse.json({ error: "Failed to delete profile" }, { status: 500 });
    }
}
