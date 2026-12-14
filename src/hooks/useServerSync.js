import { useEffect, useRef, useState } from "react";
import { fetchServerTasks, putServerTasks } from "../api/tasksApi.js";
import { chooseLoadAction, isSyncState, SYNC_ACTION, SYNCED_STATE } from "../domain/syncState.js";
import { isStoredTask } from "../domain/validation.js";
import { readJsonStorage, writeJsonStorage } from "../utils/storage.js";

const SAVE_DELAY_MS = 600;
const SYNC_STATE_KEY = "studytrack_mvp_sync_state_v1";
const CONFLICT_QUESTION =
  "На сервере есть более новые задачи с другого устройства, а на этом устройстве есть неотправленные изменения.\n\n" +
  "ОК — оставить задачи этого устройства и отправить их на сервер.\n" +
  "Отмена — загрузить задачи с сервера.";

function errorState(error) {
  return { status: error.offline ? "offline" : "error", message: error.message };
}

export function useServerSync(tasks, setTasks, syncCode, setSyncCode) {
  const [sync, setSync] = useState({ status: "loading", message: "" });
  const [loadedCode, setLoadedCode] = useState(null);
  const [loadAttempt, setLoadAttempt] = useState(0);
  const syncStateRef = useRef(null);
  if (syncStateRef.current === null) {
    syncStateRef.current = readJsonStorage(SYNC_STATE_KEY, SYNCED_STATE, isSyncState);
  }

  function updateSyncState(changes) {
    syncStateRef.current = { ...syncStateRef.current, ...changes };
    writeJsonStorage(SYNC_STATE_KEY, syncStateRef.current);
  }

  useEffect(() => {
    let cancelled = false;
    setLoadedCode(null);
    setSync({ status: "loading", message: "" });

    fetchServerTasks(syncCode)
      .then((data) => {
        if (cancelled) return;
        let action = chooseLoadAction(syncStateRef.current, data.updatedAt);
        if (action === SYNC_ACTION.ASK_USER) {
          action = window.confirm(CONFLICT_QUESTION) ? SYNC_ACTION.SEND_LOCAL : SYNC_ACTION.TAKE_SERVER;
        }

        if (action === SYNC_ACTION.TAKE_SERVER) {
          setTasks(Array.isArray(data.tasks) ? data.tasks.filter(isStoredTask) : []);
          updateSyncState({ hasUnsentChanges: false, serverUpdatedAt: data.updatedAt });
          setSync({ status: "saved", message: "" });
        } else if (action === SYNC_ACTION.SEND_LOCAL) {
          updateSyncState({ serverUpdatedAt: data.updatedAt });
        } else {
          setSync({ status: "local", message: "" });
        }
        setLoadedCode(syncCode);
      })
      .catch((error) => {
        if (!cancelled) setSync(errorState(error));
      });

    return () => {
      cancelled = true;
    };
  }, [syncCode, loadAttempt, setTasks]);

  useEffect(() => {
    function retryLoad() {
      setLoadAttempt((n) => n + 1);
    }
    window.addEventListener("online", retryLoad);
    return () => window.removeEventListener("online", retryLoad);
  }, []);

  useEffect(() => {
    if (loadedCode !== syncCode || !syncStateRef.current.hasUnsentChanges) return undefined;

    let active = true;
    setSync({ status: "saving", message: "" });
    const timerId = setTimeout(() => {
      putServerTasks(syncCode, tasks)
        .then((data) => {
          if (!active) return;
          updateSyncState({ hasUnsentChanges: false, serverUpdatedAt: data.updatedAt });
          setSync({ status: "saved", message: "" });
        })
        .catch((error) => {
          if (active) setSync(errorState(error));
        });
    }, SAVE_DELAY_MS);

    return () => {
      active = false;
      clearTimeout(timerId);
    };
  }, [tasks, syncCode, loadedCode]);

  function markChanged() {
    updateSyncState({ hasUnsentChanges: true });
    if (loadedCode !== syncCode && sync.status !== "loading") {
      setLoadAttempt((n) => n + 1);
    }
  }

  function switchCode(code) {
    if (loadedCode === syncCode && syncStateRef.current.hasUnsentChanges) {
      putServerTasks(syncCode, tasks).catch(() => {});
    }
    updateSyncState(SYNCED_STATE);
    setSyncCode(code);
  }

  return { sync, markChanged, switchCode };
}
