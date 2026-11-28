import { test } from "node:test";
import assert from "node:assert/strict";
import { JSDOM } from "jsdom";
import { mockHass } from "./fixtures.mjs";

const dom = new JSDOM("<!doctype html><body></body>", { pretendToBeVisual: true, url: "http://localhost/" });
for (const k of ["window", "document", "HTMLElement", "customElements", "CustomEvent", "Event", "KeyboardEvent"]) {
  Object.defineProperty(globalThis, k, { value: dom.window[k], configurable: true, writable: true });
}
await import("../light-popup-sheet-card.js");
const tick = () => new Promise((r) => setTimeout(r, 0));
const make = async (config = { entity: "light.lamp" }, hass = mockHass()) => {
  const el = document.createElement("light-popup-sheet-card");
  document.body.appendChild(el);
  el.setConfig(config);
  el.hass = hass;
  await tick();
  return el;
};
const q = (el, s) => el.shadowRoot.querySelector(s);
const ov = () => document.body.querySelector("body > div");
const oq = (s) => ov() && ov().shadowRoot.querySelector(s);
const evt = (type, props = {}) => Object.assign(new dom.window.Event(type, { bubbles: true }), props);

test("registers element and customCards entry", () => {
  assert.ok(customElements.get("light-popup-sheet-card"));
  assert.ok(window.customCards.some((c) => c.type === "light-popup-sheet-card"));
});
test("rejects bad config", () => {
  const el = document.createElement("light-popup-sheet-card");
  assert.throws(() => el.setConfig(null));
  assert.throws(() => el.setConfig({}));
  assert.throws(() => el.setConfig({ entity: "switch.x" }));
  assert.throws(() => el.setConfig({ entity: "light.x", mode: "page" }));
  assert.throws(() => el.setConfig({ entity: "light.x", display_type: "dial" }));
  assert.throws(() => el.setConfig({ entity: "light.x", actions: "no" }));
});
test("tile shows name and state", async () => {
  const el = await make();
  assert.equal(q(el, ".tname").textContent, "Floor lamp");
  assert.equal(q(el, ".tstate").textContent, "On, 50%");
});
test("tile shows off and unavailable", async () => {
  assert.equal(q(await make({ entity: "light.plain" }), ".tstate").textContent, "Off");
  assert.equal(q(await make({ entity: "light.gone" }), ".tstate").textContent, "Unavailable");
});
test("missing entity message", async () => {
  const el = await make({ entity: "light.nope" });
  assert.match(el.shadowRoot.textContent, /Entity not found/);
});
test("tapping the tile opens a dialog on body; close button closes it", async () => {
  const el = await make();
  assert.equal(ov(), null);
  q(el, ".tile").click();
  assert.ok(oq('[role="dialog"]'));
  assert.ok(oq(".slider"));
  oq(".close").click();
  assert.equal(ov(), null);
});
test("Escape and backdrop close the sheet", async () => {
  const el = await make();
  q(el, ".tile").click();
  document.dispatchEvent(new dom.window.KeyboardEvent("keydown", { key: "Escape" }));
  assert.equal(ov(), null);
  q(el, ".tile").click();
  oq(".overlay").click();
  assert.equal(ov(), null);
  q(el, ".tile").click();
  oq(".slider").click(); // clicking inside does not close
  assert.ok(ov());
  oq(".close").click();
});
test("sheet shows brightness and updates in place", async () => {
  const h = mockHass(); const el = await make({ entity: "light.lamp" }, h);
  q(el, ".tile").click();
  assert.equal(oq(".pct").textContent, "50%");
  const slider = oq(".slider");
  h.states["light.lamp"] = { ...h.states["light.lamp"], attributes: { ...h.states["light.lamp"].attributes, brightness: 255 } };
  el.hass = h;
  assert.equal(oq(".pct").textContent, "100%");
  assert.equal(oq(".slider"), slider, "same node");
  oq(".close").click();
});
test("drag commits on release only, with brightness_pct", async () => {
  const h = mockHass(); const el = await make({ entity: "light.lamp" }, h);
  q(el, ".tile").click();
  const sl = oq(".slider");
  sl.getBoundingClientRect = () => ({ top: 0, bottom: 400, height: 400, left: 0, right: 150, width: 150 });
  sl.dispatchEvent(evt("pointerdown", { clientY: 100, pointerId: 1 }));
  sl.dispatchEvent(evt("pointermove", { clientY: 40, pointerId: 1 }));
  assert.equal(h.calls.length, 0);
  assert.equal(oq(".pct").textContent, "90%");
  // state arriving mid drag must not move it
  el.hass = h;
  assert.equal(oq(".pct").textContent, "90%");
  sl.dispatchEvent(evt("pointerup", { clientY: 40, pointerId: 1 }));
  assert.deepEqual(h.calls, [["light", "turn_on", { entity_id: "light.lamp", brightness_pct: 90 }]]);
  oq(".close").click();
});
test("keyboard changes brightness; Home turns off", async () => {
  const h = mockHass(); const el = await make({ entity: "light.lamp" }, h);
  q(el, ".tile").click();
  const sl = oq(".slider");
  sl.dispatchEvent(evt("keydown", { key: "ArrowUp" }));
  assert.equal(h.calls[0][2].brightness_pct, 55);
  sl.dispatchEvent(evt("keydown", { key: "Home" }));
  assert.equal(h.calls[1][1], "turn_off");
  oq(".close").click();
});
test("on/off light shows a switch and toggles", async () => {
  const h = mockHass(); const el = await make({ entity: "light.plain" }, h);
  q(el, ".tile").click();
  assert.ok(oq(".sw")); assert.equal(oq(".slider"), null);
  oq(".sw").click();
  assert.deepEqual(h.calls[0], ["light", "turn_on", { entity_id: "light.plain" }]);
  oq(".close").click();
});
test("display_type switch forces switch on a dimmer; camelCase alias works", async () => {
  const el = await make({ entity: "light.dimmer", displayType: "switch" });
  q(el, ".tile").click();
  assert.ok(oq(".sw"));
  oq(".close").click();
});
test("actions call services and scenes", async () => {
  const h = mockHass();
  const el = await make({ entity: "light.lamp", actions: [
    { name: "Relax", scene: "scene.relax", color: "#fdca64" },
    { name: "Fan", service: "fan.turn_on", service_data: { entity_id: "fan.a" } },
    { name: "bad", service: "nodot" }, null,
  ] }, h);
  q(el, ".tile").click();
  const b = ov().shadowRoot.querySelectorAll(".act");
  assert.equal(b.length, 2);
  b[0].click(); b[1].click();
  assert.deepEqual(h.calls[0], ["scene", "turn_on", { entity_id: "scene.relax" }]);
  assert.deepEqual(h.calls[1], ["fan", "turn_on", { entity_id: "fan.a" }]);
  oq(".close").click();
});
test("settings button fires more-info", async () => {
  const el = await make({ entity: "light.lamp", settings: true });
  let got = null; el.addEventListener("hass-more-info", (e) => { got = e.detail.entityId; });
  q(el, ".tile").click();
  oq(".set").click();
  assert.equal(got, "light.lamp");
  oq(".close").click();
});
test("inline mode draws the sheet directly and opens no overlay", async () => {
  const el = await make({ entity: "light.lamp", mode: "inline" });
  assert.ok(q(el, ".slider")); assert.equal(q(el, ".tile"), null); assert.equal(ov(), null);
});
test("escapes names and action text", async () => {
  const el = await make({ entity: "light.xss", actions: [{ name: "<b>x</b>", service: "a.b" }] });
  assert.equal(q(el, ".tname").textContent, "<img src=x onerror=alert(1)>");
  q(el, ".tile").click();
  assert.equal(oq(".an").textContent, "<b>x</b>");
  assert.equal(oq(".an b"), null);
  oq(".close").click();
});
test("unsafe css values fall back", async () => {
  const el = await make({ entity: "light.lamp", mode: "inline", brightness_width: "1px;background:url(x)", slider_color: "red;x" });
  assert.match(q(el, ".slider").getAttribute("style"), /width:150px/);
});
test("unavailable light: slider not draggable, actions disabled", async () => {
  const h = mockHass(); const el = await make({ entity: "light.gone", mode: "inline", display_type: "slider", actions: [{ name: "a", service: "a.b" }] }, h);
  const sl = q(el, ".slider");
  sl.getBoundingClientRect = () => ({ top: 0, bottom: 400, height: 400 });
  sl.dispatchEvent(evt("pointerdown", { clientY: 10, pointerId: 1 }));
  sl.dispatchEvent(evt("pointerup", { clientY: 10, pointerId: 1 }));
  assert.equal(h.calls.length, 0);
  assert.ok(q(el, ".act").disabled);
});
test("removing the card closes an open sheet", async () => {
  const el = await make();
  q(el, ".tile").click();
  el.remove();
  assert.equal(ov(), null);
});
