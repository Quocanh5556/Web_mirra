import { execFile } from 'child_process';
import { promisify } from 'util';
import fs from 'fs';
import path from 'path';
import dns from 'dns';
dns.setDefaultResultOrder('ipv4first');

import { pinyin } from 'pinyin-pro';
import { updateJob, upsertVideo, getVideo, createChunk, getChunk, updateChunk } from './db.js';
import { segmentChinese } from './dictionary.js';

const execFileAsync = promisify(execFile);

const YTDLP = process.env.YTDLP_PATH || 'yt-dlp';
const TMP_DIR = path.join(process.cwd(), 'tmp');

// Resolve ffmpeg/ffprobe paths from FFMPEG_LOCATION env var
const FFMPEG_LOCATION = process.env.FFMPEG_LOCATION || '';
const FFMPEG_BIN = FFMPEG_LOCATION
    ? path.join(FFMPEG_LOCATION, process.platform === 'win32' ? 'ffmpeg.exe' : 'ffmpeg')
    : 'ffmpeg';
const FFPROBE_BIN = FFMPEG_LOCATION
    ? path.join(FFMPEG_LOCATION, process.platform === 'win32' ? 'ffprobe.exe' : 'ffprobe')
    : 'ffprobe';

// ──────────────────────
// Helpers
// ──────────────────────
function ensureDir(dir) {
    if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
}

export function extractVideoId(url) {
    const m = url.match(
        /(?:youtube\.com\/watch\?v=|youtu\.be\/|youtube\.com\/embed\/|youtube\.com\/shorts\/)([a-zA-Z0-9_-]{11})/
    );
    return m ? m[1] : null;
}

function isChinese(text) {
    const cjk = text.match(/[\u4e00-\u9fff\u3400-\u4dbf]/g);
    if (!cjk) return false;
    const nonSpace = text.replace(/\s/g, '');
    return nonSpace.length > 0 && cjk.length / nonSpace.length > 0.3;
}

/**
 * Pre-flight check: validate that yt-dlp, ffmpeg, and ffprobe are reachable.
 * Returns null if all OK, or an error string describing what's missing.
 */
export async function checkToolchain() {
    const missing = [];

    try {
        await execFileAsync(YTDLP, ['--version'], { timeout: 10000 });
    } catch {
        missing.push(`yt-dlp not found at "${YTDLP}". Set YTDLP_PATH in .env`);
    }

    try {
        await execFileAsync(FFMPEG_BIN, ['-version'], { timeout: 10000 });
    } catch {
        missing.push(`ffmpeg not found at "${FFMPEG_BIN}". Install ffmpeg or set FFMPEG_LOCATION in .env`);
    }

    try {
        await execFileAsync(FFPROBE_BIN, ['-version'], { timeout: 10000 });
    } catch {
        missing.push(`ffprobe not found at "${FFPROBE_BIN}". Install ffmpeg or set FFMPEG_LOCATION in .env`);
    }

    return missing.length > 0 ? missing.join('\n') : null;
}

// ──────────────────────
// Step 1: Download audio (hardened)
// ──────────────────────
async function downloadAudio(videoId, url) {
    ensureDir(TMP_DIR);
    const outPath = path.join(TMP_DIR, `${videoId}.mp3`);
    if (fs.existsSync(outPath)) return outPath;

    // Build yt-dlp args
    const args = [
        '-x', '--audio-format', 'mp3', '--audio-quality', '5',
        '-f', 'bestaudio',
        '-o', outPath,
        '--no-playlist',
        '--no-check-certificates',
        '--retries', '3',
        '--retry-sleep', '5',
        '--js-runtimes', 'node',
        '--remote-components', 'ejs:github',
    ];

    // Pass ffmpeg location so yt-dlp can do post-processing
    if (FFMPEG_LOCATION) {
        args.push('--ffmpeg-location', FFMPEG_LOCATION);
    }

    args.push(url);

    // Ensure Node.js is on subprocess PATH for JS challenge solving
    const nodeDir = path.dirname(process.execPath);
    const envPath = process.env.PATH || '';
    const subprocessEnv = {
        ...process.env,
        PATH: envPath.includes(nodeDir) ? envPath : `${nodeDir}${path.delimiter}${envPath}`,
    };

    // Retry loop with exponential backoff
    const MAX_RETRIES = 3;
    let lastError = null;

    for (let attempt = 1; attempt <= MAX_RETRIES; attempt++) {
        try {
            const { stderr } = await execFileAsync(YTDLP, args, {
                timeout: 600000, // 10 min timeout
                env: subprocessEnv,
                maxBuffer: 10 * 1024 * 1024,
            });

            // Log warnings but don't fail on them
            if (stderr) {
                console.warn(`yt-dlp stderr (attempt ${attempt}):`, stderr.slice(0, 500));
            }

            // Verify file was actually created
            if (fs.existsSync(outPath)) return outPath;
            throw new Error('yt-dlp completed but output file not found');
        } catch (err) {
            lastError = err;
            const stderrSnippet = err.stderr ? err.stderr.slice(0, 800) : '';

            console.error(`yt-dlp attempt ${attempt}/${MAX_RETRIES} failed:`, err.message);
            if (stderrSnippet) console.error('stderr:', stderrSnippet);

            // Clean up partial download
            try { if (fs.existsSync(outPath)) fs.unlinkSync(outPath); } catch { }

            if (attempt < MAX_RETRIES) {
                const delay = 1000 * Math.pow(2, attempt);
                console.log(`Retrying in ${delay / 1000}s...`);
                await new Promise(r => setTimeout(r, delay));
            }
        }
    }

    // Build descriptive error message
    const stderrInfo = lastError?.stderr ? `\n\nDetails: ${lastError.stderr.slice(0, 500)}` : '';
    throw new Error(`yt-dlp failed after ${MAX_RETRIES} attempts: ${lastError?.message || 'Unknown error'}${stderrInfo}`);
}

// ──────────────────────
// Step 2: Transcribe
// ──────────────────────
async function transcribeAudio(audioPath) {
    const apiKey = process.env.DEEPGRAM_API_KEY;
    if (!apiKey) throw new Error('DEEPGRAM_API_KEY not set');

    // Fix: Use stream upload + duplex: 'half' to prevent 408 Timeout
    const audioStream = fs.createReadStream(audioPath);
    const params = new URLSearchParams({
        model: 'whisper-large', language: 'zh', punctuate: 'true', // Fix: 'zh' for better detection
        utterances: 'true', smart_format: 'true',
    });

    const response = await fetch(
        `https://api.deepgram.com/v1/listen?${params.toString()}`,
        {
            method: 'POST',
            headers: {
                Authorization: `Token ${apiKey}`,
                'Content-Type': 'audio/mp3',
            },
            body: audioStream,
            duplex: 'half',
        }
    );

    if (!response.ok) {
        const text = await response.text();
        throw new Error(`Deepgram error ${response.status}: ${text}`);
    }
    return response.json();
}

// ──────────────────────
// Step 3: Parse response
// ──────────────────────
function parseTranscription(dgResponse) {
    const segments = [];
    const utterances = dgResponse.results?.utterances || [];

    if (utterances.length > 0) {
        for (let i = 0; i < utterances.length; i++) {
            const u = utterances[i];
            segments.push({
                id: `seg-${i}`,
                start: u.start,
                end: u.end,
                text: u.transcript,
                words: (u.words || []).map(w => ({ word: w.word, start: w.start, end: w.end })),
                lang: u.language || null,
            });
        }
    } else {
        const channel = dgResponse.results?.channels?.[0];
        const paragraphs = channel?.alternatives?.[0]?.paragraphs?.paragraphs || [];
        let segIdx = 0;
        for (const para of paragraphs) {
            for (const sentence of para.sentences || []) {
                segments.push({
                    id: `seg-${segIdx++}`,
                    start: sentence.start, end: sentence.end,
                    text: sentence.text, words: [], lang: null,
                });
            }
        }
    }
    return segments;
}

// ──────────────────────
// Step 4: Language detect
// ──────────────────────
function detectLanguages(segments) {
    return segments.map(seg => {
        if (seg.lang && (seg.lang === 'zh' || seg.lang.startsWith('zh'))) {
            return { ...seg, lang: 'zh' };
        }
        return { ...seg, lang: isChinese(seg.text) ? 'zh' : (seg.lang || 'other') };
    });
}

// ──────────────────────
// Step 5: Enrichment
// ──────────────────────
function generatePinyin(text) {
    return pinyin(text, { toneType: 'symbol', type: 'string' });
}

function tokenizeChinese(text) {
    return segmentChinese(text);
}

async function translateToVietnamese(segments) {
    const apiKey = process.env.OPENAI_API_KEY;
    if (!apiKey) return segments.map(() => '');

    const OpenAI = (await import('openai')).default;
    const client = new OpenAI({ apiKey });
    const batchSize = 10;
    const translations = [];

    for (let i = 0; i < segments.length; i += batchSize) {
        const batch = segments.slice(i, i + batchSize);
        const prompt = batch.map((s, idx) => `${idx + 1}. ${s.text}`).join('\n');

        let retries = 0;
        while (retries < 3) {
            try {
                const response = await client.chat.completions.create({
                    model: 'gpt-4.1-mini',
                    messages: [
                        {
                            role: 'system',
                            content: 'You are a Chinese-to-Vietnamese translator. Translate each numbered Chinese sentence to Vietnamese. Return JSON: {"translations": ["translation1", "translation2", ...]}',
                        },
                        { role: 'user', content: prompt },
                    ],
                    temperature: 0.3,
                    response_format: { type: 'json_object' },
                });
                const parsed = JSON.parse(response.choices[0].message.content);
                const arr = parsed.translations || Object.values(parsed);
                translations.push(...(Array.isArray(arr) ? arr : [arr]));
                break;
            } catch (err) {
                retries++;
                if (retries >= 3) translations.push(...batch.map(() => '(translation unavailable)'));
                await new Promise(r => setTimeout(r, 1000 * retries));
            }
        }
    }
    return translations;
}

// ──────────────────────
// Main pipeline (original - for short videos)
// ──────────────────────
export async function processPipeline(jobId, videoUrl) {
    try {
        const videoId = extractVideoId(videoUrl);
        if (!videoId) throw new Error('Invalid YouTube URL');

        // Pre-flight: verify tools are available
        const toolError = await checkToolchain();
        if (toolError) throw new Error(`Missing required tools:\n${toolError}`);

        const cached = await getVideo(videoId);
        if (cached && cached.subtitle_data) {
            await updateJob(jobId, { status: 'done', progress: 100 });
            return;
        }

        // Download
        await updateJob(jobId, { status: 'downloading', progress: 10 });
        const audioPath = await downloadAudio(videoId, videoUrl);

        // Check duration — if > 10 min, use chunked pipeline
        let duration = 0;
        try {
            duration = await getAudioDuration(audioPath);
        } catch {
            // ffprobe not available, fall through to non-chunked
        }

        if (duration > 600) {
            // Long video → chunked processing
            return processPipelineChunked(jobId, videoUrl, videoId, audioPath);
        }

        // Transcribe
        await updateJob(jobId, { status: 'transcribing', progress: 30 });
        const dgResponse = await transcribeAudio(audioPath);

        // Parse & detect
        await updateJob(jobId, { status: 'processing', progress: 50 });
        let segments = parseTranscription(dgResponse);
        segments = detectLanguages(segments);

        // Enrich Chinese — Hybrid segmentation (BiMM baseline + optional LLM upgrade)
        await updateJob(jobId, { status: 'enriching', progress: 60 });
        const zhSegments = segments.filter(s => s.lang === 'zh');

        if (zhSegments.length > 0) {
            // Step 1: BiMM baseline (fast, free)
            for (const seg of zhSegments) {
                seg.pinyin = generatePinyin(seg.text);
                seg.tokens = tokenizeChinese(seg.text);
            }

            // Step 2: LLM upgrade for ambiguous segments (if API key is set)
            if (process.env.OPENAI_API_KEY) {
                try {
                    const { segmentBatchLLM, llmTokensToTokens } = await import('./segmenter-llm.js');

                    // Find segments where BiMM produced >70% single-char Chinese tokens
                    // (indicating poor dictionary coverage — worth upgrading)
                    const ambiguous = zhSegments.filter(seg => {
                        const chineseTokens = (seg.tokens || []).filter(t => t.isWord);
                        if (chineseTokens.length < 4) return false; // skip short sentences
                        const singles = chineseTokens.filter(t => t.t.length === 1).length;
                        return singles / chineseTokens.length > 0.7;
                    });

                    // Cap at 50 segments to control API cost
                    const toUpgrade = ambiguous.slice(0, 50);

                    if (toUpgrade.length > 0) {
                        console.log(`LLM segmentation: upgrading ${toUpgrade.length}/${zhSegments.length} ambiguous segments`);
                        const texts = toUpgrade.map(s => s.text);
                        const results = await segmentBatchLLM(texts);

                        for (let i = 0; i < toUpgrade.length; i++) {
                            const llmTokens = llmTokensToTokens(results[i]);
                            if (llmTokens.length > 0) {
                                toUpgrade[i].tokens = llmTokens;
                                // Update normalized text if LLM simplified Traditional chars
                                if (results[i].normalized && results[i].normalized !== toUpgrade[i].text) {
                                    toUpgrade[i].text = results[i].normalized;
                                    toUpgrade[i].pinyin = generatePinyin(results[i].normalized);
                                }
                            }
                        }
                    }
                } catch (err) {
                    console.warn('LLM segmentation failed, keeping BiMM results:', err.message);
                }
            }

            await updateJob(jobId, { status: 'translating', progress: 75 });
            const viTranslations = await translateToVietnamese(zhSegments);
            zhSegments.forEach((seg, i) => { seg.vi = viTranslations[i] || ''; });
        }

        for (const seg of segments) {
            if (seg.lang !== 'zh') {
                seg.pinyin = null;
                seg.vi = null;
                seg.tokens = null;
            }
        }

        // Save
        await updateJob(jobId, { status: 'saving', progress: 90 });
        await upsertVideo(videoId, `Video ${videoId}`, segments);

        try {
            const tmpFile = path.join(TMP_DIR, `${videoId}.mp3`);
            if (fs.existsSync(tmpFile)) fs.unlinkSync(tmpFile);
        } catch { }

        await updateJob(jobId, { status: 'done', progress: 100 });
    } catch (error) {
        console.error('Pipeline error:', error);
        await updateJob(jobId, { status: 'error', progress: 0, error: error.message });
    }
}

// ──────────────────────
// Audio duration + splitting
// ──────────────────────
const CHUNK_DURATION = 300; // 5 minutes

async function getAudioDuration(audioPath) {
    const { stdout } = await execFileAsync('ffprobe', [
        '-v', 'quiet', '-show_entries', 'format=duration',
        '-of', 'csv=p=0', audioPath,
    ], { timeout: 30000 });
    return parseFloat(stdout.trim());
}

async function splitAudio(audioPath, videoId) {
    const duration = await getAudioDuration(audioPath);
    const chunks = [];
    const chunksDir = path.join(TMP_DIR, videoId, 'chunks');
    ensureDir(chunksDir);

    for (let start = 0; start < duration; start += CHUNK_DURATION) {
        const end = Math.min(start + CHUNK_DURATION, duration);
        const chunkPath = path.join(chunksDir, `chunk_${chunks.length}.mp3`);

        await execFileAsync('ffmpeg', [
            '-i', audioPath,
            '-ss', String(start),
            '-t', String(end - start),
            '-acodec', 'copy',
            '-y', chunkPath,
        ], { timeout: 60000 });

        chunks.push({
            index: chunks.length,
            audioPath: chunkPath,
            startTime: start,
            endTime: end,
        });
    }

    return chunks;
}

// ──────────────────────
// Process a single chunk
// ──────────────────────
async function processOneChunk(chunkInfo) {
    const dgResponse = await transcribeAudio(chunkInfo.audioPath);
    let segments = parseTranscription(dgResponse);

    // Adjust timestamps by chunk offset
    const offset = chunkInfo.startTime;
    segments = segments.map((seg, idx) => ({
        ...seg,
        start: seg.start + offset,
        end: seg.end + offset,
        id: `seg-c${chunkInfo.index}-${idx}`,
    }));

    segments = detectLanguages(segments);

    const zhSegments = segments.filter(s => s.lang === 'zh');
    for (const seg of zhSegments) {
        seg.pinyin = generatePinyin(seg.text);
        seg.tokens = tokenizeChinese(seg.text);
    }

    if (zhSegments.length > 0) {
        const translations = await translateToVietnamese(zhSegments);
        zhSegments.forEach((seg, i) => { seg.vi = translations[i] || ''; });
    }

    for (const seg of segments) {
        if (seg.lang !== 'zh') {
            seg.pinyin = null; seg.vi = null; seg.tokens = null;
        }
    }

    return segments;
}

// ──────────────────────
// Chunked pipeline (for long videos)
// ──────────────────────
async function processPipelineChunked(jobId, videoUrl, videoId, audioPath) {
    try {
        // Split into chunks
        await updateJob(jobId, { status: 'splitting audio', progress: 10 });
        const chunkInfos = await splitAudio(audioPath, videoId);
        const totalChunks = chunkInfos.length;

        // Create chunk records in DB
        for (const c of chunkInfos) {
            await createChunk({
                id: `${jobId}-chunk-${c.index}`,
                jobId,
                videoId,
                chunkIndex: c.index,
                startTime: c.startTime,
                endTime: c.endTime,
                audioPath: c.audioPath,
            });
        }

        // Process each chunk sequentially (respects API rate limits)
        const allSegments = [];
        for (let i = 0; i < totalChunks; i++) {
            const chunkId = `${jobId}-chunk-${i}`;
            const chunk = await getChunk(chunkId);

            // Skip already completed chunks (resume support)
            if (chunk && chunk.status === 'done' && chunk.subtitle_data) {
                allSegments.push(...JSON.parse(chunk.subtitle_data));
                continue;
            }

            const progressBase = 15 + (i / totalChunks) * 75;
            await updateJob(jobId, {
                status: `processing chunk ${i + 1}/${totalChunks}`,
                progress: Math.round(progressBase),
            });

            try {
                const segments = await processOneChunk(chunkInfos[i]);
                await updateChunk(chunkId, {
                    status: 'done',
                    subtitle_data: JSON.stringify(segments),
                });
                allSegments.push(...segments);
            } catch (err) {
                const retries = ((chunk && chunk.retries) || 0) + 1;
                if (retries < 3) {
                    await updateChunk(chunkId, { retries, status: 'pending', error: err.message });
                    i--; // retry this chunk
                    await new Promise(r => setTimeout(r, 1000 * Math.pow(2, retries)));
                    continue;
                }
                await updateChunk(chunkId, { status: 'error', error: err.message });
                throw new Error(`Chunk ${i} failed after 3 attempts: ${err.message}`);
            }
        }

        // Re-index segment IDs globally
        allSegments.forEach((seg, idx) => { seg.id = `seg-${idx}`; });

        await updateJob(jobId, { status: 'saving', progress: 95 });
        await upsertVideo(videoId, `Video ${videoId}`, allSegments);

        // Cleanup temp files
        try {
            const chunksDir = path.join(TMP_DIR, videoId);
            fs.rmSync(chunksDir, { recursive: true, force: true });
            const tmpFile = path.join(TMP_DIR, `${videoId}.mp3`);
            if (fs.existsSync(tmpFile)) fs.unlinkSync(tmpFile);
        } catch { }

        await updateJob(jobId, { status: 'done', progress: 100 });
    } catch (error) {
        console.error('Chunked pipeline error:', error);
        await updateJob(jobId, { status: 'error', progress: 0, error: error.message });
    }
}
