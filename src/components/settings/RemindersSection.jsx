import { useEffect, useState } from "react";
import { api } from "../../api/client.js";
import { useAsyncAction } from "../../hooks/useAsyncAction.js";
import { useSession } from "../../state/session.jsx";
import { useToast } from "../../state/toasts.jsx";
import { disablePush, enablePush, isPushEnabled, isPushSupported } from "../../utils/push.js";
import { CopyButton } from "../CopyButton.jsx";
import { FormError } from "../Field.jsx";
import { Section } from "./Section.jsx";

function Row({ title, text, error, children }) {
  return (
    <div className="setting-row">
      <div>
        <strong>{title}</strong>
        <p className="muted small">{text}</p>
        <FormError>{error}</FormError>
      </div>
      {children && <div className="button-row">{children}</div>}
    </div>
  );
}

function PushRow({ publicKey }) {
  const showToast = useToast();
  const [isOn, setIsOn] = useState(false);
  useEffect(() => {
    isPushEnabled().then(setIsOn, () => setIsOn(false));
  }, []);

  const toggle = useAsyncAction(async () => {
    if (isOn) await disablePush();
    else await enablePush(publicKey);
    setIsOn(!isOn);
    showToast(isOn ? "Уведомления на этом устройстве выключены" : "Уведомления на этом устройстве включены");
  });
  const test = useAsyncAction(async () => {
    await api.post("/push/test");
    showToast("Отправлено. Уведомление придёт через пару секунд.");
  });

  if (!isPushSupported()) {
    return (
      <Row
        title="Уведомления в браузере"
        text="Этот браузер их не поддерживает. На iPhone добавьте сайт на экран «Домой» и откройте его оттуда."
      />
    );
  }
  return (
    <Row
      title="Уведомления в браузере"
      text="Приходят на это устройство, даже когда сайт закрыт."
      error={toggle.error || test.error}
    >
      {isOn && (
        <button type="button" className="btn btn-secondary" onClick={test.run} disabled={test.isBusy}>
          Проверить
        </button>
      )}
      <button
        type="button"
        className={`btn ${isOn ? "btn-secondary" : "btn-primary"}`}
        onClick={toggle.run}
        disabled={toggle.isBusy}
      >
        {isOn ? "Выключить" : "Включить"}
      </button>
    </Row>
  );
}

function TelegramRow() {
  const { user, updateUser } = useSession();
  const { connected, name } = user.telegram;
  const [url, setUrl] = useState("");
  const connect = useAsyncAction(async () => setUrl((await api.post("/telegram/link")).url));
  const check = useAsyncAction(async () => {
    const session = await api.get("/auth/session");
    if (session.user) updateUser(session.user);
    if (!session.user?.telegram.connected) throw new Error("Бот ещё не подключён. Нажмите в Telegram «Запустить» и проверьте снова.");
  });
  const disconnect = useAsyncAction(async () => {
    await api.delete("/telegram/link");
    setUrl("");
    updateUser({ ...user, telegram: { connected: false, name: "" } });
  });

  return (
    <Row
      title="Telegram"
      text={
        connected
          ? `Подключён${name && `: ${name}`}. Команда /tasks покажет ближайшие сроки.`
          : "Бот пришлёт напоминание в личный чат."
      }
      error={connect.error || check.error || disconnect.error}
    >
      {connected && (
        <button type="button" className="btn btn-secondary" onClick={disconnect.run} disabled={disconnect.isBusy}>
          Отключить
        </button>
      )}
      {!connected && !url && (
        <button type="button" className="btn btn-primary" onClick={connect.run} disabled={connect.isBusy}>
          Подключить
        </button>
      )}
      {!connected && url && (
        <>
          <a href={url} target="_blank" rel="noreferrer" className="btn btn-primary">
            Открыть бота
          </a>
          <button type="button" className="btn btn-secondary" onClick={check.run} disabled={check.isBusy}>
            Проверить подключение
          </button>
        </>
      )}
    </Row>
  );
}

function CalendarFeed() {
  const { user, updateUser } = useSession();
  const showToast = useToast();
  const url = `${location.origin}${user.calendarPath}`;
  const renew = useAsyncAction(async () => {
    updateUser((await api.post("/account/calendar-link")).user);
    showToast("Адрес заменён, старый больше не работает");
  });
  return (
    <div className="setting-stack">
      <strong>Подписка на календарь</strong>
      <p className="muted small">
        Сроки сами появятся в Google Календаре, на iPhone или в Outlook. В Google Календаре это «Другие календари» → «Добавить по URL».
        Адрес секретный: кто его знает, видит ваши задания.
      </p>
      <input className="link-field" readOnly value={url} aria-label="Адрес календаря" onFocus={(event) => event.target.select()} />
      <FormError>{renew.error}</FormError>
      <div className="button-row">
        <CopyButton text={url} label="Скопировать адрес" />
        <a className="btn btn-secondary" href={url.replace(/^https?:/, "webcal:")}>
          Открыть в календаре
        </a>
        <button type="button" className="btn btn-secondary" onClick={renew.run} disabled={renew.isBusy}>
          Заменить адрес
        </button>
      </div>
    </div>
  );
}

export function RemindersSection() {
  const { features } = useSession();
  return (
    <Section title="Напоминания" text="За выбранное время до срока и в момент, когда пора садиться за работу.">
      {features.pushKey && <PushRow publicKey={features.pushKey} />}
      {features.telegram && <TelegramRow />}
      <CalendarFeed />
    </Section>
  );
}
