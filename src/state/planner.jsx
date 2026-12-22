import { createContext, useContext, useEffect, useMemo, useState, useSyncExternalStore } from "react";
import { api } from "../api/client.js";
import { readJsonStorage, writeJsonStorage } from "../utils/storage.js";
import { createPlannerActions } from "./plannerActions.js";
import { createPlannerStore, SYNC } from "./plannerStore.js";
import { useSession } from "./session.jsx";

const GUEST_SETTINGS_KEY = "studytrack_guest_settings_v1";
const DEFAULT_SETTINGS = { dailyHours: 3, remindHours: 24 };
const PlannerContext = createContext(null);

function readGuestSettings() {
  const { dailyHours } = readJsonStorage(GUEST_SETTINGS_KEY, {});
  return dailyHours >= 0.5 && dailyHours <= 16 ? { ...DEFAULT_SETTINGS, dailyHours } : DEFAULT_SETTINGS;
}

export function PlannerProvider({ children }) {
  const { user, loginCount, expire, updateUser } = useSession();
  const userId = user?.id ?? null;
  // eslint-disable-next-line react-hooks/exhaustive-deps -- loginCount нужен, чтобы после входа открыть хранилище заново
  const store = useMemo(() => createPlannerStore({ userId, api }), [userId, loginCount]);
  const actions = useMemo(() => createPlannerActions(store), [store]);
  const state = useSyncExternalStore(store.subscribe, store.getState);
  const [guestSettings, setGuestSettings] = useState(readGuestSettings);

  useEffect(() => {
    store.start();
    return store.stop;
  }, [store]);

  useEffect(() => {
    if (state.sync.status === SYNC.SIGNED_OUT) expire();
  }, [state.sync.status, expire]);

  const value = useMemo(
    () => ({
      ...state,
      ...actions,
      synchronize: store.synchronize,
      discardChanges: store.discardChanges,
      wipe: store.wipe,
      settings: user ? { dailyHours: user.dailyHours, remindHours: user.remindHours } : guestSettings,
      async setDailyHours(dailyHours) {
        if (user) {
          updateUser((await api.patch("/account", { dailyHours })).user);
        } else {
          writeJsonStorage(GUEST_SETTINGS_KEY, { dailyHours });
          setGuestSettings({ ...DEFAULT_SETTINGS, dailyHours });
        }
      },
    }),
    [state, actions, store, user, guestSettings, updateUser]
  );

  return <PlannerContext value={value}>{children}</PlannerContext>;
}

export const usePlanner = () => useContext(PlannerContext);
