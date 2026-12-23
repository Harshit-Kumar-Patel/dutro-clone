import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import type { StepId } from './content';

export interface UserGuidePrefs {
  on: boolean;
  welcomed: boolean;
  viewed: StepId[];
  folded: Partial<Record<StepId, boolean>>;
  lastStep?: StepId;
}

export const DEFAULT_USER_GUIDE: UserGuidePrefs = {
  on: true,
  welcomed: false,
  viewed: [],
  folded: {},
  lastStep: 'details',
};

interface GuideState {
  byUser: Record<string, UserGuidePrefs>;
  peekStep: StepId | null;
  finishOpen: boolean;
  setOn: (userId: string, on: boolean) => void;
  setWelcomed: (userId: string, welcomed: boolean) => void;
  markViewed: (userId: string, stepId: StepId) => void;
  setFolded: (userId: string, stepId: StepId, folded: boolean) => void;
  setLastStep: (userId: string, stepId: StepId) => void;
  setPeekStep: (stepId: StepId | null) => void;
  setFinishOpen: (open: boolean) => void;
  reset: () => void;
}

export const useGuide = create<GuideState>()(
  persist(
    (set, get) => ({
      byUser: {},
      peekStep: null,
      finishOpen: false,

      setOn: (userId, on) => {
        const cur = get().byUser[userId] ?? DEFAULT_USER_GUIDE;
        set({
          byUser: { ...get().byUser, [userId]: { ...cur, on } },
          ...(on ? { peekStep: null } : {}),
        });
      },

      setWelcomed: (userId, welcomed) => {
        const cur = get().byUser[userId] ?? DEFAULT_USER_GUIDE;
        set({ byUser: { ...get().byUser, [userId]: { ...cur, welcomed } } });
      },

      markViewed: (userId, stepId) => {
        const cur = get().byUser[userId] ?? DEFAULT_USER_GUIDE;
        if (cur.viewed.includes(stepId)) return;
        set({
          byUser: { ...get().byUser, [userId]: { ...cur, viewed: [...cur.viewed, stepId] } },
        });
      },

      setFolded: (userId, stepId, folded) => {
        const cur = get().byUser[userId] ?? DEFAULT_USER_GUIDE;
        set({
          byUser: {
            ...get().byUser,
            [userId]: { ...cur, folded: { ...cur.folded, [stepId]: folded } },
          },
        });
      },

      setLastStep: (userId, lastStep) => {
        const cur = get().byUser[userId] ?? DEFAULT_USER_GUIDE;
        if (cur.lastStep === lastStep) return;
        set({
          byUser: { ...get().byUser, [userId]: { ...cur, lastStep } },
        });
      },
      setPeekStep: (peekStep) => set({ peekStep }),
      setFinishOpen: (finishOpen) => set({ finishOpen }),
      reset: () => set({ byUser: {}, peekStep: null, finishOpen: false }),
    }),
    {
      name: 'dutro-guide',
      version: 1,
      partialize: (s) => ({ byUser: s.byUser }),
    },
  ),
);

export function guideForUser(byUser: Record<string, UserGuidePrefs>, userId: string | null): UserGuidePrefs {
  if (!userId || !byUser[userId]) return DEFAULT_USER_GUIDE;
  return { ...DEFAULT_USER_GUIDE, ...byUser[userId] };
}
