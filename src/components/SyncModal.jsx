import { useState } from "react";
import { normalizeSyncCode, validateSyncCode } from "../domain/syncCode.js";
import { Modal } from "./Modal.jsx";
import { SyncStatus } from "./SyncStatus.jsx";

export function SyncModal({ syncCode, sync, onChangeCode, onClose }) {
  const [input, setInput] = useState("");
  const [err, setErr] = useState("");
  const [copyNote, setCopyNote] = useState("");
  const [busy, setBusy] = useState(false);

  async function handleCopy() {
    try {
      await navigator.clipboard.writeText(syncCode);
      setCopyNote("Код скопирован.");
    } catch {
      setCopyNote("Не удалось скопировать — выделите код и скопируйте вручную.");
    }
  }

  async function handleSubmit(e) {
    e.preventDefault();
    if (busy) return;
    const code = normalizeSyncCode(input);
    const error = validateSyncCode(code) || (code === syncCode ? "Это код этого устройства." : "");
    if (error) {
      setErr(error);
      return;
    }
    const confirmed = window.confirm(
      `Подключить код ${code}? Если на сервере есть задачи с этим кодом, они заменят задачи на этом устройстве.`
    );
    if (!confirmed) return;
    setBusy(true);
    const switchError = await onChangeCode(code);
    setBusy(false);
    if (switchError) {
      setErr(switchError);
      return;
    }
    onClose();
  }

  return (
    <Modal title="Синхронизация" onClose={onClose}>
      <p className="modal-note">
        Задачи хранятся в браузере и на сервере (Vercel Blob) под анонимным кодом. Кто знает код, тот
        видит и меняет задачи, поэтому не публикуйте его.
      </p>

      <div className="sync-modal-status">
        <SyncStatus sync={sync} />
        {sync.message && <div className="err-text">{sync.message}</div>}
      </div>

      <div className="form-group">
        <div className="field-label">Код этого устройства</div>
        <div className="sync-code-row">
          <code className="sync-code">{syncCode}</code>
          <button type="button" className="btn btn-secondary" onClick={handleCopy}>
            Копировать
          </button>
        </div>
        {copyNote && <div className="field-hint">{copyNote}</div>}
      </div>

      <form onSubmit={handleSubmit} noValidate>
        <div className="form-group">
          <label htmlFor="sync-code-input">Код с другого устройства</label>
          <input
            id="sync-code-input"
            className={err ? "err" : ""}
            placeholder="ST-XXXX-XXXX-XXXX"
            autoComplete="off"
            spellCheck={false}
            value={input}
            onChange={(e) => {
              setInput(e.target.value);
              setErr("");
            }}
          />
          {err && <div className="err-text">{err}</div>}
        </div>

        <div className="modal-actions">
          <button type="button" className="btn btn-secondary" onClick={onClose}>
            Закрыть
          </button>
          <button type="submit" className="btn btn-primary" disabled={busy}>
            {busy ? "Отправляю изменения…" : "Подключить код"}
          </button>
        </div>
      </form>
    </Modal>
  );
}
