import { useEffect } from "react";
import { initials } from "../domain/account.js";
import { computeStats } from "../domain/planner.js";
import { useNow } from "../hooks/useNow.js";
import { Link, useRoute } from "../hooks/useRoute.jsx";
import { useDialogs } from "../state/dialogs.jsx";
import { usePlanner } from "../state/planner.jsx";
import { useSession } from "../state/session.jsx";
import { Banners } from "./Banners.jsx";
import { Brand } from "./Brand.jsx";
import { BookIcon, CalendarIcon, ChartIcon, ListIcon, PlanIcon, SettingsIcon } from "./Icons.jsx";
import { SyncStatus } from "./SyncStatus.jsx";
import { ThemeButton } from "./ThemeButton.jsx";
import { TimerChip } from "./TimerChip.jsx";

const NAV = [
  { href: "/app", label: "Дедлайны", Icon: ListIcon },
  { href: "/app/plan", label: "План", Icon: PlanIcon },
  { href: "/app/calendar", label: "Календарь", Icon: CalendarIcon },
  { href: "/app/subjects", label: "Предметы", Icon: BookIcon },
  { href: "/app/stats", label: "Статистика", Icon: ChartIcon },
];

function NavLinks({ urgentCount }) {
  const { path } = useRoute();
  return NAV.map(({ href, label, Icon }) => (
    <Link key={href} href={href} className="nav-link" aria-current={path === href ? "page" : undefined}>
      <Icon size={20} />
      <span>{label}</span>
      {href === "/app" && urgentCount > 0 && (
        <span className="nav-badge" title="Срочных заданий">
          {urgentCount}
        </span>
      )}
    </Link>
  ));
}

function AccountLink({ user }) {
  const { path } = useRoute();
  return (
    <Link href="/app/settings" className="account-link" aria-current={path === "/app/settings" ? "page" : undefined}>
      {user ? <span className="avatar">{initials(user.name)}</span> : <SettingsIcon size={20} />}
      <span className="account-text">
        <strong>{user ? user.name : "Настройки"}</strong>
        <small>{user ? user.group || "Настройки и аккаунт" : "Вход и данные"}</small>
      </span>
    </Link>
  );
}

/** N открывает новое задание, «/» ставит курсор в поиск. В полях и окнах клавиши работают как обычно. */
function useShortcuts() {
  const { openTaskForm } = useDialogs();
  useEffect(() => {
    function handleKeyDown(event) {
      if (event.ctrlKey || event.metaKey || event.altKey || document.querySelector("dialog[open]")) return;
      if (event.target.closest?.("input, textarea, select")) return;
      if (event.code === "KeyN") {
        event.preventDefault();
        openTaskForm();
      } else if (event.code === "Slash") {
        const search = document.getElementById("task-search");
        if (!search) return;
        event.preventDefault();
        search.focus();
      }
    }
    document.addEventListener("keydown", handleKeyDown);
    return () => document.removeEventListener("keydown", handleKeyDown);
  }, [openTaskForm]);
}

export function AppShell({ children }) {
  const { user } = useSession();
  const { tasks } = usePlanner();
  const { overdue, today } = computeStats(tasks, useNow());
  const urgentCount = overdue + today;
  useShortcuts();

  return (
    <div className="shell">
      <a href="#content" className="skip-link">
        К содержанию
      </a>
      <aside className="sidebar">
        <Brand href="/app" />
        <nav aria-label="Разделы">
          <NavLinks urgentCount={urgentCount} />
        </nav>
        <div className="sidebar-foot">
          <TimerChip />
          <div className="sidebar-row">
            <SyncStatus />
            <ThemeButton />
          </div>
          <AccountLink user={user} />
        </div>
      </aside>

      <header className="topbar">
        <Brand href="/app" />
        <SyncStatus />
        <ThemeButton />
        <AccountLink user={user} />
      </header>

      <main id="content" className="content" tabIndex={-1}>
        <Banners />
        {children}
      </main>

      <div className="mobile-dock">
        <TimerChip />
        <nav className="tabbar" aria-label="Разделы">
          <NavLinks urgentCount={urgentCount} />
        </nav>
      </div>
    </div>
  );
}
