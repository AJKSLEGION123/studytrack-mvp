import test from "node:test";
import assert from "node:assert/strict";
import { chooseLoadAction, isSyncState, SYNC_ACTION, SYNCED_STATE } from "../src/domain/syncState.js";

const SAVED_AT = "2026-12-14T10:00:00.000Z";
const LATER = "2026-12-14T11:00:00.000Z";

test("without unsent changes the server copy wins, an empty server keeps the browser list", () => {
  assert.equal(chooseLoadAction(SYNCED_STATE, SAVED_AT), SYNC_ACTION.TAKE_SERVER);
  assert.equal(chooseLoadAction({ hasUnsentChanges: false, serverUpdatedAt: SAVED_AT }, LATER), SYNC_ACTION.TAKE_SERVER);
  assert.equal(chooseLoadAction(SYNCED_STATE, null), SYNC_ACTION.LOCAL_ONLY);
});

test("unsent changes are sent when nobody else changed the server copy", () => {
  assert.equal(chooseLoadAction({ hasUnsentChanges: true, serverUpdatedAt: SAVED_AT }, SAVED_AT), SYNC_ACTION.SEND_LOCAL);
  assert.equal(chooseLoadAction({ hasUnsentChanges: true, serverUpdatedAt: null }, null), SYNC_ACTION.SEND_LOCAL);
});

test("unsent changes and a newer server copy from another device ask the user", () => {
  assert.equal(chooseLoadAction({ hasUnsentChanges: true, serverUpdatedAt: SAVED_AT }, LATER), SYNC_ACTION.ASK_USER);
  assert.equal(chooseLoadAction({ hasUnsentChanges: true, serverUpdatedAt: null }, SAVED_AT), SYNC_ACTION.ASK_USER);
});

test("isSyncState accepts only the stored sync state shape", () => {
  assert.ok(isSyncState(SYNCED_STATE));
  assert.ok(isSyncState({ hasUnsentChanges: true, serverUpdatedAt: SAVED_AT }));
  for (const bad of [null, [], "yes", { hasUnsentChanges: "true", serverUpdatedAt: null }, { hasUnsentChanges: true }]) {
    assert.equal(isSyncState(bad), false, JSON.stringify(bad));
  }
});
