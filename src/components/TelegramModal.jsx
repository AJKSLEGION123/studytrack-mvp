import { useState } from "react";
import { Modal } from "./Modal.jsx";

export function TelegramModal({ telegram, onSave, onClose }) {
  const [handle, setHandle] = useState(telegram.handle || "@pavel_student");
  const [leadHours, setLeadHours] = useState(telegram.leadHours || 24);
  const [err, setErr] = useState("");

  function handleConnect(e) {
    e.preventDefault();
    const clean = handle.trim();
    if (!clean.startsWith("@") || clean.length < 4) {
      setErr("Укажите Telegram username в формате @username");
      return;
    }
    onSave({ connected: true, handle: clean, leadHours: Number(leadHours) });
    onClose();
  }

  return (
    <Modal title="Настройка уведомлений Telegram" onClose={onClose}>
      <form onSubmit={handleConnect}>
        <div className="form-group">
          <label htmlFor="tg-handle">Ваш Telegram @username</label>
          <input
            id="tg-handle"
            className={err ? "err" : ""}
            value={handle}
            onChange={(e) => setHandle(e.target.value)}
          />
          {err && <div className="err-text">{err}</div>}
        </div>

        <div className="form-group">
          <label htmlFor="tg-hours">За сколько часов напоминать</label>
          <select
            id="tg-hours"
            value={leadHours}
            onChange={(e) => setLeadHours(Number(e.target.value))}
          >
            <option value={3}>За 3 часа</option>
            <option value={12}>За 12 часов</option>
            <option value={24}>За 24 часа</option>
            <option value={48}>За 2 дня</option>
          </select>
        </div>

        <div className="modal-actions">
          {telegram.connected && (
            <button
              type="button"
              className="btn btn-danger"
              onClick={() => {
                onSave({ ...telegram, connected: false });
                onClose();
              }}
            >
              Отключить
            </button>
          )}
          <button type="button" className="btn btn-secondary" onClick={onClose}>
            Отмена
          </button>
          <button type="submit" className="btn btn-primary">
            Сохранить настройки
          </button>
        </div>
      </form>
    </Modal>
  );
}
