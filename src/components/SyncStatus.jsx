const SYNC_LABELS = {
  loading: "Подключаюсь к серверу…",
  local: "Пока только в браузере",
  saving: "Сохраняю…",
  saved: "Сохранено на сервере",
  offline: "Нет связи — сохранено в браузере",
  error: "Сервер не принял данные — сохранено в браузере",
};

export function SyncStatus({ sync }) {
  return (
    <span className={`sync-pill sync-${sync.status}`} role="status" title={sync.message || undefined}>
      <span className="sync-dot" aria-hidden="true" />
      {SYNC_LABELS[sync.status]}
    </span>
  );
}
