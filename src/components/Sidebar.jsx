import { BellIcon, CheckSquareIcon } from "./Icons.jsx";

export function Sidebar({ activeView, onNavigate, urgentCount, telegram, onOpenTelegram }) {
  return (
    <aside className="sidebar">
      <div className="brand">
        <div className="brand-mark">
          <CheckSquareIcon size={20} />
        </div>
        <div>
          <div className="brand-title">StudyTrack</div>
          <div className="brand-sub">Умный трекер дедлайнов</div>
        </div>
      </div>

      <nav className="nav-list">
        <button
          type="button"
          className={`nav-item ${activeView === "tasks" ? "active" : ""}`}
          onClick={() => onNavigate("tasks")}
        >
          <span>Мои дедлайны</span>
          {urgentCount > 0 && <span className="nav-badge">{urgentCount}</span>}
        </button>
        <button
          type="button"
          className={`nav-item ${activeView === "subjects" ? "active" : ""}`}
          onClick={() => onNavigate("subjects")}
        >
          <span>Сводка по предметам</span>
        </button>
      </nav>

      <div className="sidebar-footer">
        <div className={`tg-widget ${telegram.connected ? "connected" : ""}`}>
          <div className="tg-status">
            <BellIcon size={15} />
            <span>
              {telegram.connected ? `TG: ${telegram.handle}` : "Telegram не указан"}
            </span>
          </div>
          <div style={{ color: "var(--text-muted)", marginBottom: 6 }}>
            {telegram.connected
              ? `Напоминание за ${telegram.leadHours} ч до сдачи`
              : "Укажите @username и время напоминаний"}
          </div>
          <button type="button" className="tg-link" onClick={onOpenTelegram}>
            {telegram.connected ? "Изменить настройки" : "Настроить напоминания"}
          </button>
        </div>

        <div className="user-pill">
          <div className="avatar">ПТ</div>
          <div>
            <div style={{ fontWeight: 600, fontSize: 13 }}>Тё Павел</div>
            <div style={{ fontSize: 12, color: "var(--text-muted)" }}>ITSTEP · MVP Sprint</div>
          </div>
        </div>
      </div>
    </aside>
  );
}
