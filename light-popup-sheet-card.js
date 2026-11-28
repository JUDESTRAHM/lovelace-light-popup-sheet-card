/*!
 * Light Popup Sheet Card for Home Assistant
 * MIT License. Independent implementation; no code from other cards.
 * A light tile that opens a full-screen sheet with a big vertical brightness slider and action buttons.
 * Set `mode: inline` to draw the sheet itself (for use inside another popup).
 */
const CARD_VERSION = "1.0.0";
// Reserved for a future optional supporter tier. Nothing is gated today.
const PRO_ENABLED = false;

const DEFAULTS = {
  mode: "tile", display_type: "auto", hide_icon: false, hide_state: false, settings: false,
  actions_in_row: 3, action_size: "50px", brightness_width: "150px", brightness_height: "400px",
  switch_width: "150px", switch_height: "400px", border_radius: "12px",
  slider_color: "#ffffff", slider_colored_by_light: false, slider_track_color: "#555555",
};
// camelCase spellings from older popup cards are accepted too.
const ALIASES = {
  displayType: "display_type", hideIcon: "hide_icon", hideState: "hide_state", actionsInARow: "actions_in_row",
  actionSize: "action_size", brightnessWidth: "brightness_width", brightnessHeight: "brightness_height",
  switchWidth: "switch_width", switchHeight: "switch_height", borderRadius: "border_radius",
  sliderColor: "slider_color", sliderColoredByLight: "slider_colored_by_light", sliderTrackColor: "slider_track_color",
};
const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const isNum = (v) => v !== null && v !== undefined && v !== "" && typeof v !== "boolean" && Number.isFinite(Number(v));
const clamp = (n, a, b) => Math.min(b, Math.max(a, n));
// Only allow plain CSS lengths / colors in style attributes.
const safeCss = (v, fallback) => (/^[#a-zA-Z0-9.%(), -]{1,40}$/.test(String(v ?? "")) ? String(v) : fallback);

const CSS = `
:host{display:block}
*{box-sizing:border-box}
.tile{display:flex;align-items:center;gap:12px;width:100%;padding:12px 16px;border:0;margin:0;font:inherit;color:var(--primary-text-color,#212121);text-align:start;cursor:pointer;background:var(--ha-card-background,var(--card-background-color,#fff));border-radius:var(--ha-card-border-radius,12px);box-shadow:var(--ha-card-box-shadow,none);border:var(--ha-card-border-width,1px) solid var(--ha-card-border-color,var(--divider-color,#e0e0e0))}
.tile:focus-visible,.close:focus-visible,.act:focus-visible,.set:focus-visible,.slider:focus-visible,.sw:focus-visible{outline:3px solid var(--primary-color,#03a9f4);outline-offset:2px}
.ticon{flex:none;width:40px;height:40px;border-radius:50%;display:flex;align-items:center;justify-content:center;background:var(--secondary-background-color,#eee);color:var(--state-icon-color,var(--paper-item-icon-color,#44739e))}
.ticon.on{color:var(--lp-color,var(--state-light-active-color,#ffc107))}
.tname{font-weight:500;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.tstate{font-size:.85em;color:var(--secondary-text-color,#727272)}
.tmeta{min-width:0;flex:1}
.msg{padding:12px;color:var(--error-color,#db4437)}
.sheet{display:flex;flex-direction:column;align-items:center;gap:18px;color:#fff;font-family:var(--paper-font-body1_-_font-family,Roboto,sans-serif)}
.sheet.inline{color:var(--primary-text-color,#212121);padding:16px}
.head{display:flex;flex-direction:column;align-items:center;gap:4px;text-align:center}
.head .hname{font-size:1.2em;font-weight:500}
.head .hstate{opacity:.75;font-size:.95em}
.hicon{--mdc-icon-size:36px}
.slider,.sw{position:relative;overflow:hidden;background:var(--lp-track,#555);touch-action:none;cursor:pointer;user-select:none;-webkit-user-select:none;border:0;padding:0}
.slider{max-width:80vw;max-height:55vh}
.fill{position:absolute;left:0;right:0;bottom:0;background:var(--lp-fill,#fff);transition:height .15s ease-out}
.slider.drag .fill{transition:none}
.pct{position:absolute;left:0;right:0;top:12px;text-align:center;font-weight:600;mix-blend-mode:difference;color:#fff;pointer-events:none}
.sw .knob{position:absolute;left:8%;right:8%;height:46%;border-radius:calc(var(--lp-r,12px) - 4px);background:var(--lp-fill,#fff);transition:top .15s}
.sw .knob.on{top:6%}.sw .knob.off{top:48%}
.acts{display:flex;flex-wrap:wrap;justify-content:center;gap:14px 18px;max-width:92vw}
.act{display:flex;flex-direction:column;align-items:center;gap:4px;width:84px;background:none;border:0;padding:0;color:inherit;font:inherit;font-size:.8em;cursor:pointer}
.act .circle{display:flex;align-items:center;justify-content:center;border-radius:50%;background:var(--lp-act,rgba(255,255,255,.18));color:var(--lp-ac,inherit)}
.sheet.inline .act .circle{background:var(--secondary-background-color,#eee)}
.act .circle ha-icon{--mdc-icon-size:26px}
.act .an{max-width:84px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.set{background:none;border:1px solid currentColor;border-radius:18px;color:inherit;font:inherit;font-size:.85em;padding:6px 16px;cursor:pointer;opacity:.85}
.overlay{position:fixed;inset:0;z-index:999;display:flex;align-items:center;justify-content:center;overflow-y:auto;background:rgba(0,0,0,.82);padding:56px 12px 24px}
.close{position:fixed;top:12px;right:12px;width:44px;height:44px;border-radius:50%;border:0;background:rgba(255,255,255,.18);color:#fff;font-size:22px;line-height:1;cursor:pointer}
`;

export class LightPopupSheetCard extends HTMLElement {
  constructor() {
    super();
    this.attachShadow({ mode: "open" });
    this._isOpen = false;
    this._drag = false;
    this._ov = null;
  }
  setConfig(config) {
    if (!config || typeof config !== "object") throw new Error("Invalid configuration");
    if (!config.entity || typeof config.entity !== "string" || !config.entity.startsWith("light.")) throw new Error("`entity` must be a light entity (light.*)");
    const c = { ...DEFAULTS };
    for (const [k, v] of Object.entries(config)) c[ALIASES[k] || k] = v;
    if (!["tile", "inline"].includes(c.mode)) throw new Error("`mode` must be tile or inline");
    if (!["auto", "slider", "switch"].includes(c.display_type)) throw new Error("`display_type` must be auto, slider or switch");
    if (c.actions !== undefined && !Array.isArray(c.actions)) throw new Error("`actions` must be a list");
    this._config = c;
    this._closeSheet(false);
    this._shapeKey = null;
    this._render();
  }
  set hass(hass) { this._hass = hass; this._render(); }
  get hass() { return this._hass; }
  getCardSize() { return c_size(this._config); }
  disconnectedCallback() { this._closeSheet(false); }

  _actions() {
    return (this._config.actions || []).filter((a) => a && typeof a === "object" && ((typeof a.service === "string" && a.service.includes(".")) || (typeof a.scene === "string" && a.scene.startsWith("scene.")))).slice(0, 18);
  }
  _view() {
    const st = this._st, a = st.attributes, c = this._config;
    const modes = Array.isArray(a.supported_color_modes) ? a.supported_color_modes : [];
    const dim = modes.some((m) => m !== "onoff") || isNum(a.brightness);
    const slider = c.display_type === "slider" || (c.display_type === "auto" && dim);
    const on = st.state === "on", gone = st.state === "unavailable";
    const pct = isNum(a.brightness) ? Math.round((Number(a.brightness) / 255) * 100) : (on ? 100 : 0);
    const rgb = Array.isArray(a.rgb_color) && a.rgb_color.length === 3 ? a.rgb_color.map((x) => clamp(Math.round(Number(x) || 0), 0, 255)) : null;
    return { on, gone, slider, pct, rgb, state: st.state };
  }
  _render() {
    const c = this._config;
    if (!c) return;
    const h = this._hass;
    if (!h) { this.shadowRoot.innerHTML = ""; this._shapeKey = null; return; }
    const st = h.states[c.entity];
    this._st = st;
    if (!st) { this.shadowRoot.innerHTML = `<style>${CSS}</style><div class="msg">Entity not found: ${esc(c.entity)}</div>`; this._shapeKey = null; this._closeSheet(false); return; }
    const v = this._view();
    if (c.mode === "inline") {
      this._mount(this.shadowRoot, v, "inline");
    } else {
      this._renderTile(v);
      if (this._isOpen && this._ov) this._mount(this._ov.shadowRoot.querySelector(".host"), v, "overlay");
    }
  }
  _renderTile(v) {
    const root = this.shadowRoot, c = this._config, st = this._st;
    if (!root.querySelector(".tile")) {
      root.innerHTML = `<style>${CSS}</style><button type="button" class="tile" aria-haspopup="dialog"><span class="ticon"><ha-icon></ha-icon></span><span class="tmeta"><div class="tname"></div><div class="tstate"></div></span></button>`;
      root.querySelector(".tile").addEventListener("click", () => this._openSheet());
    }
    const $ = (s) => root.querySelector(s);
    $(".tname").textContent = c.name !== undefined ? c.name : (st.attributes.friendly_name || c.entity);
    $(".tstate").textContent = v.gone ? "Unavailable" : v.on ? (v.slider && isNum(st.attributes.brightness) ? `On, ${v.pct}%` : "On") : "Off";
    const ic = c.icon || st.attributes.icon || "mdi:lightbulb" + (v.on ? "" : "-outline");
    const hi = $("ha-icon");
    if (hi.getAttribute("icon") !== ic) hi.setAttribute("icon", ic);
    const ti = $(".ticon");
    ti.classList.toggle("on", v.on);
    if (v.on && v.rgb) ti.style.setProperty("--lp-color", `rgb(${v.rgb.join(",")})`); else ti.style.removeProperty("--lp-color");
  }
  _openSheet() {
    if (this._isOpen) return;
    this._isOpen = true;
    this._prevFocus = this.shadowRoot.querySelector(".tile");
    const ov = document.createElement("div");
    ov.attachShadow({ mode: "open" });
    ov.shadowRoot.innerHTML = `<style>${CSS}</style><div class="overlay" role="dialog" aria-modal="true" aria-label="Light controls"><button type="button" class="close" aria-label="Close">&times;</button><div class="host"></div></div>`;
    const o = ov.shadowRoot.querySelector(".overlay");
    o.addEventListener("click", (e) => { if (e.target === o || e.target.classList.contains("host")) this._closeSheet(true); });
    ov.shadowRoot.querySelector(".close").addEventListener("click", () => this._closeSheet(true));
    this._onKey = (e) => { if (e.key === "Escape") this._closeSheet(true); };
    document.addEventListener("keydown", this._onKey);
    document.body.appendChild(ov);
    this._ov = ov;
    this._shapeKey = null;
    this._render();
    const sl = ov.shadowRoot.querySelector(".slider,.sw") || ov.shadowRoot.querySelector(".close");
    if (sl && sl.focus) sl.focus();
  }
  _closeSheet(restore) {
    if (this._onKey) { document.removeEventListener("keydown", this._onKey); this._onKey = null; }
    if (this._ov) { this._ov.remove(); this._ov = null; }
    const was = this._isOpen;
    this._isOpen = false;
    this._shapeKey = null;
    if (was && restore && this._prevFocus && this._prevFocus.focus) this._prevFocus.focus();
  }
  // Builds the sheet once per "shape" and then only updates values, so a drag is never interrupted.
  _mount(root, v, where) {
    const c = this._config, st = this._st;
    const key = JSON.stringify([c, where, v.slider, v.gone, !!this._hass.states[c.entity]]);
    if (this._shapeKey !== key || !root.querySelector(".sheet")) {
      this._shapeKey = key;
      const acts = this._actions();
      const per = Math.max(1, Math.round(Number(c.actions_in_row) || 3));
      const size = safeCss(c.action_size, "50px");
      const control = v.slider
        ? `<div class="slider" role="slider" tabindex="0" aria-label="Brightness" aria-valuemin="0" aria-valuemax="100" style="width:${safeCss(c.brightness_width, "150px")};height:${safeCss(c.brightness_height, "400px")};border-radius:${safeCss(c.border_radius, "12px")}"><div class="fill"></div><div class="pct"></div></div>`
        : `<button type="button" class="sw" role="switch" aria-label="Light switch" style="width:${safeCss(c.switch_width, "150px")};height:${safeCss(c.switch_height, "400px")};border-radius:${safeCss(c.border_radius, "12px")};--lp-r:${safeCss(c.border_radius, "12px")}"><div class="knob"></div></button>`;
      const rows = acts.map((a, i) => `<button type="button" class="act" data-i="${i}" ${a.color && /^[#a-zA-Z0-9(), .%]{1,40}$/.test(a.color) ? `style="--lp-ac:${a.color}"` : ""}><span class="circle" style="width:${size};height:${size}"><ha-icon icon="${esc(a.icon || "mdi:palette")}"></ha-icon></span><span class="an">${esc(a.name || (a.scene || a.service))}</span></button>`);
      this._perRow = per;
      root.innerHTML = `${where === "inline" ? `<style>${CSS}</style>` : ""}<div class="sheet ${where === "inline" ? "inline" : ""}" style="--lp-r:${safeCss(c.border_radius, "12px")}">
<div class="head" ${c.hide_icon && c.hide_state ? "hidden" : ""}>${c.hide_icon ? "" : `<ha-icon class="hicon"></ha-icon>`}<div class="hname"></div>${c.hide_state ? "" : `<div class="hstate"></div>`}</div>
${control}
${acts.length ? `<div class="acts" style="width:${per * 102}px">${rows.join("")}</div>` : ""}
${c.settings ? `<button type="button" class="set">Settings</button>` : ""}</div>`;
      this._wire(root, v);
    }
    this._update(root, v);
  }
  _wire(root, v) {
    const c = this._config;
    const sl = root.querySelector(".slider");
    if (sl) {
      const fromEvent = (e) => {
        const r = sl.getBoundingClientRect();
        if (!r.height) return null;
        return clamp(Math.round(((r.bottom - e.clientY) / r.height) * 100), 1, 100);
      };
      const show = (p) => { sl.querySelector(".fill").style.height = p + "%"; sl.querySelector(".pct").textContent = p + "%"; sl.setAttribute("aria-valuenow", String(p)); };
      sl.addEventListener("pointerdown", (e) => {
        if (this._st.state === "unavailable") return;
        this._drag = true; sl.classList.add("drag");
        try { sl.setPointerCapture(e.pointerId); } catch (_) { /* not supported in some test runners */ }
        const p = fromEvent(e); if (p !== null) { this._pending = p; show(p); }
      });
      sl.addEventListener("pointermove", (e) => { if (!this._drag) return; const p = fromEvent(e); if (p !== null) { this._pending = p; show(p); } });
      const end = () => { if (!this._drag) return; this._drag = false; sl.classList.remove("drag"); if (this._pending) { this._call("turn_on", { brightness_pct: this._pending }); } this._pending = null; };
      sl.addEventListener("pointerup", end);
      sl.addEventListener("pointercancel", () => { this._drag = false; this._pending = null; sl.classList.remove("drag"); this._render(); });
      sl.addEventListener("keydown", (e) => {
        const cur = Number(sl.getAttribute("aria-valuenow")) || 0;
        const step = { ArrowUp: 5, ArrowRight: 5, ArrowDown: -5, ArrowLeft: -5, PageUp: 20, PageDown: -20 }[e.key];
        let n = null;
        if (step !== undefined) n = clamp(cur + step, 0, 100);
        else if (e.key === "Home") n = 0; else if (e.key === "End") n = 100;
        if (n === null) return;
        e.preventDefault();
        if (n === 0) this._call("turn_off", {}); else this._call("turn_on", { brightness_pct: n });
      });
    }
    const sw = root.querySelector(".sw");
    if (sw) sw.addEventListener("click", () => this._call(this._st.state === "on" ? "turn_off" : "turn_on", {}));
    for (const b of root.querySelectorAll(".act")) b.addEventListener("click", () => {
      const a = this._actions()[Number(b.dataset.i)];
      if (!a || !this._hass) return;
      if (a.scene) return this._hass.callService("scene", "turn_on", { entity_id: a.scene });
      const [d, s] = a.service.split(".");
      this._hass.callService(d, s, { ...(a.service_data || a.data || {}) });
    });
    const set = root.querySelector(".set");
    if (set) set.addEventListener("click", () => this.dispatchEvent(new CustomEvent("hass-more-info", { detail: { entityId: c.entity }, bubbles: true, composed: true })));
  }
  _update(root, v) {
    const c = this._config, st = this._st;
    const $ = (s) => root.querySelector(s);
    const name = c.name !== undefined ? c.name : (st.attributes.friendly_name || c.entity);
    $(".hname").textContent = name;
    const hs = $(".hstate");
    if (hs) hs.textContent = v.gone ? "Unavailable" : v.on ? (v.slider ? `${v.pct}%` : "On") : "Off";
    const hi = $(".hicon");
    if (hi) { const ic = c.icon || st.attributes.icon || "mdi:lightbulb" + (v.on ? "" : "-outline"); if (hi.getAttribute("icon") !== ic) hi.setAttribute("icon", ic); }
    const fill = c.slider_colored_by_light && v.rgb ? `rgb(${v.rgb.join(",")})` : safeCss(c.slider_color, "#ffffff");
    const sheet = $(".sheet");
    sheet.style.setProperty("--lp-fill", fill);
    sheet.style.setProperty("--lp-track", safeCss(c.slider_track_color, "#555555"));
    const sl = $(".slider");
    if (sl && !this._drag) {
      const p = v.on ? Math.max(v.pct, 1) : 0;
      sl.querySelector(".fill").style.height = p + "%";
      sl.querySelector(".pct").textContent = v.gone ? "" : p + "%";
      sl.setAttribute("aria-valuenow", String(p));
      sl.setAttribute("aria-disabled", v.gone ? "true" : "false");
    }
    const sw = $(".sw");
    if (sw) { sw.setAttribute("aria-checked", v.on ? "true" : "false"); sw.disabled = v.gone; sw.querySelector(".knob").className = "knob " + (v.on ? "on" : "off"); }
    for (const b of root.querySelectorAll(".act")) b.disabled = v.gone;
  }
  _call(svc, data) {
    if (!this._hass) return;
    this._hass.callService("light", svc, { entity_id: this._config.entity, ...data });
  }
}
function c_size(c) { return c && c.mode === "inline" ? 6 : 1; }

if (typeof customElements !== "undefined") {
  if (!customElements.get("light-popup-sheet-card")) customElements.define("light-popup-sheet-card", LightPopupSheetCard);
  window.customCards = window.customCards || [];
  if (!window.customCards.some((x) => x.type === "light-popup-sheet-card")) window.customCards.push({ type: "light-popup-sheet-card", name: "Light Popup Sheet", description: "A light tile that opens a full-screen sheet with a big brightness slider and action buttons." });
  console.info(`%c LIGHT-POPUP-SHEET-CARD %c v${CARD_VERSION} `, "color:white;background:#03a9f4;font-weight:700", "color:#03a9f4;background:white");
}
