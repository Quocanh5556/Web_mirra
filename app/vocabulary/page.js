'use client';
import { useState, useEffect } from 'react';
import Link from 'next/link';

export default function VocabularyPage() {
    const [words, setWords] = useState([]);
    const [search, setSearch] = useState('');
    const [loading, setLoading] = useState(true);
    const [toast, setToast] = useState(null);

    const fetchWords = async (q = '') => {
        setLoading(true);
        try {
            const params = q ? `?search=${encodeURIComponent(q)}` : '';
            const res = await fetch(`/api/vocabulary${params}`);
            const data = await res.json();
            setWords(Array.isArray(data) ? data : []);
        } catch {
            setWords([]);
        }
        setLoading(false);
    };

    useEffect(() => {
        fetchWords();
    }, []);

    const handleSearch = (e) => {
        const val = e.target.value;
        setSearch(val);
        // Debounced search
        const t = setTimeout(() => fetchWords(val), 300);
        return () => clearTimeout(t);
    };

    const handleDelete = async (id) => {
        try {
            await fetch(`/api/vocabulary/${id}`, { method: 'DELETE' });
            setWords(prev => prev.filter(w => w.id !== id));
            setToast({ message: 'Word removed', type: 'success' });
            setTimeout(() => setToast(null), 3000);
        } catch { }
    };

    const totalWords = words.length;
    const zhWords = words.filter(w => /[\u4e00-\u9fff]/.test(w.word)).length;

    return (
        <main className="app-container">
            <div className="vocab-page">
                <div className="vocab-header">
                    <h2>📚 My Vocabulary</h2>
                    <div className="vocab-search">
                        <input
                            type="text"
                            placeholder="Search words, pinyin, meanings…"
                            value={search}
                            onChange={handleSearch}
                        />
                    </div>
                </div>

                <div className="vocab-stats">
                    <div className="stat-card">
                        <div className="stat-value">{totalWords}</div>
                        <div className="stat-label">Total Words</div>
                    </div>
                    <div className="stat-card">
                        <div className="stat-value">{zhWords}</div>
                        <div className="stat-label">Chinese Words</div>
                    </div>
                </div>

                {loading ? (
                    <div className="vocab-empty">
                        <div className="spinner" style={{ margin: '0 auto', width: 32, height: 32 }} />
                    </div>
                ) : words.length === 0 ? (
                    <div className="vocab-empty">
                        <div className="icon">📝</div>
                        <p>No words saved yet</p>
                        <p style={{ fontSize: '14px' }}>
                            Go to the <Link href="/" style={{ color: 'var(--accent-secondary)' }}>Learn page</Link>,
                            process a video, and click Chinese words to save them!
                        </p>
                    </div>
                ) : (
                    <div className="vocab-grid">
                        {words.map((w) => (
                            <div key={w.id} className="vocab-card">
                                <div className="vocab-card-header">
                                    <div className="vocab-card-word">{w.word}</div>
                                    <button
                                        className="vocab-card-delete"
                                        onClick={() => handleDelete(w.id)}
                                        title="Remove word"
                                    >
                                        ✕
                                    </button>
                                </div>
                                <div className="vocab-card-pinyin">{w.pinyin}</div>
                                <div className="vocab-card-meaning">{w.meaning}</div>

                                {w.examples && w.examples.length > 0 && (
                                    <div style={{ marginTop: '12px' }}>
                                        {w.examples.slice(0, 1).map((ex, i) => (
                                            <div key={i} className="example-card">
                                                <div className="example-zh">{ex.zh}</div>
                                                <div className="example-pinyin">{ex.pinyin}</div>
                                                <div className="example-vi">{ex.vi}</div>
                                            </div>
                                        ))}
                                    </div>
                                )}

                                <div className="vocab-card-meta">
                                    <span className="vocab-card-source">
                                        {w.source_video_id
                                            ? `From: ${w.source_video_id}`
                                            : w.created_at
                                                ? new Date(w.created_at).toLocaleDateString()
                                                : ''}
                                    </span>
                                    {w.tags && (
                                        <div className="vocab-card-tags">
                                            {w.tags.split(',').filter(Boolean).map((tag, i) => (
                                                <span key={i} className="tag">{tag.trim()}</span>
                                            ))}
                                        </div>
                                    )}
                                </div>
                            </div>
                        ))}
                    </div>
                )}
            </div>

            {toast && (
                <div className={`toast ${toast.type}`}>
                    {toast.type === 'success' ? '✅' : '❌'} {toast.message}
                </div>
            )}
        </main>
    );
}
