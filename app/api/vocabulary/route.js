import { NextResponse } from 'next/server';
import { getVocabulary, addVocabulary } from '@/lib/db';

export async function GET(request) {
    try {
        const { searchParams } = new URL(request.url);
        const search = searchParams.get('search') || '';
        const limit = parseInt(searchParams.get('limit') || '100', 10);
        const words = await getVocabulary(search, limit);
        const result = words.map(w => ({
            ...w,
            examples: w.examples ? JSON.parse(w.examples) : [],
        }));
        return NextResponse.json(result);
    } catch (error) {
        console.error('GET /api/vocabulary error:', error);
        return NextResponse.json({ error: 'Internal server error' }, { status: 500 });
    }
}

export async function POST(request) {
    try {
        const data = await request.json();
        if (!data.word || typeof data.word !== 'string') {
            return NextResponse.json({ error: 'Word is required' }, { status: 400 });
        }
        const id = await addVocabulary(data);
        return NextResponse.json({ id, message: 'Word saved' }, { status: 201 });
    } catch (error) {
        console.error('POST /api/vocabulary error:', error);
        return NextResponse.json({ error: 'Internal server error' }, { status: 500 });
    }
}
