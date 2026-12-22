import { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react";
import { api, setShownUser } from "../api/client.js";
import { disablePush } from "../utils/push.js";
import { readJsonStorage, removeStorage, writeJsonStorage } from "../utils/storage.js";

const USER_KEY = "studytrack_user_v2";
const NO_FEATURES = { pushKey: null, telegram: false };
const SessionContext = createContext(null);

const isUser = (value) => typeof value?.id === "string" && typeof value.email === "string";

function readUser() {
  const user = readJsonStorage(USER_KEY, null, isUser);
  setShownUser(user);
  return user;
}

/**
 * Кто вошёл. Последний пользователь хранится на устройстве, поэтому приложение открывается сразу
 * и без сети, а сервер проверяет сессию в фоне.
 */
export function SessionProvider({ children }) {
  const [user, setUserState] = useState(readUser);
  const [features, setFeatures] = useState(NO_FEATURES);
  const [isChecking, setIsChecking] = useState(true);
  const [isExpired, setIsExpired] = useState(false);
  // Меняется при каждом входе, чтобы хранилище заданий открылось заново и отправило то, что накопилось.
  const [loginCount, setLoginCount] = useState(0);

  const setUser = useCallback((next) => {
    if (next) writeJsonStorage(USER_KEY, next);
    else removeStorage(USER_KEY);
    setShownUser(next);
    setUserState(next);
  }, []);

  useEffect(() => {
    let isCurrent = true;
    api.get("/auth/session").then(
      (session) => {
        if (!isCurrent) return;
        setFeatures(session.features);
        if (session.user) setUser(session.user);
        else if (readUser()) setIsExpired(true);
        setIsChecking(false);
      },
      () => isCurrent && setIsChecking(false)
    );
    return () => {
      isCurrent = false;
    };
  }, [setUser]);

  // В соседней вкладке вошли, вышли или сменили настройки: эта вкладка показывает то же самое.
  useEffect(() => {
    const follow = (event) => {
      if (event.key !== USER_KEY && event.key !== null) return;
      setUserState(readUser());
      setIsExpired(false);
    };
    window.addEventListener("storage", follow);
    return () => window.removeEventListener("storage", follow);
  }, []);

  const value = useMemo(
    () => ({
      user,
      features,
      isChecking,
      isExpired,
      loginCount,
      updateUser: setUser,
      expire: () => setIsExpired(true),
      signIn(next) {
        setUser(next);
        setIsExpired(false);
        setLoginCount((count) => count + 1);
      },
      /** Закрывает сессию на сервере. Если связи нет, бросает ошибку: на чужом компьютере нельзя уйти, оставив вход открытым. */
      async signOut() {
        await disablePush().catch(() => {});
        await api.post("/auth/logout");
      },
      /** Убирает пользователя с этого устройства. */
      forgetUser() {
        setUser(null);
        setIsExpired(false);
      },
    }),
    [user, features, isChecking, isExpired, loginCount, setUser]
  );

  return <SessionContext value={value}>{children}</SessionContext>;
}

export const useSession = () => useContext(SessionContext);
