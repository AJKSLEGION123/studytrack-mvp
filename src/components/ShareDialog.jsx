import { useEffect, useState } from "react";
import { api } from "../api/client.js";
import { useAsyncAction } from "../hooks/useAsyncAction.js";
import { usePlanner } from "../state/planner.jsx";
import { CopyButton } from "./CopyButton.jsx";
import { Dialog } from "./Dialog.jsx";
import { FormError } from "./Field.jsx";

export function ShareDialog({ subject, onClose }) {
  const { synchronize } = usePlanner();
  const [share, setShare] = useState(undefined);

  const load = useAsyncAction(async () => {
    const { shares } = await api.get("/shares");
    setShare(shares.find((item) => item.subjectId === subject.id) ?? null);
  });
  const create = useAsyncAction(async () => {
    await synchronize(); // только что созданного предмета на сервере ещё может не быть
    setShare((await api.post("/shares", { subjectId: subject.id })).share);
  });
  const remove = useAsyncAction(async () => {
    await api.delete(`/shares/${share.token}`);
    setShare(null);
  });

  useEffect(() => {
    load.run();
    // eslint-disable-next-line react-hooks/exhaustive-deps -- загрузить один раз при открытии
  }, []);

  const url = share && `${location.origin}/share/${share.token}`;
  return (
    <Dialog title="Поделиться сроками" kicker={subject.name} onClose={onClose}>
      <p>
        По ссылке одногруппники увидят ваше имя и будущие сроки предмета: название, дату, ссылку и оценку часов. Заметки, оценки и
        потраченное время останутся только у вас.
      </p>
      <FormError>{load.error || create.error || remove.error}</FormError>
      {share === undefined && !load.error && <p className="muted">Проверяю, есть ли ссылка…</p>}
      {share && (
        <>
          <input className="link-field" readOnly value={url} aria-label="Ссылка на сроки" onFocus={(event) => event.target.select()} />
          <div className="dialog-actions">
            <button type="button" className="btn btn-ghost-danger push-left" onClick={remove.run} disabled={remove.isBusy}>
              Отключить ссылку
            </button>
            <CopyButton text={url} label="Скопировать ссылку" className="btn btn-primary" />
          </div>
        </>
      )}
      {share === null && (
        <div className="dialog-actions">
          <button type="button" className="btn btn-primary" onClick={create.run} disabled={create.isBusy}>
            {create.isBusy ? "Создаю…" : "Создать ссылку"}
          </button>
        </div>
      )}
    </Dialog>
  );
}
