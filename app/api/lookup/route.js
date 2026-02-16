import { NextResponse } from 'next/server';
import { lookupWord, searchDictionary, expandLookup } from '@/lib/dictionary';

// In-memory cache for LLM lookups: word → result
const llmCache = new Map();

/**
 * ChatGPT fallback for words not in the CEDICT dictionary.
 * Generates pinyin, meanings, Vietnamese translation, and example sentences.
 */
async function llmLookup(word) {
    if (llmCache.has(word)) return llmCache.get(word);

    const apiKey = process.env.OPENAI_API_KEY;
    if (!apiKey) return null;

    try {
        const OpenAI = (await import('openai')).default;
        const client = new OpenAI({ apiKey });

        const response = await client.chat.completions.create({
            model: 'gpt-4.1-mini',
            temperature: 0.2,
            max_tokens: 800,
            response_format: { type: 'json_object' },
            messages: [
                {
                    role: 'system',
                    content: `You are a Chinese-Vietnamese dictionary. Given a Chinese word or phrase, return JSON with:
- "word": the word in simplified Chinese
- "traditional": traditional Chinese form (same as word if no difference)
- "pinyin": pinyin with tone marks (e.g., "zhōng yú")
- "meanings": array of English meanings (2-4 short definitions)
- "vietnamese": Vietnamese translation (comma-separated if multiple)
- "examples": array of 2 example sentences, each with "zh" (Chinese), "pinyin", "vi" (Vietnamese)

If the input is not a real Chinese word or phrase, still try to explain what it means or could mean in context.
Return ONLY valid JSON. No markdown.`,
                },
                { role: 'user', content: word },
            ],
        });

        const parsed = JSON.parse(response.choices[0].message.content);
        const result = {
            word: parsed.word || word,
            traditional: parsed.traditional || word,
            pinyin: parsed.pinyin || '',
            meanings: parsed.meanings || [],
            vietnamese: parsed.vietnamese || '',
            examples: (parsed.examples || []).map(ex => ({
                zh: ex.zh || '',
                pinyin: ex.pinyin || '',
                vi: ex.vi || '',
            })),
            source: 'ai', // flag so UI can indicate this came from AI
        };

        llmCache.set(word, result);
        return result;
    } catch (err) {
        console.error('LLM lookup error:', err.message);
        return null;
    }
}

export async function POST(request) {
    try {
        const { word, query, context, clickIndex } = await request.json();

        // If query is provided, do a search
        if (query) {
            const results = searchDictionary(query, 20);
            return NextResponse.json({ results });
        }

        // Otherwise do a single word lookup
        if (!word || typeof word !== 'string') {
            return NextResponse.json({ error: 'Word is required' }, { status: 400 });
        }

        const trimmed = word.trim();

        // 1. Try expanding from context (dictionary-based compound matching)
        if (context && typeof clickIndex === 'number') {
            const expanded = expandLookup(context, clickIndex);
            if (expanded && expanded.meanings && expanded.meanings.length > 0) {
                return NextResponse.json(expanded);
            }
        }

        // 2. Try direct dictionary lookup
        const entry = lookupWord(trimmed);
        if (entry && entry.meanings && entry.meanings.length > 0) {
            return NextResponse.json(entry);
        }

        // 3. Fallback: ChatGPT lookup for words not in dictionary
        const aiResult = await llmLookup(trimmed);
        if (aiResult) {
            return NextResponse.json(aiResult);
        }

        // 4. Last resort: return whatever we got (pinyin only, no meanings)
        if (entry) {
            return NextResponse.json(entry);
        }

        return NextResponse.json({ error: 'Word not found' }, { status: 404 });
    } catch (error) {
        console.error('POST /api/lookup error:', error);
        return NextResponse.json({ error: 'Internal server error' }, { status: 500 });
    }
}
