import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import type { ActionDef } from './actions';

export type StudioView = 'edit' | 'live';

const defaultCollapsed = () => (typeof window !== 'undefined' ? window.innerWidth < 1280 : false);

interface StudioState {
  view: StudioView;
  inspecting: string | null;
  unregisteredDef: ActionDef | null;
  paneCollapsed: boolean;
  dirty: boolean;
  queuedInspecting: string | null;
  queuedUnregisteredDef: ActionDef | null;
  pulseAction: string | null;
  setView: (view: StudioView) => void;
  inspect: (actionId: string | null, unregisteredDef?: ActionDef | null) => void;
  setPaneCollapsed: (collapsed: boolean) => void;
  setDirty: (dirty: boolean) => void;
  setQueuedInspecting: (actionId: string | null, unregisteredDef?: ActionDef | null) => void;
  setPulse: (actionId: string | null) => void;
  close: () => void;
}

export const studioPartialize = (s: StudioState) => ({
  view: s.view,
  paneCollapsed: s.paneCollapsed,
});

export const useStudio = create<StudioState>()(
  persist(
    (set) => ({
      view: 'live',
      inspecting: null,
      unregisteredDef: null,
      paneCollapsed: defaultCollapsed(),
      dirty: false,
      queuedInspecting: null,
      queuedUnregisteredDef: null,
      pulseAction: null,
      setView: (view) =>
        set({
          view,
          ...(view === 'live'
            ? { inspecting: null, unregisteredDef: null, dirty: false, queuedInspecting: null, queuedUnregisteredDef: null }
            : {}),
        }),
      inspect: (actionId, unregisteredDef = null) =>
        set({ inspecting: actionId, unregisteredDef, queuedInspecting: null, queuedUnregisteredDef: null }),
      setPaneCollapsed: (paneCollapsed) => set({ paneCollapsed }),
      setDirty: (dirty) => set({ dirty }),
      setQueuedInspecting: (queuedInspecting, queuedUnregisteredDef = null) =>
        set({ queuedInspecting, queuedUnregisteredDef }),
      setPulse: (pulseAction) => set({ pulseAction }),
      close: () =>
        set({ inspecting: null, unregisteredDef: null, dirty: false, queuedInspecting: null, queuedUnregisteredDef: null }),
    }),
    {
      name: 'dutro-studio',
      version: 1,
      partialize: studioPartialize,
    },
  ),
);
