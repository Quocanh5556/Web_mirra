import { NextResponse } from 'next/server';
import { deleteVocabulary } from '@/lib/db';

export async function DELETE(request, { params }) {
    try {
        const { id } = await params;
        await deleteVocabulary(parseInt(id, 10));
        return NextResponse.json({ message: 'Word deleted' });
    } catch (error) {
        console.error('DELETE /api/vocabulary/[id] error:', error);
        return NextResponse.json({ error: 'Internal server error' }, { status: 500 });
    }
}
