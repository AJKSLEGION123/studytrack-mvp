import { createDemoSubjects, createDemoTasks } from "../data/demoTasks.js";
import { acknowledge, EMPTY_OUTBOX, enqueue, isOutbox, overlay, pendingCount, takeBatch } from "../domain/outbox.js";
import { missingSubjects } from "../domain/subjects.js";
import { findSubjectError, normalizeSubject, restoreStoredTasks } from "../domain/validation.js";
import { createId } from "../utils/createId.js";
import { readJsonStorage, removeStorage, writeJsonStorage } from "../utils/storage.js";

const GUEST_TASKS_KEY = "studytrack_mvp_tasks_v1";
const GUEST_SUBJECTS_KEY = "studytrack_guest_subjects_v1";
const SAVE_DELAY_MS = 400;
const RETRY_DELAYS_MS = [3_000, 10_000, 30_000, 60_000];
const REFRESH_AFTER_MS = 60_000;
const MAX_LOAD_ATTEMPTS = 3;

export const SYNC = {
  LOCAL: "LOCAL",
  LOADING: "LOADING",
  SAVING: "SAVING",
  SAVED: "SAVED",
  OFFLINE: "OFFLINE",
  FAILED: "FAILED",
  REJECTED: "REJECTED",
  SIGNED_OUT: "SIGNED_OUT",
};

function restoreData(stored) {
  const tasks = restoreStoredTasks(stored?.tasks);
  const subjects = (Array.isArray(stored?.subjects) ? stored.subjects : [])
    .filter((subject) => !findSubjectError(subject))
    .map(normalizeSubject);
  return { tasks, subjects: [...subjects, ...missingSubjects(tasks, subjects, createId)] };
}

/** Данные без аккаунта. `null` — на этом устройстве ещё ничего не меняли. */
export function readGuestData() {
  const tasks = readJsonStorage(GUEST_TASKS_KEY, null, Array.isArray);
  return tasks && restoreData({ tasks, subjects: readJsonStorage(GUEST_SUBJECTS_KEY, []) });
}

export function clearGuestData() {
  removeStorage(GUEST_TASKS_KEY);
  removeStorage(GUEST_SUBJECTS_KEY);
}

function guestStorage() {
  return {
    keys: [GUEST_TASKS_KEY, GUEST_SUBJECTS_KEY],
    read: () => readGuestData() ?? { tasks: createDemoTasks(), subjects: createDemoSubjects() },
    write: ({ tasks, subjects }) => writeJsonStorage(GUEST_TASKS_KEY, tasks) && writeJsonStorage(GUEST_SUBJECTS_KEY, subjects),
  };
}

function accountStorage(userId) {
  const key = `studytrack_data_v2_${userId}`;
  return {
    keys: [key],
    read: () => restoreData(readJsonStorage(key, null)),
    write: (data) => writeJsonStorage(key, data),
  };
}

/**
 * Хранилище заданий. С аккаунтом: правка сразу видна на экране и попадает в очередь, очередь уходит на сервер.
 * Без аккаунта: всё лежит в localStorage. React подписывается через `useSyncExternalStore`.
 */
export function createPlannerStore({ userId = null, api }) {
  const storage = userId ? accountStorage(userId) : guestStorage();
  const outboxKey = `studytrack_outbox_v2_${userId}`;
  const listeners = new Set();

  let outbox = userId ? readJsonStorage(outboxKey, EMPTY_OUTBOX, isOutbox) : EMPTY_OUTBOX;
  let isOutboxStored = true;
  let isDataStored = true;
  let state = { ...storage.read(), isStored: true, sync: { status: userId ? SYNC.LOADING : SYNC.LOCAL, pending: pendingCount(outbox), message: "" } };
  let timer = null;
  let failures = 0;
  let refreshedAt = 0;
  let isActive = false;
  let isWiped = false;
  // Запросы идут по одному: ответ на старый запрос не может затереть более новый.
  let queue = Promise.resolve();

  function setState(patch) {
    state = { ...state, ...patch };
    listeners.forEach((listener) => listener());
  }

  function setSync(status, message = "") {
    setState({ sync: { status, message, pending: pendingCount(outbox) } });
  }

  function setData(data) {
    // Ответ мог прийти уже после выхода из аккаунта: на диск он попасть не должен.
    if (!isWiped) isDataStored = storage.write(data);
    setState({ tasks: data.tasks, subjects: data.subjects, isStored: isDataStored && isOutboxStored });
  }

  function setOutbox(next) {
    outbox = next;
    isOutboxStored = !isWiped && writeJsonStorage(outboxKey, next);
  }

  /** Очередь общая для всех вкладок, поэтому перед каждым изменением берём её свежую версию. */
  function readSharedOutbox() {
    if (isOutboxStored) outbox = readJsonStorage(outboxKey, outbox, isOutbox);
    return outbox;
  }

  function schedule(delay, options) {
    clearTimeout(timer);
    if (isActive) timer = setTimeout(() => synchronize(options), delay);
  }

  /**
   * Выполняет запрос и сообщает, не менялась ли за это время очередь. Если менялась, соседняя вкладка могла
   * сохранить правку уже после того, как сервер прочитал список, и такой ответ показывать нельзя.
   */
  async function requestSnapshot(request) {
    const before = JSON.stringify(readSharedOutbox());
    const data = await request();
    return { data, isFresh: JSON.stringify(readSharedOutbox()) === before };
  }

  /** Возвращает true, если на экране уже свежий список и отдельно его запрашивать не нужно. */
  async function sendChanges() {
    let isUpToDate = false;
    for (let batch = takeBatch(readSharedOutbox()); batch.sent.length; batch = takeBatch(outbox)) {
      setSync(SYNC.SAVING);
      const { data, isFresh } = await requestSnapshot(() => api.post("/planner/changes", batch.request));
      setOutbox(acknowledge(outbox, batch.sent));
      if (isFresh) setData(overlay(data, outbox));
      isUpToDate = isFresh;
    }
    return isUpToDate;
  }

  async function loadData() {
    for (let attempt = 0; attempt < MAX_LOAD_ATTEMPTS; attempt += 1) {
      const { data, isFresh } = await requestSnapshot(() => api.get("/planner"));
      if (isFresh) return setData(overlay(data, outbox));
    }
    return schedule(RETRY_DELAYS_MS[0], { refresh: true });
  }

  function handleFailure(error) {
    if (error.status === 401) return setSync(SYNC.SIGNED_OUT);
    if (error.status >= 400 && error.status < 500 && error.status !== 429) return setSync(SYNC.REJECTED, error.message);
    schedule(RETRY_DELAYS_MS[Math.min(failures, RETRY_DELAYS_MS.length - 1)], { refresh: true });
    failures += 1;
    return setSync(error.status ? SYNC.FAILED : SYNC.OFFLINE, error.message);
  }

  function synchronize({ refresh = false } = {}) {
    clearTimeout(timer);
    queue = queue.then(async () => {
      try {
        const hadChanges = pendingCount(readSharedOutbox()) > 0;
        const isUpToDate = await sendChanges();
        if (!isUpToDate && (refresh || hadChanges)) await loadData();
        if (refresh || hadChanges) refreshedAt = Date.now();
        failures = 0;
        setSync(SYNC.SAVED);
      } catch (error) {
        handleFailure(error);
      }
    });
    return queue;
  }

  function handleStorage(event) {
    if (event.key === outboxKey) {
      readSharedOutbox();
      setState({ sync: { ...state.sync, pending: pendingCount(outbox) } });
    } else if (storage.keys.includes(event.key)) {
      setState(storage.read());
    }
  }

  function handleReturn() {
    if (document.visibilityState === "visible" && Date.now() - refreshedAt > REFRESH_AFTER_MS) synchronize({ refresh: true });
  }

  const handleOnline = () => synchronize({ refresh: true });

  return {
    getState: () => state,
    subscribe(listener) {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },

    /** changes: `{ tasks: [[id, task | null]], subjects: [[id, subject | null]] }` */
    apply(changes) {
      const known = state;
      if (userId) setOutbox(enqueue(readSharedOutbox(), changes, known));
      setData(overlay(known, enqueue(EMPTY_OUTBOX, changes, known)));
      if (!userId) return;
      setSync(state.sync.status === SYNC.SIGNED_OUT ? SYNC.SIGNED_OUT : SYNC.SAVING);
      if (state.sync.status !== SYNC.SIGNED_OUT) schedule(SAVE_DELAY_MS);
    },

    synchronize,

    /** Сервер отверг правки: забываем их и показываем то, что сохранено на сервере. */
    discardChanges() {
      setOutbox({ ...EMPTY_OUTBOX, rev: outbox.rev });
      return synchronize({ refresh: true });
    },

    start() {
      isActive = true;
      window.addEventListener("storage", handleStorage);
      if (!userId) return;
      window.addEventListener("online", handleOnline);
      window.addEventListener("focus", handleReturn);
      document.addEventListener("visibilitychange", handleReturn);
      synchronize({ refresh: true });
    },

    stop() {
      isActive = false;
      clearTimeout(timer);
      window.removeEventListener("storage", handleStorage);
      window.removeEventListener("online", handleOnline);
      window.removeEventListener("focus", handleReturn);
      document.removeEventListener("visibilitychange", handleReturn);
    },

    /** Стирает данные аккаунта с устройства при выходе. */
    wipe() {
      isWiped = true;
      clearTimeout(timer);
      [...storage.keys, outboxKey].forEach(removeStorage);
    },
  };
}
