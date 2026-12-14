import test from "node:test";
import assert from "node:assert/strict";
import {
  createSyncCode,
  isValidSyncCode,
  normalizeSyncCode,
  SYNC_CODE_ALPHABET,
  validateSyncCode,
} from "../src/domain/syncCode.js";

test("createSyncCode builds ST-XXXX-XXXX-XXXX from the unambiguous alphabet", () => {
  for (let i = 0; i < 200; i += 1) {
    const code = createSyncCode();
    assert.match(code, /^ST-[A-Z2-9]{4}-[A-Z2-9]{4}-[A-Z2-9]{4}$/);
    assert.doesNotMatch(code.slice(3), /[01ILO]/);
    assert.equal(isValidSyncCode(code), true, code);
  }
});

test("createSyncCode maps random numbers onto the alphabet", () => {
  const fakeRandom = (array) => array.map((_, index) => index);
  assert.equal(createSyncCode(fakeRandom), "ST-ABCD-EFGH-JKMN");

  const lastChar = SYNC_CODE_ALPHABET.at(-1);
  const wrapAround = (array) => array.fill(SYNC_CODE_ALPHABET.length * 1000 - 1);
  assert.equal(createSyncCode(wrapAround), `ST-${lastChar.repeat(4)}-${lastChar.repeat(4)}-${lastChar.repeat(4)}`);
});

test("two generated codes are different", () => {
  assert.notEqual(createSyncCode(), createSyncCode());
});

test("normalizeSyncCode trims and uppercases user input", () => {
  assert.equal(normalizeSyncCode("  st-abcd-efgh-jkmn "), "ST-ABCD-EFGH-JKMN");
  assert.equal(normalizeSyncCode(undefined), "");
});

test("validateSyncCode accepts typed codes and rejects malformed ones", () => {
  assert.equal(validateSyncCode("st-abcd-efgh-jkmn"), "");
  for (const bad of ["", "ST-ABCD-EFGH", "ST-ABCD-EFGH-JKMNP", "XX-ABCD-EFGH-JKMN", "ST-ABCD-EFGH-JK0N", "ST-ABCD-EFGH-JKIN", "ST_ABCD_EFGH_JKMN"]) {
    assert.ok(validateSyncCode(bad), bad);
  }
});

test("isValidSyncCode is strict about type and case", () => {
  assert.equal(isValidSyncCode("ST-ABCD-EFGH-JKMN"), true);
  assert.equal(isValidSyncCode("st-abcd-efgh-jkmn"), false);
  assert.equal(isValidSyncCode(null), false);
  assert.equal(isValidSyncCode(["ST-ABCD-EFGH-JKMN"]), false);
});
