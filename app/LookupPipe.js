'use client';
import { useState, useEffect, useRef, forwardRef } from 'react';

/**
 * LookupPipe — compact fullscreen overlay for word lookup.
 * Appears above the subtitle overlay when a token is clicked in fullscreen.
 * forwardRef so parent can attach a ref for click-outside detection.
 *
 * Props:
 *   word       - lookupWord object or null
 *   onClear    - () => void (close pipe + clear word)
 *   onSave     - () => void (toast callback)
 */
const LookupPipe = forwardRef(function LookupPipe({ word, onClear, onSave }, ref) {
    const [data, setData] = useState(null);
    const [loading, setLoading] = useState(false);
    const [saved, setSaved] = useState(false);
    const [minimized, setMinimized] = useState(false);
    const requestIdRef = useRef(0);

    // ── Fetch word data ──
    useEffect(() => {
        if (!word) {
            setData(null);
            setLoading(false);
            return;
        }
        setSaved(false);
        setMinimized(false);
        setLoading(true);

        const thisRequest = ++requestIdRef.current;
        const payload =
            word && typeof word === 'object'
                ? { word: word.word, context: word.context, clickIndex: word.clickIndex }
                : { word };

        fetch('/api/lookup', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(payload),
        })
            .then((r) => r.json())
            .then((result) => {
                if (thisRequest === requestIdRef.current) setData(result);
            })
            .catch(() => {
                if (thisRequest === requestIdRef.current) setData(null);
            })
            .finally(() => {
                if (thisRequest === requestIdRef.current) setLoading(false);
            });
    }, [word]);

    // ── Save handler — auto-close pipe after save ──
    const handleSave = () => {
        if (!data) return;
        fetch('/api/vocabulary', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
                word: data.word,
                pinyin: data.pinyin,
                meaning: data.vietnamese || data.meanings?.[0] || '',
                examples: data.examples || [],
            }),
        }).then(() => {
            setSaved(true);
            onSave?.();
            // Auto-close pipe after brief visual confirmation
            setTimeout(() => {
                onClear?.();
            }, 800);
        });
    };

    if (!word) return null;

    const displayWord =
        word && typeof word === 'object' ? word.word : word;

    // ── Minimized state ──
    if (minimized) {
        return (
            <div className="fs-lookup-pipe minimized" ref={ref}>
                <span className="pipe-word-mini">{displayWord}</span>
                {data && (
                    <span className="pipe-pinyin-mini">{data.pinyin}</span>
                )}
                <button
                    className="pipe-btn"
                    onClick={() => setMinimized(false)}
                    title="Expand"
                >
                    ▲
                </button>
                <button className="pipe-btn" onClick={onClear} title="Close (Esc)">
                    ✕
                </button>
            </div>
        );
    }

    // ── Expanded state ──
    return (
        <div className="fs-lookup-pipe" ref={ref}>
            {/* Header */}
            <div className="pipe-header">
                <span className="pipe-title">📖 Lookup</span>
                <div className="pipe-header-actions">
                    <button
                        className="pipe-btn"
                        onClick={() => setMinimized(true)}
                        title="Minimize"
                    >
                        ▼
                    </button>
                    <button className="pipe-btn" onClick={onClear} title="Close (Esc)">
                        ✕
                    </button>
                </div>
            </div>

            {/* Body */}
            {loading ? (
                <div className="pipe-body">
                    <div className="spinner" style={{ margin: '8px auto', width: 18, height: 18 }} />
                </div>
            ) : !data ? (
                <div className="pipe-body">
                    <span className="pipe-no-result">No result for &quot;{displayWord}&quot;</span>
                </div>
            ) : (
                <div className="pipe-body">
                    <div className="pipe-word">{data.word}</div>
                    <div className="pipe-pinyin">{data.pinyin}</div>
                    <div className="pipe-meaning">
                        {data.vietnamese || data.meanings?.[0] || ''}
                    </div>
                    {data.meanings && data.meanings.length > 1 && (
                        <div className="pipe-extra-meanings">
                            {data.meanings.slice(1, 3).map((m, i) => (
                                <div key={i} className="pipe-meaning-item">{m}</div>
                            ))}
                        </div>
                    )}
                    <button
                        className={`pipe-save-btn ${saved ? 'saved' : ''}`}
                        onClick={handleSave}
                        disabled={saved}
                    >
                        {saved ? '✅ Saved' : '💾 Save'}
                    </button>
                </div>
            )}
        </div>
    );
});

export default LookupPipe;
