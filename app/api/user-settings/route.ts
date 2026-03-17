import { NextResponse } from 'next/server';
import prisma from '@/lib/prisma';

export async function GET(request: Request) {
    try {
        const { searchParams } = new URL(request.url);
        const userId = searchParams.get('userId');

        if (!userId) {
            return NextResponse.json({ error: "userId is required" }, { status: 400 });
        }

        const settings = await prisma.userSettings.findUnique({
            where: { userId },
        });

        return NextResponse.json(settings || { userId, aboutMe: "", aiPreferences: "" });
    } catch (error) {
        console.error("Failed to fetch user settings", error);
        return NextResponse.json({ error: "Failed to fetch user settings" }, { status: 500 });
    }
}

export async function POST(request: Request) {
    try {
        const { userId, aboutMe, aiPreferences, reminderThresholdMinutes } = await request.json();

        if (!userId) {
            return NextResponse.json({ error: "userId is required" }, { status: 400 });
        }

        const settings = await prisma.userSettings.upsert({
            where: { userId },
            update: { aboutMe, aiPreferences, reminderThresholdMinutes },
            create: { userId, aboutMe, aiPreferences, reminderThresholdMinutes },
        });

        return NextResponse.json(settings);
    } catch (error) {
        console.error("Failed to update user settings", error);
        return NextResponse.json({ error: "Failed to update user settings" }, { status: 500 });
    }
}
