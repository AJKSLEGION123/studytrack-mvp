import { useState } from "react";
import { downloadFile } from "../utils/clipboard.js";
import { CopyButton } from "./CopyButton.jsx";

export function RecoveryCode({ code, email, onDone }) {
  const [isSaved, setIsSaved] = useState(false);
  const file = [
    "Код восстановления StudyTrack",
    "",
    `Email: ${email}`,
    `Код: ${code}`,
    "",
    `Восстановить пароль: ${location.origin}/recover`,
  ].join("\r\n");

  return (
    <div className="recovery">
      <p>Сохраните код восстановления: он вернёт доступ, если вы забудете пароль. Показываем его один раз.</p>
      <output className="recovery-code">{code}</output>
      <div className="button-row">
        <CopyButton text={code} label="Скопировать код" />
        <button type="button" className="btn btn-secondary" onClick={() => downloadFile("studytrack-kod.txt", file, "text/plain")}>
          Скачать файлом
        </button>
      </div>
      <label className="checkbox">
        <input type="checkbox" checked={isSaved} onChange={(event) => setIsSaved(event.target.checked)} />
        Код сохранён
      </label>
      <button type="button" className="btn btn-primary btn-wide" disabled={!isSaved} onClick={onDone}>
        Продолжить
      </button>
    </div>
  );
}
