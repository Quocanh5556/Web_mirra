'use client';
import { useState, useEffect, useCallback } from 'react';

/**
 * Hook to manage Fullscreen API for a given container ref.
 * Returns { isFullscreen, enterFullscreen, exitFullscreen, toggleFullscreen }
 */
export function useFullscreen(containerRef) {
    const [isFullscreen, setIsFullscreen] = useState(false);

    useEffect(() => {
        const handleChange = () => {
            const fsEl =
                document.fullscreenElement ||
                document.webkitFullscreenElement ||
                null;
            setIsFullscreen(fsEl != null && fsEl === containerRef.current);
        };

        document.addEventListener('fullscreenchange', handleChange);
        document.addEventListener('webkitfullscreenchange', handleChange);
        return () => {
            document.removeEventListener('fullscreenchange', handleChange);
            document.removeEventListener('webkitfullscreenchange', handleChange);
        };
    }, [containerRef]);

    const enterFullscreen = useCallback(() => {
        const el = containerRef.current;
        if (!el) return;
        if (el.requestFullscreen) {
            el.requestFullscreen();
        } else if (el.webkitRequestFullscreen) {
            el.webkitRequestFullscreen();
        }
    }, [containerRef]);

    const exitFullscreen = useCallback(() => {
        if (document.exitFullscreen) {
            document.exitFullscreen();
        } else if (document.webkitExitFullscreen) {
            document.webkitExitFullscreen();
        }
    }, []);

    const toggleFullscreen = useCallback(() => {
        if (isFullscreen) {
            exitFullscreen();
        } else {
            enterFullscreen();
        }
    }, [isFullscreen, enterFullscreen, exitFullscreen]);

    return { isFullscreen, enterFullscreen, exitFullscreen, toggleFullscreen };
}
