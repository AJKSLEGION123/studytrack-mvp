export const SYNC_ACTION = {
  TAKE_SERVER: "take-server",
  SEND_LOCAL: "send-local",
  ASK_USER: "ask-user",
};

export const SYNCED_STATE = { hasUnsentChanges: false, serverUpdatedAt: null };

export function isSyncState(value) {
  return (
    Boolean(value) &&
    typeof value.hasUnsentChanges === "boolean" &&
    (value.serverUpdatedAt === null || typeof value.serverUpdatedAt === "string")
  );
}

export function chooseLoadAction(state, serverUpdatedAt) {
  if (!state.hasUnsentChanges) {
    return serverUpdatedAt ? SYNC_ACTION.TAKE_SERVER : SYNC_ACTION.SEND_LOCAL;
  }
  if (!serverUpdatedAt || serverUpdatedAt === state.serverUpdatedAt) {
    return SYNC_ACTION.SEND_LOCAL;
  }
  return SYNC_ACTION.ASK_USER;
}
