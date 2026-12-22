import { useState } from "react";

/** Запускает асинхронное действие и держит состояние кнопки: идёт ли оно и чем закончилось. */
export function useAsyncAction(action) {
  const [isBusy, setIsBusy] = useState(false);
  const [error, setError] = useState("");

  async function run(...args) {
    if (isBusy) return undefined;
    setIsBusy(true);
    setError("");
    try {
      return await action(...args);
    } catch (failure) {
      setError(failure.message);
      return undefined;
    } finally {
      setIsBusy(false);
    }
  }

  return { run, isBusy, error, setError };
}
