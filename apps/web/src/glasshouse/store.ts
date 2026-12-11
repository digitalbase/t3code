import { create } from "zustand";
import { persist } from "zustand/middleware";

export type GlasshousePulseTab = "machines" | "devices" | "usage";

export type GlasshouseSurface =
  | { readonly kind: "home" }
  | { readonly kind: "spaces" }
  | { readonly kind: "space"; readonly spaceKey: string }
  | { readonly kind: "pulse"; readonly tab: GlasshousePulseTab };

export type DismissReason = "done" | "handled" | "snooze" | "not_now";

export interface DismissedRecord {
  readonly reason: DismissReason;
  readonly note?: string;
  readonly dismissedAt: number;
  readonly activityStamp: string;
  readonly snoozedUntil?: number;
}

export interface SentFeedbackRecord {
  readonly label: string;
  readonly at: number;
}

interface GlasshouseState {
  readonly enabled: boolean;
  readonly surface: GlasshouseSurface;
  readonly sidebarCollapsed: boolean;
  readonly dismissedByThreadKey: Readonly<Record<string, DismissedRecord>>;
  readonly leadOverrideBySpaceKey: Readonly<Record<string, string>>;
  readonly sentRecentlyByThreadKey: Readonly<Record<string, SentFeedbackRecord>>;
  readonly focusedCardThreadKey: string | null;

  setEnabled: (enabled: boolean) => void;
  setSurface: (surface: GlasshouseSurface) => void;
  setPulseTab: (tab: GlasshousePulseTab) => void;
  toggleSidebarCollapsed: () => void;
  dismissCard: (
    threadKey: string,
    record: Omit<DismissedRecord, "dismissedAt"> & { readonly dismissedAt?: number },
  ) => void;
  undismissCard: (threadKey: string) => void;
  setLeadOverride: (spaceKey: string, threadKey: string | null) => void;
  markSentRecently: (threadKey: string, label: string) => void;
  clearSentRecently: (threadKey: string) => void;
  setFocusedCardThreadKey: (threadKey: string | null) => void;
}

const SENT_FEEDBACK_TTL_MS = 12_000;
const sentTimers = new Map<string, ReturnType<typeof setTimeout>>();

export const useGlasshouseStore = create<GlasshouseState>()(
  persist(
    (set, get) => ({
      enabled: true,
      surface: { kind: "home" },
      sidebarCollapsed: false,
      dismissedByThreadKey: {},
      leadOverrideBySpaceKey: {},
      sentRecentlyByThreadKey: {},
      focusedCardThreadKey: null,

      setEnabled: (enabled) => set({ enabled }),
      setSurface: (surface) => set({ surface }),
      setPulseTab: (tab) => set({ surface: { kind: "pulse", tab } }),
      toggleSidebarCollapsed: () => set((state) => ({ sidebarCollapsed: !state.sidebarCollapsed })),
      dismissCard: (threadKey, record) =>
        set((state) => ({
          dismissedByThreadKey: {
            ...state.dismissedByThreadKey,
            [threadKey]: {
              ...record,
              dismissedAt: record.dismissedAt ?? Date.now(),
            },
          },
        })),
      undismissCard: (threadKey) =>
        set((state) => {
          if (!(threadKey in state.dismissedByThreadKey)) return state;
          const next = { ...state.dismissedByThreadKey };
          delete next[threadKey];
          return { dismissedByThreadKey: next };
        }),
      setLeadOverride: (spaceKey, threadKey) =>
        set((state) => {
          const next = { ...state.leadOverrideBySpaceKey };
          if (threadKey === null) {
            delete next[spaceKey];
          } else {
            next[spaceKey] = threadKey;
          }
          return { leadOverrideBySpaceKey: next };
        }),
      markSentRecently: (threadKey, label) => {
        const prevTimer = sentTimers.get(threadKey);
        if (prevTimer !== undefined) clearTimeout(prevTimer);
        const at = Date.now();
        set((state) => ({
          sentRecentlyByThreadKey: {
            ...state.sentRecentlyByThreadKey,
            [threadKey]: { label, at },
          },
        }));
        const timer = setTimeout(() => {
          sentTimers.delete(threadKey);
          if (get().sentRecentlyByThreadKey[threadKey]?.at === at) {
            get().clearSentRecently(threadKey);
          }
        }, SENT_FEEDBACK_TTL_MS);
        sentTimers.set(threadKey, timer);
      },
      clearSentRecently: (threadKey) => {
        const prevTimer = sentTimers.get(threadKey);
        if (prevTimer !== undefined) {
          clearTimeout(prevTimer);
          sentTimers.delete(threadKey);
        }
        set((state) => {
          if (!(threadKey in state.sentRecentlyByThreadKey)) return state;
          const next = { ...state.sentRecentlyByThreadKey };
          delete next[threadKey];
          return { sentRecentlyByThreadKey: next };
        });
      },
      setFocusedCardThreadKey: (threadKey) => set({ focusedCardThreadKey: threadKey }),
    }),
    {
      name: "glasshouse.v1",
      partialize: (state) => ({
        enabled: state.enabled,
        sidebarCollapsed: state.sidebarCollapsed,
        dismissedByThreadKey: state.dismissedByThreadKey,
        leadOverrideBySpaceKey: state.leadOverrideBySpaceKey,
      }),
    },
  ),
);

export function useGlasshouseEnabled(): boolean {
  return useGlasshouseStore((state) => state.enabled);
}
