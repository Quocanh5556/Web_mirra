'use client';
import { useState, useEffect, useRef, useCallback } from 'react';
import { useLearnStore } from '@/lib/store';
import { useFullscreen } from '@/lib/useFullscreen';
import SubtitleOverlay from './SubtitleOverlay';
import LookupPipe from './LookupPipe';

// ═══════════════ HELPERS ═══════════════

function extractVideoId(url) {
  const m = url.match(
    /(?:youtube\.com\/watch\?v=|youtu\.be\/|youtube\.com\/embed\/|youtube\.com\/shorts\/)([a-zA-Z0-9_-]{11})/
  );
  return m ? m[1] : null;
}

function formatTime(seconds) {
  const m = Math.floor(seconds / 60);
  const s = Math.floor(seconds % 60);
  return `${m}:${s.toString().padStart(2, '0')}`;
}

// ═══════════════ YOUTUBE PLAYER HOOK ═══════════════

function useYouTubePlayer(videoId) {
  const playerRef = useRef(null);
  const [ready, setReady] = useState(false);
  const [currentTime, setCurrentTime] = useState(0);

  useEffect(() => {
    if (!videoId) return;

    // Load YouTube IFrame API
    if (!window.YT) {
      const tag = document.createElement('script');
      tag.src = 'https://www.youtube.com/iframe_api';
      document.head.appendChild(tag);
    }

    function initPlayer() {
      if (playerRef.current) {
        playerRef.current.destroy();
      }
      playerRef.current = new window.YT.Player('yt-player', {
        videoId,
        playerVars: {
          autoplay: 0,
          modestbranding: 1,
          rel: 0,
          cc_load_policy: 0,
          fs: 0,
        },
        events: {
          onReady: () => setReady(true),
        },
      });
    }

    if (window.YT && window.YT.Player) {
      initPlayer();
    } else {
      window.onYouTubeIframeAPIReady = initPlayer;
    }

    return () => {
      if (playerRef.current) {
        try { playerRef.current.destroy(); } catch { }
      }
    };
  }, [videoId]);

  // Poll currentTime
  useEffect(() => {
    if (!ready) return;
    const interval = setInterval(() => {
      if (playerRef.current && playerRef.current.getCurrentTime) {
        setCurrentTime(playerRef.current.getCurrentTime());
      }
    }, 200);
    return () => clearInterval(interval);
  }, [ready]);

  const seekTo = useCallback((time) => {
    if (playerRef.current && playerRef.current.seekTo) {
      playerRef.current.seekTo(time, true);
    }
  }, []);

  const togglePlay = useCallback(() => {
    if (!playerRef.current || !playerRef.current.getPlayerState) return;
    const state = playerRef.current.getPlayerState();
    if (state === 1) {
      playerRef.current.pauseVideo();
    } else {
      playerRef.current.playVideo();
    }
  }, []);

  return { currentTime, seekTo, togglePlay, ready };
}

// ═══════════════ TOAST COMPONENT ═══════════════

function Toast({ message, type, onClose }) {
  useEffect(() => {
    const t = setTimeout(onClose, 3000);
    return () => clearTimeout(t);
  }, [onClose]);

  return (
    <div className={`toast ${type}`}>
      {type === 'success' ? '✅' : '❌'} {message}
    </div>
  );
}

// ═══════════════ SUBTITLE RENDERER ═══════════════

function SubtitleRenderer({ subtitles, currentTime, onTokenClick }) {
  const active = subtitles.find(s => currentTime >= s.start && currentTime <= s.end);

  if (!subtitles.length) {
    return (
      <div className="subtitle-panel">
        <div className="subtitle-empty">
          Subtitles will appear here when the video is processed
        </div>
      </div>
    );
  }

  if (!active) {
    return (
      <div className="subtitle-panel">
        <div className="subtitle-empty animate-pulse">▶ Playing — waiting for next subtitle…</div>
      </div>
    );
  }

  if (active.lang === 'zh') {
    return (
      <div className="subtitle-panel active animate-fade-in" key={active.id}>
        <div className="subtitle-line subtitle-chinese">
          {active.tokens && active.tokens.length > 0
            ? active.tokens.map((tok, i) => (
              tok.isWord ? (
                <span
                  key={i}
                  className="token"
                  onClick={() => onTokenClick(tok.t, {
                    context: active.text,
                    clickIndex: tok.startChar,
                  })}
                  title={tok.p}
                >
                  {tok.t}
                </span>
              ) : (
                <span key={i} className="token-punct">{tok.t}</span>
              )
            ))
            : active.text}
        </div>
        {active.pinyin && (
          <div className="subtitle-line subtitle-pinyin">{active.pinyin}</div>
        )}
        {active.vi && (
          <div className="subtitle-line subtitle-vietnamese">{active.vi}</div>
        )}
      </div>
    );
  }

  return (
    <div className="subtitle-panel active animate-fade-in" key={active.id}>
      <div className="subtitle-line subtitle-original">{active.text}</div>
    </div>
  );
}

// ═══════════════ SUBTITLE TIMELINE ═══════════════

function SubtitleTimeline({ subtitles, currentTime, onSeek }) {
  const containerRef = useRef(null);
  const activeRef = useRef(null);
  const [followMode, setFollowMode] = useState(true);
  const programmaticScrollRef = useRef(false);
  const scrollTimeoutRef = useRef(null);

  // Detect user manual scroll → pause follow mode temporarily
  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    const handleScroll = () => {
      if (programmaticScrollRef.current) return; // ignore our own scrolls
      setFollowMode(false);
      clearTimeout(scrollTimeoutRef.current);
      scrollTimeoutRef.current = setTimeout(() => setFollowMode(true), 5000);
    };

    container.addEventListener('scroll', handleScroll, { passive: true });
    return () => {
      container.removeEventListener('scroll', handleScroll);
      clearTimeout(scrollTimeoutRef.current);
    };
  }, []);

  // Auto-scroll ONLY inside the container, never the page
  useEffect(() => {
    if (!followMode || !activeRef.current || !containerRef.current) return;

    const container = containerRef.current;
    const item = activeRef.current;
    const containerRect = container.getBoundingClientRect();
    const itemRect = item.getBoundingClientRect();

    const isVisible =
      itemRect.top >= containerRect.top &&
      itemRect.bottom <= containerRect.bottom;

    if (!isVisible) {
      const scrollTarget =
        item.offsetTop - container.offsetTop - container.clientHeight / 2 + item.clientHeight / 2;

      programmaticScrollRef.current = true;
      container.scrollTo({ top: scrollTarget, behavior: 'smooth' });
      // Reset flag after scroll settles
      setTimeout(() => { programmaticScrollRef.current = false; }, 400);
    }
  }, [currentTime, followMode]);

  return (
    <div className="subtitle-timeline" ref={containerRef}>
      <div className="timeline-follow-toggle">
        <button
          className={`follow-btn ${followMode ? 'active' : ''}`}
          onClick={() => setFollowMode(f => !f)}
          title={followMode ? 'Auto-follow ON — click to pause' : 'Auto-follow OFF — click to resume'}
        >
          {followMode ? '📍 Following' : '⏸ Paused'}
        </button>
      </div>
      {subtitles.map((s) => {
        const isActive = currentTime >= s.start && currentTime <= s.end;
        return (
          <div
            key={s.id}
            ref={isActive ? activeRef : null}
            className={`timeline-item ${isActive ? 'active' : ''}`}
            onClick={() => onSeek(s.start)}
          >
            <span className="timeline-time">{formatTime(s.start)}</span>
            <span className="timeline-text">
              {s.lang === 'zh' ? (
                <span className="zh">{s.text}</span>
              ) : (
                s.text
              )}
            </span>
          </div>
        );
      })}
    </div>
  );
}

// ═══════════════ LOOKUP PANEL ═══════════════

function LookupPanel({ word, onSave, onLookupAlt, onClear }) {
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(false);
  const [saved, setSaved] = useState(false);
  const requestIdRef = useRef(0);

  useEffect(() => {
    if (!word) { setData(null); setLoading(false); return; }
    setSaved(false);
    setLoading(true);

    // Increment request ID so stale responses are ignored
    const thisRequest = ++requestIdRef.current;

    // Support both plain string and { word, context, clickIndex }
    const payload = (word && typeof word === 'object')
      ? { word: word.word, context: word.context, clickIndex: word.clickIndex }
      : { word };

    fetch('/api/lookup', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    })
      .then(r => r.json())
      .then(result => {
        if (thisRequest === requestIdRef.current) setData(result);
      })
      .catch(() => {
        if (thisRequest === requestIdRef.current) setData(null);
      })
      .finally(() => {
        if (thisRequest === requestIdRef.current) setLoading(false);
      });
  }, [word]);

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
    });
  };

  // Guard BEFORE accessing .word — typeof null === 'object' in JS!
  if (!word) {
    return (
      <div className="lookup-panel">
        <h3>📖 Word Lookup</h3>
        <div className="lookup-empty">
          <div className="icon">🔍</div>
          <p>Click any Chinese word in the subtitles to look it up</p>
        </div>
      </div>
    );
  }

  const displayWord = (word && typeof word === 'object') ? word.word : word;

  // Expand/contract: adjust selection boundaries within the subtitle context
  const handleExpand = (direction) => {
    if (!word || typeof word !== 'object' || !word.context) return;
    const ctx = word.context;
    const currentStart = word.clickIndex;
    const currentEnd = (word.endIndex != null) ? word.endIndex : currentStart + (displayWord?.length || 1);

    let newStart = currentStart;
    let newEnd = currentEnd;

    if (direction === 'left' && newStart > 0) newStart--;
    if (direction === 'right' && newEnd < ctx.length) newEnd++;

    const newWord = ctx.slice(newStart, newEnd);
    onLookupAlt?.({ word: newWord, context: ctx, clickIndex: newStart, endIndex: newEnd });
  };

  if (loading) {
    return (
      <div className="lookup-panel">
        <div className="lookup-panel-header">
          <h3>📖 Word Lookup</h3>
          {onClear && (
            <button className="btn-clear-word" onClick={onClear} title="Clear selection (Esc)">✕</button>
          )}
        </div>
        <div className="lookup-empty">
          <div className="spinner" style={{ margin: '0 auto' }} />
        </div>
      </div>
    );
  }

  if (!data) {
    return (
      <div className="lookup-panel">
        <div className="lookup-panel-header">
          <h3>📖 Word Lookup</h3>
          {onClear && (
            <button className="btn-clear-word" onClick={onClear} title="Clear selection (Esc)">✕</button>
          )}
        </div>
        <div className="lookup-empty">
          <p>No entry found for &quot;{displayWord}&quot;</p>
        </div>
      </div>
    );
  }

  return (
    <div className="lookup-panel animate-fade-in">
      <div className="lookup-panel-header">
        <h3>📖 Word Lookup</h3>
        {onClear && (
          <button className="btn-clear-word" onClick={onClear} title="Clear selection (Esc)">✕</button>
        )}
      </div>
      <div className="lookup-word-display">
        <div className="lookup-word-zh">{data.word}</div>
        <div className="lookup-word-pinyin">{data.pinyin}</div>
        <div className="lookup-word-meaning">
          {data.vietnamese || data.meanings?.[0] || ''}
        </div>
        {word && typeof word === 'object' && word.context && (
          <div className="lookup-expand-controls">
            <button className="expand-btn" onClick={() => handleExpand('left')} title="Expand left">◀</button>
            <span className="expand-label">Adjust selection</span>
            <button className="expand-btn" onClick={() => handleExpand('right')} title="Expand right">▶</button>
          </div>
        )}
      </div>

      {data.meanings && data.meanings.length > 0 && (
        <div className="lookup-meanings">
          <h4>Meanings</h4>
          {data.meanings.map((m, i) => (
            <div key={i} className="meaning-item">{m}</div>
          ))}
        </div>
      )}

      {data.alternatives && data.alternatives.length > 0 && (
        <div className="lookup-alternatives">
          <h4>Related Words</h4>
          {data.alternatives.map((alt, i) => (
            <button
              key={i}
              className="alt-word-btn"
              onClick={() => onLookupAlt?.(alt.word)}
            >
              <span className="alt-zh">{alt.word}</span>
              <span className="alt-pinyin">{alt.pinyin}</span>
              <span className="alt-meaning">{alt.meaning}</span>
            </button>
          ))}
        </div>
      )}

      {data.examples && data.examples.length > 0 && (
        <div className="lookup-examples">
          <h4>Examples</h4>
          {data.examples.map((ex, i) => (
            <div key={i} className="example-card">
              <div className="example-zh">{ex.zh}</div>
              <div className="example-pinyin">{ex.pinyin}</div>
              <div className="example-vi">{ex.vi}</div>
            </div>
          ))}
        </div>
      )}

      <button
        className={`btn-save-word ${saved ? 'saved' : ''}`}
        onClick={handleSave}
        disabled={saved}
      >
        {saved ? '✅ Saved!' : '💾 Save to Vocabulary'}
      </button>
    </div>
  );
}

// ═══════════════ MOBILE BOTTOM SHEET ═══════════════

function LookupBottomSheet({ word, onSave, onLookupAlt, onClose }) {
  if (!word) return null;

  return (
    <>
      <div className="lookup-backdrop" onClick={onClose} />
      <div className="lookup-bottom-sheet">
        <div className="bottom-sheet-handle" />
        <LookupPanel
          word={word}
          onSave={onSave}
          onLookupAlt={onLookupAlt}
          onClear={onClose}
        />
      </div>
    </>
  );
}

// ═══════════════ MAIN PAGE ═══════════════

export default function HomePage() {
  // ── Zustand store (persisted) ──
  const url = useLearnStore((s) => s.url);
  const setUrl = useLearnStore((s) => s.setUrl);
  const videoId = useLearnStore((s) => s.videoId);
  const setVideoId = useLearnStore((s) => s.setVideoId);
  const jobId = useLearnStore((s) => s.jobId);
  const setJobId = useLearnStore((s) => s.setJobId);
  const subtitles = useLearnStore((s) => s.subtitles);
  const setSubtitles = useLearnStore((s) => s.setSubtitles);
  const lookupWord = useLearnStore((s) => s.lookupWord);
  const setLookupWord = useLearnStore((s) => s.setLookupWord);
  const processing = useLearnStore((s) => s.processing);
  const setProcessing = useLearnStore((s) => s.setProcessing);
  const status = useLearnStore((s) => s.status);
  const setStatus = useLearnStore((s) => s.setStatus);
  const error = useLearnStore((s) => s.error);
  const setError = useLearnStore((s) => s.setError);
  const focusMode = useLearnStore((s) => s.focusMode);
  const toggleFocusMode = useLearnStore((s) => s.toggleFocusMode);

  // ── Local state (ephemeral, no need to persist) ──
  const [toast, setToast] = useState(null);
  const [isMobile, setIsMobile] = useState(false);
  const [showMobileLookup, setShowMobileLookup] = useState(false);

  // ── Fullscreen ──
  const fsContainerRef = useRef(null);
  const pipeRef = useRef(null);
  const { isFullscreen, toggleFullscreen, exitFullscreen } = useFullscreen(fsContainerRef);

  // ── Click-outside-to-close for LookupPipe in fullscreen ──
  useEffect(() => {
    if (!isFullscreen || !lookupWord) return;

    const handler = (e) => {
      // Don't close if clicking inside the pipe
      if (pipeRef.current && pipeRef.current.contains(e.target)) return;
      // Don't close if clicking on a subtitle token (it will open/replace the pipe)
      if (e.target.closest && e.target.closest('.fs-token')) return;
      // Don't close if clicking on toolbar controls
      if (e.target.closest && e.target.closest('.fs-subtitle-toolbar')) return;
      // Click was outside → close pipe
      setLookupWord(null);
    };

    // Use a small delay so the token click that opened the pipe doesn't
    // immediately trigger this handler in the same event cycle
    const timer = setTimeout(() => {
      const container = fsContainerRef.current;
      if (container) {
        container.addEventListener('pointerdown', handler);
      }
    }, 0);

    return () => {
      clearTimeout(timer);
      const container = fsContainerRef.current;
      if (container) {
        container.removeEventListener('pointerdown', handler);
      }
    };
  }, [isFullscreen, lookupWord, setLookupWord]);

  const { currentTime, seekTo, togglePlay, ready } = useYouTubePlayer(videoId);

  // ── Responsive detection ──
  useEffect(() => {
    const mql = window.matchMedia('(max-width: 1023px)');
    setIsMobile(mql.matches);
    const handler = (e) => setIsMobile(e.matches);
    mql.addEventListener('change', handler);
    return () => mql.removeEventListener('change', handler);
  }, []);

  // ── Keyboard shortcuts ──
  useEffect(() => {
    const handler = (e) => {
      // Don't fire shortcuts when typing in inputs
      if (e.target.tagName === 'INPUT' || e.target.tagName === 'TEXTAREA') return;

      switch (e.key) {
        case ' ':
          e.preventDefault();
          togglePlay();
          break;
        case 'j':
        case 'ArrowLeft':
          e.preventDefault();
          seekTo(Math.max(0, currentTime - 5));
          break;
        case 'k':
        case 'ArrowRight':
          e.preventDefault();
          seekTo(currentTime + 5);
          break;
        case 'Escape':
          // Cascade: close pipe → exit fullscreen → clear word
          if (isFullscreen && lookupWord) {
            setLookupWord(null);
          } else if (isFullscreen) {
            exitFullscreen();
          } else {
            setLookupWord(null);
            setShowMobileLookup(false);
          }
          break;
        case 'f':
          // F = fullscreen only (not panel toggle)
          e.preventDefault();
          if (isFullscreen) {
            exitFullscreen();
          } else if (videoId) {
            toggleFullscreen();
          }
          break;
        case 'l':
          // L = toggle lookup panel (normal mode only)
          if (!isFullscreen) {
            e.preventDefault();
            toggleFocusMode();
          }
          break;
      }
    };

    window.addEventListener('keydown', handler);
    return () => window.removeEventListener('keydown', handler);
  }, [currentTime, seekTo, togglePlay, setLookupWord, toggleFocusMode, isFullscreen, lookupWord, exitFullscreen, toggleFullscreen, videoId]);

  // ── Process button handler ──
  const handleProcess = async () => {
    setError('');
    const vid = extractVideoId(url.trim());
    if (!vid) {
      setError('Please enter a valid YouTube URL');
      return;
    }

    // If we already have subtitles for this video, skip re-fetch
    if (vid === videoId && subtitles.length > 0) {
      return;
    }

    setVideoId(vid);
    setProcessing(true);
    setSubtitles([]);
    setStatus(null);

    try {
      const res = await fetch('/api/process', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ url: url.trim() }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error);

      if (data.cached) {
        // Already processed, fetch subtitles directly
        await fetchSubtitles(vid);
        setProcessing(false);
        return;
      }

      setJobId(data.jobId);
    } catch (err) {
      setError(err.message);
      setProcessing(false);
    }
  };

  // ── Poll job status ──
  useEffect(() => {
    if (!jobId) return;
    const interval = setInterval(async () => {
      try {
        const res = await fetch(`/api/job/${jobId}`);
        const data = await res.json();
        setStatus(data);

        if (data.status === 'done') {
          clearInterval(interval);
          await fetchSubtitles(data.videoId);
          setProcessing(false);
          setToast({ message: 'Video processed successfully!', type: 'success' });
        } else if (data.status === 'error') {
          clearInterval(interval);
          setError(data.error || 'Processing failed');
          setProcessing(false);
        }
      } catch { }
    }, 1500);
    return () => clearInterval(interval);
  }, [jobId]);

  // ── Fetch subtitles ──
  const fetchSubtitles = async (vid) => {
    try {
      const res = await fetch(`/api/video/${vid}/subtitles`);
      if (res.ok) {
        const data = await res.json();
        setSubtitles(data);
      }
    } catch { }
  };

  // ── Handle token click (word lookup) ──
  const handleTokenClick = (word, ctx) => {
    setLookupWord({ word, ...ctx });
    if (isMobile) setShowMobileLookup(true);
  };

  const videoSectionClass = [
    'video-section',
    focusMode ? 'focus-mode' : '',
  ].filter(Boolean).join(' ');

  return (
    <main className="app-container">
      {/* Hero Section */}
      <section className="hero-section">
        <h2>Learn Chinese from YouTube</h2>
        <p>
          Paste a link, get synchronized subtitles with Pinyin and Vietnamese translation.
          Click any word to look it up instantly.
        </p>

        <div className="input-section">
          <div className="url-input-wrapper">
            <input
              type="text"
              placeholder="Paste a YouTube URL here…  e.g. https://youtube.com/watch?v=..."
              value={url}
              onChange={(e) => setUrl(e.target.value)}
              onKeyDown={(e) => e.key === 'Enter' && handleProcess()}
            />
            <button
              className="btn-process"
              onClick={handleProcess}
              disabled={processing || !url.trim()}
            >
              {processing ? (
                <>
                  <span className="spinner" /> Processing…
                </>
              ) : (
                <>🚀 Process</>
              )}
            </button>
          </div>
        </div>

        {/* Error message */}
        {error && (
          <div className="error-message">⚠️ {error}</div>
        )}

        {/* Progress bar */}
        {processing && status && (
          <div className="progress-section">
            <div className="progress-bar-container">
              <div
                className="progress-bar-fill"
                style={{ width: `${status.progress || 0}%` }}
              />
            </div>
            <div className="progress-status">
              <span className="status-text">{status.status || 'Starting…'}</span>
              <span className="status-percent">{status.progress || 0}%</span>
            </div>
          </div>
        )}
      </section>

      {/* Video + Subtitles + Lookup */}
      {videoId && (
        <section className={videoSectionClass + ' animate-fade-in'}>
          <div className="video-main">
            <div className={`fs-container ${isFullscreen ? 'is-fullscreen' : ''}`} ref={fsContainerRef}>
              <div className="video-player-wrapper">
                <div id="yt-player" />
              </div>

              {/* Fullscreen toggle button */}
              <button
                className="fs-btn-toggle"
                onClick={toggleFullscreen}
                title={isFullscreen ? 'Exit fullscreen (F)' : 'Enter fullscreen (F)'}
              >
                {isFullscreen ? '⊡' : '⛶'}
              </button>

              {/* Fullscreen overlays — rendered inside fs-container so they stay visible */}
              {isFullscreen && subtitles.length > 0 && (
                <>
                  <SubtitleOverlay
                    subtitles={subtitles}
                    currentTime={currentTime}
                    onTokenClick={handleTokenClick}
                  />
                  <LookupPipe
                    ref={pipeRef}
                    word={lookupWord}
                    onClear={() => setLookupWord(null)}
                    onSave={() =>
                      setToast({ message: 'Word saved to vocabulary!', type: 'success' })
                    }
                  />
                </>
              )}
            </div>

            {/* Normal (non-fullscreen) subtitle panel + timeline */}
            {!isFullscreen && (
              <>
                <SubtitleRenderer
                  subtitles={subtitles}
                  currentTime={currentTime}
                  onTokenClick={handleTokenClick}
                />
                {subtitles.length > 0 && (
                  <SubtitleTimeline
                    subtitles={subtitles}
                    currentTime={currentTime}
                    onSeek={seekTo}
                  />
                )}
              </>
            )}
          </div>

          {/* Desktop lookup panel */}
          {!isMobile && (
            <div className="lookup-column">
              <LookupPanel
                word={lookupWord}
                onSave={() =>
                  setToast({ message: 'Word saved to vocabulary!', type: 'success' })
                }
                onLookupAlt={(altWord) => setLookupWord(altWord)}
                onClear={() => setLookupWord(null)}
              />
              <button
                className="btn-focus-mode"
                onClick={toggleFocusMode}
                title={focusMode ? 'Show lookup panel (L)' : 'Hide lookup panel (L)'}
              >
                {focusMode ? '◀ Show Lookup' : '▶ Hide Lookup'}
              </button>
              {/* Keyboard hints */}
              <div className="kbd-hints">
                <span className="kbd-hint"><kbd>Space</kbd> Play/Pause</span>
                <span className="kbd-hint"><kbd>J</kbd>/<kbd>←</kbd> -5s</span>
                <span className="kbd-hint"><kbd>K</kbd>/<kbd>→</kbd> +5s</span>
                <span className="kbd-hint"><kbd>Esc</kbd> Clear</span>
                <span className="kbd-hint"><kbd>L</kbd> Toggle Lookup</span>
                <span className="kbd-hint"><kbd>F</kbd> Fullscreen</span>
              </div>
            </div>
          )}
        </section>
      )}

      {/* Mobile bottom sheet */}
      {isMobile && showMobileLookup && (
        <LookupBottomSheet
          word={lookupWord}
          onSave={() =>
            setToast({ message: 'Word saved to vocabulary!', type: 'success' })
          }
          onLookupAlt={(altWord) => setLookupWord(altWord)}
          onClose={() => {
            setShowMobileLookup(false);
            setLookupWord(null);
          }}
        />
      )}

      {/* Toast notification */}
      {toast && (
        <Toast
          message={toast.message}
          type={toast.type}
          onClose={() => setToast(null)}
        />
      )}
    </main>
  );
}
