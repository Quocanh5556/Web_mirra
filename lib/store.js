import { create } from 'zustand';
import { persist, createJSONStorage } from 'zustand/middleware';

export const useLearnStore = create(
    persist(
        (set, get) => ({
            // ── Video state ──
            url: '',
            videoId: null,
            jobId: null,
            subtitles: [],
            lookupWord: null,
            processing: false,
            status: null,
            error: '',

            // ── UI state ──
            focusMode: false,

            // ── Actions ──
            setUrl: (url) => set({ url }),
            setVideoId: (videoId) => set({ videoId }),
            setJobId: (jobId) => set({ jobId }),
            setSubtitles: (subtitles) => set({ subtitles }),
            setLookupWord: (lookupWord) => set({ lookupWord }),
            setProcessing: (processing) => set({ processing }),
            setStatus: (status) => set({ status }),
            setError: (error) => set({ error }),
            toggleFocusMode: () => set((s) => ({ focusMode: !s.focusMode })),

            // Reset processing state without clearing cached subtitles
            resetProcessing: () => set({ processing: false, status: null, jobId: null }),

            // Full reset
            reset: () =>
                set({
                    url: '',
                    videoId: null,
                    jobId: null,
                    subtitles: [],
                    lookupWord: null,
                    processing: false,
                    status: null,
                    error: '',
                    focusMode: false,
                }),
        }),
        {
            name: 'learn-chinese-state',
            storage: createJSONStorage(() => sessionStorage),
            // Only persist the data that matters for restoration
            partialize: (state) => ({
                url: state.url,
                videoId: state.videoId,
                subtitles: state.subtitles,
                lookupWord: state.lookupWord,
                focusMode: state.focusMode,
            }),
        }
    )
);
