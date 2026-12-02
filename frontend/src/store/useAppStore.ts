import { create } from "zustand";
import { persist } from "zustand/middleware";
import type { LeaveRequest, User } from "../types";

export interface ToastItem {
  id: string;
  title: string;
  description?: string;
  variant?: "default" | "success" | "error" | "warning";
  actionLabel?: string;
  onAction?: () => void;
}

export interface QueuedRequestPayload {
  id: string;
  payload: Record<string, unknown>;
  createdAt: string;
}

interface AppState {
  token: string | null;
  user: User | null;
  theme: "system" | "light" | "dark";
  isOffline: boolean;
  queuedRequests: QueuedRequestPayload[];
  toasts: ToastItem[];
  resubmitDraft: LeaveRequest | null;
  demoPanelOpen: boolean;

  setAuth: (token: string, user: User) => void;
  setUser: (user: User) => void;
  logout: () => void;
  setTheme: (theme: "system" | "light" | "dark") => void;
  setOffline: (offline: boolean) => void;
  enqueueRequest: (payload: Record<string, unknown>) => void;
  removeQueuedRequest: (id: string) => void;
  addToast: (toast: Omit<ToastItem, "id">, durationMs?: number) => string;
  dismissToast: (id: string) => void;
  setResubmitDraft: (req: LeaveRequest | null) => void;
  setDemoPanelOpen: (open: boolean) => void;
}

export const useAppStore = create<AppState>()(
  persist(
    (set, get) => ({
      token: null,
      user: null,
      theme: "system",
      isOffline: typeof navigator !== "undefined" ? !navigator.onLine : false,
      queuedRequests: [],
      toasts: [],
      resubmitDraft: null,
      demoPanelOpen: false,

      setAuth: (token, user) => set({ token, user }),
      setUser: (user) => set({ user }),
      logout: () => set({ token: null, user: null }),
      setTheme: (theme) => set({ theme }),
      setOffline: (isOffline) => set({ isOffline }),

      enqueueRequest: (payload) =>
        set((state) => ({
          queuedRequests: [
            ...state.queuedRequests,
            { id: crypto.randomUUID(), payload, createdAt: new Date().toISOString() },
          ],
        })),

      removeQueuedRequest: (id) =>
        set((state) => ({
          queuedRequests: state.queuedRequests.filter((q) => q.id !== id),
        })),

      addToast: (toast, durationMs = 4500) => {
        const id = crypto.randomUUID();
        set((state) => ({ toasts: [...state.toasts, { ...toast, id }] }));
        if (durationMs > 0) {
          setTimeout(() => {
            get().dismissToast(id);
          }, durationMs);
        }
        return id;
      },

      dismissToast: (id) =>
        set((state) => ({ toasts: state.toasts.filter((t) => t.id !== id) })),

      setResubmitDraft: (resubmitDraft) => set({ resubmitDraft }),
      setDemoPanelOpen: (demoPanelOpen) => set({ demoPanelOpen }),
    }),
    {
      name: "leaveease-storage",
      partialize: (state) => ({
        token: state.token,
        user: state.user,
        theme: state.theme,
        queuedRequests: state.queuedRequests,
      }),
    }
  )
);
