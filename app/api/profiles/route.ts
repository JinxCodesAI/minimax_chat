import { NextResponse } from 'next/server';
import prisma from '@/lib/prisma';

export async function GET() {
    try {
        const profiles = await prisma.profile.findMany({
            select: {
                id: true,
                name: true,
                baseUrl: true,
                modelName: true,
                systemMessage: true,
                createdAt: true
            },
            orderBy: { createdAt: 'asc' }
        });
        return NextResponse.json(profiles);
    } catch (error) {
        console.error("Failed to fetch profiles", error);
        return NextResponse.json({ error: "Failed to fetch profiles" }, { status: 500 });
    }
}

export async function POST(request: Request) {
    return NextResponse.json({ error: "Access Denied" }, { status: 403 });
    try {
        const body = await request.json();
        const { name, baseUrl, apiKey, modelName, systemMessage } = body;

        if (!name || !apiKey) {
            return NextResponse.json({ error: "Name and API Key are required" }, { status: 400 });
        }

        const profile = await prisma.profile.create({
            data: {
                name,
                baseUrl,
                apiKey,
                modelName,
                systemMessage
            },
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
        console.error("Failed to create profile", error);
        return NextResponse.json({ error: "Failed to create profile" }, { status: 500 });
    }
}
