import { useState } from "react";
import { isDemoTask } from "../data/demoTasks.js";
import { plural } from "../domain/dates.js";
import { Link } from "../hooks/useRoute.jsx";
import { useDialogs } from "../state/dialogs.jsx";
import { usePlanner } from "../state/planner.jsx";
import { clearGuestData, readGuestData, SYNC } from "../state/plannerStore.js";
import { useSession } from "../state/session.jsx";
import { useToast } from "../state/toasts.jsx";
import { disablePush } from "../utils/push.js";

function Banner({ tone = "info", text, children }) {
  return (
    <div className={`notice notice-${tone} banner`}>
      <span>{text}</span>
      {children && <span className="banner-actions">{children}</span>}
    </div>
  );
}

function GuestBanner() {
  const { tasks, isStored, clearDemo } = usePlanner();
  const showToast = useToast();
  const hasDemo = tasks.some(isDemoTask);
  const isDemo = hasDemo && tasks.every(isDemoTask);
  if (!isStored) {
    return (
      <Banner tone="danger" text="Браузер не сохраняет задания: место закончилось или хранилище запрещено. Закроете вкладку, и правки пропадут.">
        <Link href="/register" className="btn btn-primary btn-small">
          Создать аккаунт
        </Link>
      </Banner>
    );
  }
  return (
    <Banner
      text={
        isDemo
          ? "Это демо с примерами. Можно всё нажимать: ничего не сломается."
          : "Вы работаете без аккаунта: задания лежат только в этом браузере."
      }
    >
      {hasDemo && (
        <button
          type="button"
          className="btn btn-secondary btn-small"
          onClick={() => showToast("Примеры убраны", { label: "Вернуть", run: clearDemo() })}
        >
          Убрать примеры
        </button>
      )}
      <Link href="/register" className="btn btn-primary btn-small">
        Создать аккаунт
      </Link>
    </Banner>
  );
}

/** После входа предлагает забрать задания, созданные на этом устройстве без аккаунта. */
function GuestImportBanner() {
  const { importData } = usePlanner();
  const showToast = useToast();
  const [guest, setGuest] = useState(readGuestData);
  const own = guest?.tasks.filter((task) => !isDemoTask(task)) ?? [];
  if (!own.length) return null;

  function finish(message) {
    clearGuestData();
    setGuest(null);
    showToast(message);
  }

  return (
    <Banner text={`На этом устройстве есть ${plural(own.length, "задание", "задания", "заданий")} без аккаунта.`}>
      <button type="button" className="btn btn-secondary btn-small" onClick={() => finish("Задания без аккаунта удалены")}>
        Удалить
      </button>
      <button
        type="button"
        className="btn btn-primary btn-small"
        onClick={() => {
          importData({ tasks: own, subjects: guest.subjects });
          finish("Задания перенесены в аккаунт");
        }}
      >
        Перенести в аккаунт
      </button>
    </Banner>
  );
}

function RejectedBanner({ message }) {
  const { discardChanges, synchronize } = usePlanner();
  const { confirm } = useDialogs();

  async function handleDiscard() {
    const isConfirmed = await confirm({
      title: "Отменить несохранённые изменения?",
      text: "Покажем то, что сохранено на сервере. Последние правки на этом устройстве пропадут.",
      confirmLabel: "Отменить изменения",
      cancelLabel: "Оставить",
    });
    if (isConfirmed) discardChanges();
  }

  return (
    <Banner tone="danger" text={`Сервер не принял последние изменения. ${message}`}>
      <button type="button" className="btn btn-secondary btn-small" onClick={handleDiscard}>
        Вернуть версию с сервера
      </button>
      <button type="button" className="btn btn-primary btn-small" onClick={() => synchronize()}>
        Отправить ещё раз
      </button>
    </Banner>
  );
}

function ExpiredBanner() {
  const { sync, wipe } = usePlanner();
  const { forgetUser } = useSession();
  const { confirm } = useDialogs();

  async function handleForget() {
    const isConfirmed = await confirm({
      title: "Убрать аккаунт с этого устройства?",
      text: sync.pending
        ? `Не отправлено: ${plural(sync.pending, "изменение", "изменения", "изменений")}. Они пропадут. Всё, что уже сохранено на сервере, останется.`
        : "Копия заданий удалится из этого браузера. На сервере всё останется.",
      confirmLabel: "Убрать",
    });
    if (!isConfirmed) return;
    await disablePush().catch(() => {});
    wipe();
    forgetUser();
  }

  return (
    <Banner tone="warning" text="Сессия закончилась. Войдите снова: правки сохранены в этом браузере и отправятся сами.">
      <button type="button" className="btn btn-secondary btn-small" onClick={handleForget}>
        Убрать аккаунт
      </button>
      <Link href="/login" className="btn btn-primary btn-small">
        Войти
      </Link>
    </Banner>
  );
}

export function Banners() {
  const { user, isExpired } = useSession();
  const { sync, isStored } = usePlanner();
  if (!user) return <GuestBanner />;
  if (isExpired) return <ExpiredBanner />;
  return (
    <>
      {!isStored && [SYNC.OFFLINE, SYNC.FAILED].includes(sync.status) && (
        <Banner tone="danger" text="Браузер не может сохранить правки на устройстве. Не закрывайте вкладку, пока они не отправятся." />
      )}
      {sync.status === SYNC.REJECTED && <RejectedBanner message={sync.message} />}
      <GuestImportBanner />
    </>
  );
}
