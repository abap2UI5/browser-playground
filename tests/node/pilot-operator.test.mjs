// The AI's hands on a running app (src/pilot/ai-operator.mjs) and the line its
// steps go out on (src/pilot/frame-drive.mjs), without a browser: what a step
// does when the reader presses Stop, or closes the app, while it is under way.
import { test } from "node:test";
import assert from "node:assert/strict";
import { createMirror, createOperator } from "../../src/pilot/ai-operator.mjs";
import { createDriver } from "../../src/pilot/frame-drive.mjs";

globalThis.window ??= /** @type {any} */ ({ location: { origin: "http://localhost" } });

const VIEW =
  '<mvc:View xmlns="sap.m" xmlns:mvc="sap.ui.core.mvc"><Page><Button text="Go" press=".eB([\'GO\'])"/></Page></mvc:View>';
const answer = (id) => ({
  status: 200,
  body: JSON.stringify({ S_FRONT: { ID: id, APP: "ZCL_X", PROTOCOL: 3, VIEWS: { MAIN: { XML: VIEW } } }, MODEL: {} }),
});

// An app on screen, busy for as long as `frame.busy` says.
function appOnScreen() {
  const mirror = createMirror();
  mirror.observe(JSON.stringify({ value: { S_FRONT: {} } }), answer("d1"));
  const frame = { busy: false };
  const sent = [];
  const app = {
    cls: "zcl_x",
    frame: () => ({ busy: () => frame.busy, slots: () => ["MAIN"], pending: () => ({}) }),
    drive: async (body) => {
      sent.push(body);
      const response = answer("d2");
      mirror.observe(body, response);
      return response;
    },
  };
  return { mirror, frame, sent, app };
}

test("a press the reader stopped while the app was still busy is not sent once it has settled", async () => {
  const { mirror, frame, sent, app } = appOnScreen();
  let stopped = false;
  const operator = createOperator({ app, mirror, halted: () => stopped });
  await operator.act({ event: "GO" });
  assert.equal(sent.length, 1);

  frame.busy = true;
  const act = operator.act({ event: "GO" });
  stopped = true;
  frame.busy = false;
  await assert.rejects(act, /stopped by the person/);
  assert.equal(sent.length, 1);
});

test("an act is held to the turn it was asked in, not to the one after Stop", async () => {
  const { mirror, frame, sent, app } = appOnScreen();
  const operator = createOperator({ app, mirror, halted: () => false });
  frame.busy = true;
  const act = operator.act({ event: "GO", over: () => true });
  frame.busy = false;
  await assert.rejects(act, /stopped by the person/);
  assert.equal(sent.length, 0);
});

test("a step for an app that was closed says so, and does not ask for a restart", async () => {
  const driver = createDriver();
  const parked = driver.drive(() => ({ roundtrip: () => new Promise(() => {}) }), "{}");
  driver.close();
  await assert.rejects(parked, /the app was closed/);
  await assert.rejects(driver.drive(() => null, "{}"), /the app was closed/);
});
