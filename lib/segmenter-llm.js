/**
 * LLM-based Chinese segmentation using OpenAI ChatGPT.
 * Provides high-quality word segmentation with compound detection,
 * particle classification, and alternative suggestions.
 *
 * Used as an upgrade path over BiMM when OPENAI_API_KEY is available.
 */

import OpenAI from 'openai';
import crypto from 'crypto';
import { pinyin } from 'pinyin-pro';

// In-memory cache: hash(sentence) → segmentation result
const segmentCache = new Map();

function hashText(text) {
    return crypto.createHash('md5').update(text).digest('hex');
}

const SEGMENT_SYSTEM_PROMPT = `You are a Chinese linguistics expert. Segment each input Chinese sentence into tokens for a language learner.

Rules:
1. Remove spaces. Convert Traditional to Simplified.
2. Group compounds as single tokens (终于, 工作, 手头上).
3. Prefer longest meaningful match.
4. Particles (了,的,吗,呢,吧,着,过,得,地,啊) = type "particle" (unless part of a word like 了解 → "word").
5. Punctuation = type "punct". Everything else = type "word".
6. Return ONLY valid JSON, no markdown.

For ONE sentence return: {"normalized":"...","tokens":[{"text":"...","type":"word|particle|punct"}]}
For MULTIPLE sentences (separated by ---), return: {"results":[{"normalized":"...","tokens":[...]}]}`;

/**
 * Segment a single Chinese sentence using OpenAI.
 * Results are cached by sentence hash.
 *
 * @param {string} raw - Input Chinese text
 * @returns {Promise<{normalized: string, tokens: Array}>}
 */
export async function segmentZhLLM(raw) {
    const cleaned = raw.replace(/\s+/g, '');
    if (!cleaned) return { normalized: '', tokens: [] };

    const key = hashText(cleaned);
    if (segmentCache.has(key)) return segmentCache.get(key);

    const apiKey = process.env.OPENAI_API_KEY;
    if (!apiKey) throw new Error('OPENAI_API_KEY not set — cannot use LLM segmentation');

    const openai = new OpenAI({ apiKey });

    const response = await openai.chat.completions.create({
        model: 'gpt-4.1-mini',
        temperature: 0,
        max_tokens: 1500,
        response_format: { type: 'json_object' },
        messages: [
            { role: 'system', content: SEGMENT_SYSTEM_PROMPT },
            { role: 'user', content: cleaned },
        ],
    });

    const parsed = JSON.parse(response.choices[0].message.content);

    // Normalize: ensure we have the expected shape
    const result = {
        normalized: parsed.normalized || cleaned,
        tokens: (parsed.tokens || []).map(tok => ({
            text: tok.text || '',
            type: tok.type || 'word',
            confidence: tok.confidence ?? 0.9,
            alternatives: tok.alternatives || [],
        })),
    };

    // Add startChar/endChar + pinyin for UI rendering
    let offset = 0;
    for (const tok of result.tokens) {
        tok.startChar = offset;
        tok.endChar = offset + tok.text.length;
        if (tok.type !== 'punct') {
            try {
                tok.pinyin = pinyin(tok.text, { toneType: 'symbol', type: 'string' });
            } catch {
                tok.pinyin = '';
            }
        } else {
            tok.pinyin = '';
        }
        offset += tok.text.length;
    }

    segmentCache.set(key, result);
    return result;
}

/**
 * Segment multiple Chinese sentences in a single API call (batch mode).
 * Much cheaper than individual calls. Results are cached per sentence.
 *
 * @param {string[]} sentences - Array of Chinese text
 * @returns {Promise<Array<{normalized: string, tokens: Array}>>}
 */
export async function segmentBatchLLM(sentences) {
    const apiKey = process.env.OPENAI_API_KEY;
    if (!apiKey) throw new Error('OPENAI_API_KEY not set — cannot use LLM segmentation');

    // Clean and deduplicate
    const cleaned = sentences.map(s => s.replace(/\s+/g, ''));
    const uncached = [];
    const uncachedIndices = [];

    for (let i = 0; i < cleaned.length; i++) {
        const key = hashText(cleaned[i]);
        if (!segmentCache.has(key) && cleaned[i].length > 0) {
            uncached.push(cleaned[i]);
            uncachedIndices.push(i);
        }
    }

    // If everything is cached, return from cache
    if (uncached.length === 0) {
        return cleaned.map(s => segmentCache.get(hashText(s)) || { normalized: s, tokens: [] });
    }

    const openai = new OpenAI({ apiKey });

    // Process in batches of 10 sentences to prevent JSON truncation
    const BATCH_SIZE = 10;
    for (let batchStart = 0; batchStart < uncached.length; batchStart += BATCH_SIZE) {
        const batch = uncached.slice(batchStart, batchStart + BATCH_SIZE);
        const batchInput = batch.join('\n---\n');

        // Delay between batches to avoid rate-limiting / ECONNRESET
        if (batchStart > 0) await new Promise(r => setTimeout(r, 1000));

        try {
            const response = await openai.chat.completions.create({
                model: 'gpt-4o-mini',
                temperature: 0,
                max_tokens: 8000,
                response_format: { type: 'json_object' },
                messages: [
                    { role: 'system', content: SEGMENT_SYSTEM_PROMPT },
                    { role: 'user', content: batchInput },
                ],
            });

            let parsed = JSON.parse(response.choices[0].message.content);

            // Handle both single object and array responses
            if (!Array.isArray(parsed)) {
                // If the model wrapped it in a key like "results" or "sentences"
                const values = Object.values(parsed);
                if (values.length === 1 && Array.isArray(values[0])) {
                    parsed = values[0];
                } else {
                    parsed = [parsed]; // single sentence response
                }
            }

            // Map results back to cache
            for (let j = 0; j < batch.length && j < parsed.length; j++) {
                const item = parsed[j];
                if (!item || !item.tokens) continue;
                const result = {
                    normalized: item.normalized || batch[j],
                    tokens: (item.tokens || []).map(tok => ({
                        text: tok.text || '',
                        type: tok.type || 'word',
                        confidence: tok.confidence ?? 0.9,
                        alternatives: tok.alternatives || [],
                    })),
                };

                // Add positional info + pinyin
                let offset = 0;
                for (const tok of result.tokens) {
                    tok.startChar = offset;
                    tok.endChar = offset + tok.text.length;
                    if (tok.type !== 'punct') {
                        try {
                            tok.pinyin = pinyin(tok.text, { toneType: 'symbol', type: 'string' });
                        } catch {
                            tok.pinyin = '';
                        }
                    } else {
                        tok.pinyin = '';
                    }
                    offset += tok.text.length;
                }

                segmentCache.set(hashText(batch[j]), result);
            }
        } catch (err) {
            console.error('LLM batch segmentation error:', err.message);
            // Fallback: cache empty results so we don't retry
            for (const s of batch) {
                if (!segmentCache.has(hashText(s))) {
                    segmentCache.set(hashText(s), { normalized: s, tokens: [] });
                }
            }
        }
    }

    // Return results for all sentences
    return cleaned.map(s => segmentCache.get(hashText(s)) || { normalized: s, tokens: [] });
}

/**
 * Convert LLM segmentation result to the token format used by the pipeline/UI.
 * This bridges between the LLM output shape and the existing token shape.
 *
 * @param {{normalized: string, tokens: Array}} result - LLM segmentation result
 * @returns {Array<{t: string, p: string, isWord: boolean, startChar: number, endChar: number}>}
 */
export function llmTokensToTokens(result) {
    if (!result || !result.tokens) return [];
    return result.tokens.map(tok => ({
        t: tok.text,
        p: tok.pinyin || '',
        isWord: tok.type === 'word' || tok.type === 'particle',
        startChar: tok.startChar,
        endChar: tok.endChar,
    }));
}
