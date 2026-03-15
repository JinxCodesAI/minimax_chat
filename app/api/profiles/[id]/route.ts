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

        return NextResponse.json({ error: "Access Denied" }, { status: 403 });

        if (!id) {
            return NextResponse.json({ error: "Profile ID is required" }, { status: 400 });
        }

        const updateData: any = {
            name,
            baseUrl,
            modelName,
            systemMessage
        };

        if (apiKey && apiKey.trim() !== '') {
            updateData.apiKey = apiKey;
        }

        const profile = await prisma.profile.update({
            where: { id },
            data: updateData,
            select: {
                id: true,
                name: true,
                baseUrl: true,
                modelName: true,
                systemMessage: true,
                createdAt: true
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
