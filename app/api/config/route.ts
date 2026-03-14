import { NextResponse } from 'next/server';
import prisma from '@/lib/prisma';

export async function GET(request: Request) {
    try {
        const { searchParams } = new URL(request.url);
        const key = searchParams.get('key');

        if (key) {
            const config = await prisma.config.findUnique({ where: { key } });
            return NextResponse.json(config || { key, value: null });
        }

        const configs = await prisma.config.findMany();
        return NextResponse.json(configs);
    } catch (error) {
        console.error("Failed to fetch config", error);
        return NextResponse.json({ error: "Failed to fetch config" }, { status: 500 });
    }
}

export async function POST(request: Request) {
    try {
        const { key, value } = await request.json();

        if (!key) {
            return NextResponse.json({ error: "Key is required" }, { status: 400 });
        }

        const config = await prisma.config.upsert({
            where: { key },
            update: { value },
            create: { key, value },
        });

        return NextResponse.json(config);
    } catch (error) {
        console.error("Failed to update config", error);
        return NextResponse.json({ error: "Failed to update config" }, { status: 500 });
    }
}
