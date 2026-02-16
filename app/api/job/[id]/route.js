import { NextResponse } from 'next/server';
import { getJob } from '@/lib/db';

export async function GET(request, { params }) {
    try {
        const { id } = await params;
        const job = await getJob(id);
        if (!job) {
            return NextResponse.json({ error: 'Job not found' }, { status: 404 });
        }
        return NextResponse.json({
            id: job.id,
            videoId: job.video_id,
            status: job.status,
            progress: job.progress,
            error: job.error,
        });
    } catch (error) {
        console.error('GET /api/job/[id] error:', error);
        return NextResponse.json({ error: 'Internal server error' }, { status: 500 });
    }
}
