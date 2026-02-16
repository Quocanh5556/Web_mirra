import { NextResponse } from 'next/server';
import { v4 as uuidv4 } from 'uuid';
import { createJob, getVideo } from '@/lib/db';
import { extractVideoId, processPipeline } from '@/lib/pipeline';

export async function POST(request) {
    try {
        const { url } = await request.json();
        if (!url || typeof url !== 'string') {
            return NextResponse.json({ error: 'URL is required' }, { status: 400 });
        }

        const videoId = extractVideoId(url.trim());
        if (!videoId) {
            return NextResponse.json({ error: 'Invalid YouTube URL' }, { status: 400 });
        }

        // Check cache
        const existing = await getVideo(videoId);
        if (existing && existing.subtitle_data) {
            return NextResponse.json({ jobId: null, videoId, cached: true }, { status: 200 });
        }

        const jobId = uuidv4();
        await createJob(jobId, videoId);

        // Fire and forget
        processPipeline(jobId, url.trim()).catch(err =>
            console.error('Background pipeline error:', err)
        );

        return NextResponse.json({ jobId, videoId }, { status: 201 });
    } catch (error) {
        console.error('POST /api/process error:', error);
        return NextResponse.json({ error: 'Internal server error' }, { status: 500 });
    }
}
