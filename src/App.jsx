import { useEffect } from "react";
import { AppShell } from "./components/AppShell.jsx";
import { ErrorBoundary } from "./components/ErrorBoundary.jsx";
import { navigate, useRoute } from "./hooks/useRoute.jsx";
import { LoginPage, RecoverPage, RegisterPage } from "./pages/AuthPages.jsx";
import { CalendarPage } from "./pages/CalendarPage.jsx";
import { LandingPage } from "./pages/LandingPage.jsx";
import { NotFoundPage } from "./pages/NotFoundPage.jsx";
import { PlanPage } from "./pages/PlanPage.jsx";
import { PrivacyPage } from "./pages/PrivacyPage.jsx";
import { SettingsPage } from "./pages/SettingsPage.jsx";
import { SharePage } from "./pages/SharePage.jsx";
import { StatsPage } from "./pages/StatsPage.jsx";
import { SubjectsPage } from "./pages/SubjectsPage.jsx";
import { TasksPage } from "./pages/TasksPage.jsx";
import { DialogsProvider } from "./state/dialogs.jsx";
import { PlannerProvider } from "./state/planner.jsx";
import { readGuestData } from "./state/plannerStore.js";
import { SessionProvider, useSession } from "./state/session.jsx";
import { TimerProvider } from "./state/timer.jsx";
import { ToastProvider } from "./state/toasts.jsx";

const APP_PAGES = {
  "/app": TasksPage,
  "/app/plan": PlanPage,
  "/app/calendar": CalendarPage,
  "/app/subjects": SubjectsPage,
  "/app/stats": StatsPage,
  "/app/settings": SettingsPage,
};

const PUBLIC_PAGES = {
  "/about": LandingPage,
  "/login": LoginPage,
  "/register": RegisterPage,
  "/recover": RecoverPage,
  "/privacy": PrivacyPage,
};

/** Тех, кто уже пользуется приложением, главная сразу ведёт к дедлайнам. Описание остаётся на /about. */
function HomePage() {
  const { user } = useSession();
  const isReturning = Boolean(user) || readGuestData() !== null;
  useEffect(() => {
    if (isReturning) navigate("/app", { replace: true });
  }, [isReturning]);
  return isReturning ? null : <LandingPage />;
}

function AppPages({ path }) {
  const Page = APP_PAGES[path];
  const { user, isChecking } = useSession();
  // Ни аккаунта, ни своих заданий на устройстве нет. Ждём ответа сервера, чтобы не мигнуть демо-данными.
  if (!user && isChecking && readGuestData() === null) return <p className="splash">Открываю…</p>;
  return (
    <TimerProvider>
      <DialogsProvider>
        <AppShell>
          <ErrorBoundary key={path}>
            <Page />
          </ErrorBoundary>
        </AppShell>
      </DialogsProvider>
    </TimerProvider>
  );
}

function Routes() {
  const { path } = useRoute();
  if (path === "/") return <HomePage />;
  if (APP_PAGES[path]) return <AppPages path={path} />;
  if (path.startsWith("/share/")) return <SharePage token={path.slice("/share/".length)} />;
  const PublicPage = PUBLIC_PAGES[path] ?? NotFoundPage;
  return <PublicPage />;
}

export function App() {
  return (
    <ErrorBoundary>
      <SessionProvider>
        <ToastProvider>
          <PlannerProvider>
            <Routes />
          </PlannerProvider>
        </ToastProvider>
      </SessionProvider>
    </ErrorBoundary>
  );
}
