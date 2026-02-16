import { NextResponse } from 'next/server';
import { getVideo } from '@/lib/db';

export async function GET(request, { params }) {
    try {
        const { videoId } = await params;
        const video = await getVideo(videoId);
        if (!video || !video.subtitle_data) {
            return NextResponse.json({ error: 'Subtitles not found' }, { status: 404 });
        }
        return NextResponse.json(JSON.parse(video.subtitle_data));
    } catch (error) {
        console.error('GET /api/video/[videoId]/subtitles error:', error);
        return NextResponse.json({ error: 'Internal server error' }, { status: 500 });
    }
}
