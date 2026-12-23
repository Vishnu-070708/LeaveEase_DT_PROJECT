import { useEffect } from "react";
import { BrowserRouter, Navigate, Route, Routes } from "react-router-dom";
import { QueryClient, QueryClientProvider, useQueryClient } from "@tanstack/react-query";
import { MotionConfig } from "framer-motion";
import { useAppStore } from "./store/useAppStore";
import { api, API_BASE_URL } from "./api/client";
import { AppShell } from "./components/AppShell";
import { DemoSwitcher } from "./components/DemoSwitcher";
import { ToastContainer } from "./components/ToastContainer";
import { LoginPage } from "./pages/LoginPage";
import { StudentHomePage } from "./pages/StudentHomePage";
import { NewRequestPage } from "./pages/NewRequestPage";
import { RequestDetailPage } from "./pages/RequestDetailPage";
import { ApproverInboxPage } from "./pages/ApproverInboxPage";
import { HodDashboardPage } from "./pages/HodDashboardPage";
import { NotificationsPage } from "./pages/NotificationsPage";
import { SecurityGatePage } from "./pages/SecurityGatePage";
import { AdminOfficePage } from "./pages/AdminOfficePage";
import { CampusMapPage } from "./pages/CampusMapPage";

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: 15_000,
      retry: 1,
    },
  },
});

function PlaceholderPage({ title }: { title: string }) {
  return (
    <div className="surface-card p-6">
      <h1 className="font-serif-heading text-2xl font-bold">{title}</h1>
      <p className="mt-2 text-sm text-[var(--text-muted)]">
        Building in the next phase — use the Demo Switcher to preview Student & Login flows now.
      </p>
    </div>
  );
}

function LiveSyncAndTheme() {
  const { theme, setOffline, queuedRequests, removeQueuedRequest, addToast, user } = useAppStore();
  const qc = useQueryClient();

  // Apply system / manual dark mode
  useEffect(() => {
    const root = document.documentElement;
    const mq = window.matchMedia("(prefers-color-scheme: dark)");
    const apply = () => {
      const dark = theme === "dark" || (theme === "system" && mq.matches);
      root.classList.toggle("dark", dark);
    };
    apply();
    mq.addEventListener("change", apply);
    return () => mq.removeEventListener("change", apply);
  }, [theme]);

  // Online / offline sync listener
  useEffect(() => {
    const syncQueue = async () => {
      setOffline(false);
      for (const item of queuedRequests) {
        try {
          await api.createRequest(item.payload as Parameters<typeof api.createRequest>[0]);
          removeQueuedRequest(item.id);
          await qc.invalidateQueries({ queryKey: ["requests"] });
          addToast({ title: "Offline request synced!", variant: "success" });
        } catch {
          // keep in queue
        }
      }
    };
    const onOffline = () => setOffline(true);
    window.addEventListener("online", syncQueue);
    window.addEventListener("offline", onOffline);
    return () => {
      window.removeEventListener("online", syncQueue);
      window.removeEventListener("offline", onOffline);
    };
  }, [queuedRequests, removeQueuedRequest, setOffline, qc, addToast]);

  // SSE subscription for live updates without page refresh
  useEffect(() => {
    if (!user) return;
    const es = new EventSource(`${API_BASE_URL}/api/events`);
    es.onmessage = () => {
      qc.invalidateQueries({ queryKey: ["requests"] });
      qc.invalidateQueries({ queryKey: ["request"] });
      qc.invalidateQueries({ queryKey: ["notifications"] });
      qc.invalidateQueries({ queryKey: ["analytics"] });
    };
    return () => es.close();
  }, [user, qc]);

  return null;
}

function ProtectedRoute({ children }: { children: React.ReactNode }) {
  const user = useAppStore((s) => s.user);
  if (!user) return <Navigate to="/login" replace />;
  return <>{children}</>;
}

export default function App() {
  return (
    <QueryClientProvider client={queryClient}>
      <MotionConfig reducedMotion="user">
        <BrowserRouter>
          <LiveSyncAndTheme />
          <ToastContainer />
          <AppShell>
            <Routes>
              <Route path="/login" element={<LoginPage />} />
              <Route
                path="/student"
                element={
                  <ProtectedRoute>
                    <StudentHomePage />
                  </ProtectedRoute>
                }
              />
              <Route
                path="/student/new"
                element={
                  <ProtectedRoute>
                    <NewRequestPage />
                  </ProtectedRoute>
                }
              />
              <Route
                path="/requests/:id"
                element={
                  <ProtectedRoute>
                    <RequestDetailPage />
                  </ProtectedRoute>
                }
              />
              <Route
                path="/approver"
                element={
                  <ProtectedRoute>
                    <ApproverInboxPage />
                  </ProtectedRoute>
                }
              />
              <Route
                path="/hod"
                element={
                  <ProtectedRoute>
                    <HodDashboardPage />
                  </ProtectedRoute>
                }
              />
              <Route
                path="/admin"
                element={
                  <ProtectedRoute>
                    <AdminOfficePage />
                  </ProtectedRoute>
                }
              />
              <Route
                path="/notifications"
                element={
                  <ProtectedRoute>
                    <NotificationsPage />
                  </ProtectedRoute>
                }
              />
              <Route
                path="/map"
                element={
                  <ProtectedRoute>
                    <CampusMapPage />
                  </ProtectedRoute>
                }
              />
              <Route path="/gate" element={<SecurityGatePage />} />
              <Route path="*" element={<Navigate to="/login" replace />} />
            </Routes>
          </AppShell>
          <DemoSwitcher />
        </BrowserRouter>
      </MotionConfig>
    </QueryClientProvider>
  );
}
