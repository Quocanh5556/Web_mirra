import initSqlJs from 'sql.js';
import path from 'path';
import fs from 'fs';

const DB_PATH = path.join(process.cwd(), 'data', 'app.db');
let _db = null;
let _sqlPromise = null;

async function initDb() {
    if (_db) return _db;

    const dir = path.dirname(DB_PATH);
    if (!fs.existsSync(dir)) {
        fs.mkdirSync(dir, { recursive: true });
    }

    if (!_sqlPromise) {
        _sqlPromise = initSqlJs();
    }
    const SQL = await _sqlPromise;

    // Load existing DB file or create new
    if (fs.existsSync(DB_PATH)) {
        const buffer = fs.readFileSync(DB_PATH);
        _db = new SQL.Database(buffer);
    } else {
        _db = new SQL.Database();
    }

    // Create tables
    _db.run(`
    CREATE TABLE IF NOT EXISTS jobs (
      id TEXT PRIMARY KEY,
      video_id TEXT NOT NULL,
      status TEXT DEFAULT 'pending',
      progress INTEGER DEFAULT 0,
      error TEXT,
      created_at TEXT DEFAULT (datetime('now')),
      updated_at TEXT DEFAULT (datetime('now'))
    )
  `);

    _db.run(`
    CREATE TABLE IF NOT EXISTS videos (
      video_id TEXT PRIMARY KEY,
      title TEXT,
      subtitle_data TEXT,
      created_at TEXT DEFAULT (datetime('now'))
    )
  `);

    _db.run(`
    CREATE TABLE IF NOT EXISTS vocabulary (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      word TEXT NOT NULL,
      pinyin TEXT,
      meaning TEXT,
      examples TEXT,
      source_video_id TEXT,
      source_timestamp REAL,
      tags TEXT DEFAULT '',
      created_at TEXT DEFAULT (datetime('now'))
    )
  `);

    _db.run(`
    CREATE TABLE IF NOT EXISTS chunks (
      id TEXT PRIMARY KEY,
      job_id TEXT NOT NULL,
      video_id TEXT NOT NULL,
      chunk_index INTEGER NOT NULL,
      status TEXT DEFAULT 'pending',
      start_time REAL,
      end_time REAL,
      audio_path TEXT,
      subtitle_data TEXT,
      error TEXT,
      retries INTEGER DEFAULT 0,
      created_at TEXT DEFAULT (datetime('now')),
      updated_at TEXT DEFAULT (datetime('now'))
    )
  `);

    saveDb();
    return _db;
}

function saveDb() {
    if (!_db) return;
    try {
        const data = _db.export();
        const buffer = Buffer.from(data);
        fs.writeFileSync(DB_PATH, buffer);
    } catch (err) {
        console.error('Failed to save DB:', err);
    }
}

// Helper to get a single row
function getOne(db, sql, params = []) {
    const stmt = db.prepare(sql);
    stmt.bind(params);
    let result = null;
    if (stmt.step()) {
        result = stmt.getAsObject();
    }
    stmt.free();
    return result;
}

// Helper to get multiple rows
function getAll(db, sql, params = []) {
    const stmt = db.prepare(sql);
    stmt.bind(params);
    const results = [];
    while (stmt.step()) {
        results.push(stmt.getAsObject());
    }
    stmt.free();
    return results;
}

// ─── Job helpers ───

export async function createJob(id, videoId) {
    const db = await initDb();
    db.run('INSERT INTO jobs (id, video_id) VALUES (?, ?)', [id, videoId]);
    saveDb();
}

export async function getJob(id) {
    const db = await initDb();
    return getOne(db, 'SELECT * FROM jobs WHERE id = ?', [id]);
}

export async function updateJob(id, fields) {
    const db = await initDb();
    const sets = [];
    const vals = [];
    for (const [k, v] of Object.entries(fields)) {
        sets.push(`${k} = ?`);
        vals.push(v);
    }
    sets.push("updated_at = datetime('now')");
    vals.push(id);
    db.run(`UPDATE jobs SET ${sets.join(', ')} WHERE id = ?`, vals);
    saveDb();
}

// ─── Video helpers ───

export async function getVideo(videoId) {
    const db = await initDb();
    return getOne(db, 'SELECT * FROM videos WHERE video_id = ?', [videoId]);
}

export async function upsertVideo(videoId, title, subtitleData) {
    const db = await initDb();
    const existing = getOne(db, 'SELECT video_id FROM videos WHERE video_id = ?', [videoId]);
    if (existing) {
        db.run('UPDATE videos SET title = ?, subtitle_data = ? WHERE video_id = ?', [
            title, JSON.stringify(subtitleData), videoId
        ]);
    } else {
        db.run('INSERT INTO videos (video_id, title, subtitle_data) VALUES (?, ?, ?)', [
            videoId, title, JSON.stringify(subtitleData)
        ]);
    }
    saveDb();
}

// ─── Chunk helpers ───

export async function createChunk(data) {
    const db = await initDb();
    db.run(
        'INSERT INTO chunks (id, job_id, video_id, chunk_index, start_time, end_time, audio_path) VALUES (?, ?, ?, ?, ?, ?, ?)',
        [data.id, data.jobId, data.videoId, data.chunkIndex, data.startTime, data.endTime, data.audioPath]
    );
    saveDb();
}

export async function getChunk(id) {
    const db = await initDb();
    return getOne(db, 'SELECT * FROM chunks WHERE id = ?', [id]);
}

export async function updateChunk(id, fields) {
    const db = await initDb();
    const sets = [];
    const vals = [];
    for (const [k, v] of Object.entries(fields)) {
        sets.push(`${k} = ?`);
        vals.push(v);
    }
    sets.push("updated_at = datetime('now')");
    vals.push(id);
    db.run(`UPDATE chunks SET ${sets.join(', ')} WHERE id = ?`, vals);
    saveDb();
}

export async function getChunksByJob(jobId) {
    const db = await initDb();
    return getAll(db, 'SELECT * FROM chunks WHERE job_id = ? ORDER BY chunk_index', [jobId]);
}

// ─── Vocabulary helpers ───

export async function getVocabulary(search = '', limit = 100) {
    const db = await initDb();
    if (search) {
        const q = `%${search}%`;
        return getAll(db,
            'SELECT * FROM vocabulary WHERE word LIKE ? OR pinyin LIKE ? OR meaning LIKE ? ORDER BY id DESC LIMIT ?',
            [q, q, q, limit]
        );
    }
    return getAll(db, 'SELECT * FROM vocabulary ORDER BY id DESC LIMIT ?', [limit]);
}

export async function addVocabulary(data) {
    const db = await initDb();
    db.run(
        'INSERT INTO vocabulary (word, pinyin, meaning, examples, source_video_id, source_timestamp, tags) VALUES (?, ?, ?, ?, ?, ?, ?)',
        [
            data.word,
            data.pinyin || '',
            data.meaning || '',
            JSON.stringify(data.examples || []),
            data.sourceVideoId || null,
            data.sourceTimestamp || null,
            data.tags || '',
        ]
    );
    saveDb();
    // Get last inserted id
    const row = getOne(db, 'SELECT last_insert_rowid() as id');
    return row ? row.id : null;
}

export async function deleteVocabulary(id) {
    const db = await initDb();
    db.run('DELETE FROM vocabulary WHERE id = ?', [id]);
    saveDb();
}
