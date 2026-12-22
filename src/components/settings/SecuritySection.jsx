import { useEffect, useState } from "react";
import { api } from "../../api/client.js";
import { PASSWORD_MIN, passwordError } from "../../domain/account.js";
import { formatDateTime, plural } from "../../domain/dates.js";
import { useAsyncAction } from "../../hooks/useAsyncAction.js";
import { navigate } from "../../hooks/useRoute.jsx";
import { useDialogs } from "../../state/dialogs.jsx";
import { usePlanner } from "../../state/planner.jsx";
import { useSession } from "../../state/session.jsx";
import { useToast } from "../../state/toasts.jsx";
import { disablePush, getPushEndpoint } from "../../utils/push.js";
import { Dialog } from "../Dialog.jsx";
import { FormError, PasswordField } from "../Field.jsx";
import { DeviceIcon } from "../Icons.jsx";
import { RecoveryCode } from "../RecoveryCode.jsx";
import { Section } from "./Section.jsx";

/** Окно, действие в котором нужно подтвердить паролем. */
function PasswordForm({ title, action, submitLabel, tone = "btn-primary", onClose, children }) {
  const { user } = useSession();
  return (
    <Dialog title={title} onClose={onClose} keepOnBackdrop>
      <form
        onSubmit={(event) => {
          event.preventDefault();
          action.run();
        }}
      >
        <input type="email" name="email" autoComplete="username" value={user.email} readOnly hidden />
        {children}
        <FormError>{action.error}</FormError>
        <div className="dialog-actions">
          <button type="button" className="btn btn-secondary" onClick={onClose}>
            Отмена
          </button>
          <button type="submit" className={`btn ${tone}`} disabled={action.isBusy}>
            {action.isBusy ? "Подождите…" : submitLabel}
          </button>
        </div>
      </form>
    </Dialog>
  );
}

function ChangePassword({ onClose }) {
  const { user, updateUser } = useSession();
  const [current, setCurrent] = useState("");
  const [next, setNext] = useState("");
  const [code, setCode] = useState("");
  const save = useAsyncAction(async () => {
    const problem = passwordError(next, user.email);
    if (problem) throw new Error(problem);
    const saved = await api.post("/account/password", { current, next, endpoint: await getPushEndpoint() });
    updateUser(saved.user);
    setCode(saved.recoveryCode);
  });
  if (code) {
    return (
      <Dialog title="Пароль изменён" onClose={onClose} keepOnBackdrop>
        <p>Прежний код восстановления больше не работает. Вот новый.</p>
        <RecoveryCode code={code} email={user.email} onDone={onClose} />
      </Dialog>
    );
  }
  return (
    <PasswordForm title="Сменить пароль" action={save} submitLabel="Сменить пароль" onClose={onClose}>
      <p>На других устройствах нужно будет войти заново. Адрес календаря сменится, Telegram отключится: их можно подключить снова.</p>
      <PasswordField label="Текущий пароль" autoComplete="current-password" value={current} onChange={setCurrent} required />
      <PasswordField
        label="Новый пароль"
        hint={`Не короче ${PASSWORD_MIN} символов.`}
        autoComplete="new-password"
        value={next}
        onChange={setNext}
        required
      />
    </PasswordForm>
  );
}

function NewRecoveryCode({ onClose }) {
  const { user } = useSession();
  const [password, setPassword] = useState("");
  const [code, setCode] = useState("");
  const create = useAsyncAction(async () => setCode((await api.post("/account/recovery-code", { password })).recoveryCode));
  if (code) {
    return (
      <Dialog title="Новый код восстановления" onClose={onClose} keepOnBackdrop>
        <RecoveryCode code={code} email={user.email} onDone={onClose} />
      </Dialog>
    );
  }
  return (
    <PasswordForm title="Новый код восстановления" action={create} submitLabel="Создать код" onClose={onClose}>
      <p>Код поможет войти, если вы забудете пароль. Старый код перестанет работать.</p>
      <PasswordField label="Ваш пароль" autoComplete="current-password" value={password} onChange={setPassword} required />
    </PasswordForm>
  );
}

function DeleteAccount({ onClose }) {
  const { tasks, wipe } = usePlanner();
  const { forgetUser } = useSession();
  const showToast = useToast();
  const [password, setPassword] = useState("");
  const remove = useAsyncAction(async () => {
    await api.delete("/account", { password });
    await disablePush().catch(() => {});
    wipe();
    forgetUser();
    showToast("Аккаунт и все данные удалены");
    navigate("/", { replace: true });
  });
  return (
    <PasswordForm title="Удалить аккаунт?" action={remove} submitLabel="Удалить аккаунт" tone="btn-danger" onClose={onClose}>
      <p>Удалятся {plural(tasks.length, "задание", "задания", "заданий")}, предметы, ссылки и напоминания. Вернуть их будет нельзя.</p>
      <PasswordField
        label="Введите пароль, чтобы подтвердить"
        autoComplete="current-password"
        value={password}
        onChange={setPassword}
        required
      />
    </PasswordForm>
  );
}

function Sessions() {
  const showToast = useToast();
  const [sessions, setSessions] = useState([]);
  const load = useAsyncAction(async () => setSessions((await api.get("/account/sessions")).sessions));
  const closeOthers = useAsyncAction(async () => {
    await api.delete("/account/sessions", { endpoint: await getPushEndpoint() });
    showToast("На других устройствах вы вышли из аккаунта");
    await load.run();
  });
  useEffect(() => {
    load.run();
    // eslint-disable-next-line react-hooks/exhaustive-deps -- загрузить один раз при открытии
  }, []);

  return (
    <div className="setting-stack">
      <strong>Где выполнен вход</strong>
      <FormError>{load.error || closeOthers.error}</FormError>
      <ul className="devices">
        {sessions.map((session, index) => (
          <li key={index}>
            <DeviceIcon />
            <span>{session.device}</span>
            <span className="muted small">{session.current ? "это устройство" : `активность: ${formatDateTime(session.lastSeenAt)}`}</span>
          </li>
        ))}
      </ul>
      {sessions.length > 1 && (
        <div className="button-row">
          <button type="button" className="btn btn-secondary" onClick={closeOthers.run} disabled={closeOthers.isBusy}>
            Выйти на других устройствах
          </button>
        </div>
      )}
    </div>
  );
}

export function SecuritySection() {
  const { sync, wipe } = usePlanner();
  const { signOut, forgetUser } = useSession();
  const { confirm } = useDialogs();
  const [Opened, setOpened] = useState(null);
  const open = (Component) => () => setOpened(() => Component);

  const leave = useAsyncAction(async () => {
    const canLeave =
      !sync.pending ||
      (await confirm({
        title: "Выйти и потерять изменения?",
        text: `Ещё не отправлено: ${plural(sync.pending, "изменение", "изменения", "изменений")}. Дождитесь надписи «Сохранено» или выйдите без них.`,
        confirmLabel: "Выйти без сохранения",
        cancelLabel: "Остаться",
      }));
    if (!canLeave) return;
    await signOut().catch((error) => {
      throw new Error(`Вы ещё не вышли. ${error.message}`);
    });
    wipe();
    forgetUser();
    navigate("/", { replace: true });
  });

  return (
    <Section title="Вход и безопасность">
      <div className="button-row">
        <button type="button" className="btn btn-secondary" onClick={open(ChangePassword)}>
          Сменить пароль
        </button>
        <button type="button" className="btn btn-secondary" onClick={open(NewRecoveryCode)}>
          Новый код восстановления
        </button>
      </div>
      <Sessions />
      <FormError>{leave.error}</FormError>
      <div className="button-row">
        <button type="button" className="btn btn-secondary" onClick={leave.run} disabled={leave.isBusy}>
          Выйти
        </button>
        <button type="button" className="btn btn-ghost-danger" onClick={open(DeleteAccount)}>
          Удалить аккаунт
        </button>
      </div>
      {Opened && <Opened onClose={() => setOpened(null)} />}
    </Section>
  );
}
