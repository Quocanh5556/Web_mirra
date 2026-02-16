'use client';
import { useState, useRef, useEffect } from 'react';

/**
 * SubtitleOverlay — fullscreen-only overlay pinned inside the fs container.
 *
 * Props:
 *   subtitles      - array of subtitle objects
 *   currentTime    - current video playback time
 *   onTokenClick   - (word, ctx) => void
 */
export default function SubtitleOverlay({ subtitles, currentTime, onTokenClick }) {
    // ── Overlay settings ──
    const [fontSize, setFontSize] = useState(28);
    const [opacity, setOpacity] = useState(0.85);
    const [visible, setVisible] = useState(true);
    const [showToolbar, setShowToolbar] = useState(false);

    // ── Drag state ──
    const [pos, setPos] = useState({ x: 0, y: 0 });
    const dragging = useRef(false);
    const dragStart = useRef({ x: 0, y: 0 });
    const dragHandleRef = useRef(null);

    // Only allow drag from the drag-handle, NOT from tokens or toolbar
    const onPointerDown = (e) => {
        // Only start drag if the pointer target is the drag handle
        if (!dragHandleRef.current?.contains(e.target)) return;
        dragging.current = true;
        dragStart.current = { x: e.clientX - pos.x, y: e.clientY - pos.y };
        e.currentTarget.setPointerCapture(e.pointerId);
    };

    const onPointerMove = (e) => {
        if (!dragging.current) return;
        setPos({
            x: e.clientX - dragStart.current.x,
            y: e.clientY - dragStart.current.y,
        });
    };

    const onPointerUp = () => {
        dragging.current = false;
    };

    // ── Keyboard zoom ──
    useEffect(() => {
        const handler = (e) => {
            if (e.target.tagName === 'INPUT' || e.target.tagName === 'TEXTAREA') return;
            if (e.key === '=' || e.key === '+') {
                e.preventDefault();
                setFontSize((s) => Math.min(60, s + 2));
            } else if (e.key === '-') {
                e.preventDefault();
                setFontSize((s) => Math.max(14, s - 2));
            }
        };
        window.addEventListener('keydown', handler);
        return () => window.removeEventListener('keydown', handler);
    }, []);

    // ── Find active subtitle ──
    const active = subtitles.find((s) => currentTime >= s.start && currentTime <= s.end);

    if (!visible) {
        return (
            <div className="fs-subtitle-toggle-only">
                <button
                    className="fs-btn-show-subs"
                    onClick={() => setVisible(true)}
                    title="Show subtitles"
                >
                    💬
                </button>
            </div>
        );
    }

    return (
        <div
            className="fs-subtitle-overlay"
            style={{
                '--fs-drag-x': `${pos.x}px`,
                '--fs-drag-y': `${pos.y}px`,
                '--fs-sub-opacity': opacity,
                '--fs-sub-fontsize': `${fontSize}px`,
            }}
            onPointerDown={onPointerDown}
            onPointerMove={onPointerMove}
            onPointerUp={onPointerUp}
            onMouseEnter={() => setShowToolbar(true)}
            onMouseLeave={() => setShowToolbar(false)}
        >
            {/* Toolbar — shown on hover */}
            <div className={`fs-subtitle-toolbar ${showToolbar ? 'visible' : ''}`}>
                <div className="fs-toolbar-control">
                    <label>Size</label>
                    <input
                        type="range"
                        min="14"
                        max="60"
                        value={fontSize}
                        onChange={(e) => setFontSize(Number(e.target.value))}
                    />
                    <span>{fontSize}px</span>
                </div>
                <div className="fs-toolbar-control">
                    <label>Opacity</label>
                    <input
                        type="range"
                        min="20"
                        max="100"
                        value={Math.round(opacity * 100)}
                        onChange={(e) => setOpacity(Number(e.target.value) / 100)}
                    />
                </div>
                <button
                    className="fs-toolbar-btn"
                    onClick={() => setVisible(false)}
                    title="Hide subtitles"
                >
                    ✕
                </button>
            </div>

            {/* Subtitle content — tokens are clickable */}
            <div className="fs-subtitle-content">
                {!active ? (
                    <div className="fs-subtitle-waiting">▶ waiting for subtitle…</div>
                ) : active.lang === 'zh' ? (
                    <>
                        <div className="fs-subtitle-zh" style={{ fontSize: `${fontSize}px` }}>
                            {active.tokens && active.tokens.length > 0
                                ? active.tokens.map((tok, i) =>
                                    tok.isWord ? (
                                        <span
                                            key={i}
                                            className="token fs-token"
                                            onClick={(e) => {
                                                e.stopPropagation();
                                                onTokenClick(tok.t, {
                                                    context: active.text,
                                                    clickIndex: tok.startChar,
                                                });
                                            }}
                                            title={tok.p}
                                        >
                                            {tok.t}
                                        </span>
                                    ) : (
                                        <span key={i} className="token-punct">{tok.t}</span>
                                    )
                                )
                                : active.text}
                        </div>
                        {active.pinyin && (
                            <div className="fs-subtitle-pinyin">{active.pinyin}</div>
                        )}
                        {active.vi && (
                            <div className="fs-subtitle-vi">{active.vi}</div>
                        )}
                    </>
                ) : (
                    <div className="fs-subtitle-original" style={{ fontSize: `${fontSize * 0.7}px` }}>
                        {active.text}
                    </div>
                )}
            </div>

            {/* Drag handle — only this area starts drag */}
            <div className="fs-drag-hint" ref={dragHandleRef}>⠿ drag</div>
        </div>
    );
}
