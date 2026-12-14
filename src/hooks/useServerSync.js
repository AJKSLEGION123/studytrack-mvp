import { useEffect, useRef, useState } from "react";
import { fetchServerTasks, putServerTasks } from "../api/tasksApi.js";
import { isStoredTask } from "../domain/validation.js";

const SAVE_DELAY_MS = 600;

function errorState(error) {
  return { status: error.offline ? "offline" : "error", message: error.message };
}

export function useServerSync(tasks, setTasks, syncCode) {
  const [sync, setSync] = useState({ status: "loading", message: "" });
  const [loadedCode, setLoadedCode] = useState(null);
  const savedJsonRef = useRef("");

  useEffect(() => {
    let cancelled = false;
    setSync({ status: "loading", message: "" });

    fetchServerTasks(syncCode)
      .then((data) => {
        if (cancelled) return;
        if (data.updatedAt && Array.isArray(data.tasks)) {
          const serverTasks = data.tasks.filter(isStoredTask);
          savedJsonRef.current = JSON.stringify(serverTasks);
          setTasks(serverTasks);
          setSync({ status: "saved", message: "" });
        } else {
          savedJsonRef.current = "";
        }
        setLoadedCode(syncCode);
      })
      .catch((error) => {
        if (cancelled) return;
        savedJsonRef.current = null;
        setSync(errorState(error));
        setLoadedCode(syncCode);
      });

    return () => {
      cancelled = true;
    };
  }, [syncCode, setTasks]);

  useEffect(() => {
    if (loadedCode !== syncCode) return undefined;
    const json = JSON.stringify(tasks);
    if (savedJsonRef.current === null) {
      savedJsonRef.current = json;
      return undefined;
    }
    if (json === savedJsonRef.current) return undefined;

    setSync({ status: "saving", message: "" });
    const timerId = setTimeout(() => {
      putServerTasks(syncCode, tasks)
        .then(() => {
          savedJsonRef.current = json;
          setSync({ status: "saved", message: "" });
        })
        .catch((error) => setSync(errorState(error)));
    }, SAVE_DELAY_MS);

    return () => clearTimeout(timerId);
  }, [tasks, syncCode, loadedCode]);

  return sync;
}
