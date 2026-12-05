/* SpoilSpecter: app state, rendering and actions. No build step, no backend.
   Receipt scanning lives in scan.js. Layout (phone vs desktop) is handled purely in CSS. */

const DAY = 86400000;
// SpoilSpecter mark: a fridge whose bottom edge is a ghost's hem.
ICONS.logo = '<path d="M5 20.5V6a3 3 0 0 1 3-3h8a3 3 0 0 1 3 3v14.5q-1.75-2.6-3.5 0t-3.5 0t-3.5 0t-3.5 0" /><path d="M5 9.5h14" /><circle cx="9.5" cy="14" r="1.35" fill="currentColor" stroke="none" /><circle cx="14.5" cy="14" r="1.35" fill="currentColor" stroke="none" />';
const STORE = "fridgeGhost.v2";

// ---------------------------------------------------------------- state
const state = load();
const ui = { tab: "fridge", newIds: new Set(), selected: null, sheetFor: null,
             prevHaunt: new Map(), nextHaunt: new Map(), prevTotals: null, impactMetric: "kg",
             cookMode: "plan", planSkip: {} };

function load() {
  const empty = { items: [], log: [], posts: [], dayOffset: 0, custom: {}, autopilot: false, sub: null, coupons: [], bonusAt: null };
  let s = empty;
  try {
    const saved = JSON.parse(localStorage.getItem(STORE));
    if (saved && Array.isArray(saved.items)) s = { ...empty, ...saved };
  } catch (e) { /* ignore corrupt storage */ }
  Object.entries(s.custom || {}).forEach(([key, c]) => registerCustomFood(key, c.name, c.cat));
  // older saves: derive where each item is stored
  s.items.forEach((it) => {
    if (!it.storage) it.storage = it.frozen ? "freezer" : (it.zone === "counter" ? "pantry" : "fridge");
    it.frozen = it.storage === "freezer";
  });
  return s;
}
// Foods typed in by the user that aren't in FOODS: estimated purely from their category.
function registerCustomFood(key, name, cat) {
  if (FOODS[key]) return FOODS[key];
  const words = name.toLowerCase().split(/[^a-z]+/).filter((w) => w.length > 2);
  FOODS[key] = resolveFood({ name, cat, kg: 0.5, price: 4, words, custom: true });
  return FOODS[key];
}
function save() { localStorage.setItem(STORE, JSON.stringify(state)); }
function now() { return Date.now() + state.dayOffset * DAY; }

// ---------------------------------------------------------------- helpers
const $ = (s) => document.querySelector(s);
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const uid = () => Math.random().toString(36).slice(2, 10);
const fmtDate = (ts) => new Date(ts).toLocaleDateString("en-CA", { weekday: "short", month: "short", day: "numeric" });
const fmtShort = (ts) => new Date(ts).toLocaleDateString("en-CA", { month: "short", day: "numeric" });
const round1 = (n) => Math.round(n * 10) / 10;
const plural = (n, word) => `${n} ${word}${n === 1 ? "" : "s"}`;
const zoneLabel = (z) => (ZONES.find((x) => x.id === z) || {}).label || "Fridge";
const lower = (name) => (/^Greek /.test(name) ? name : name.charAt(0).toLowerCase() + name.slice(1));
function listNames(names) {
  if (names.length < 2) return names.join("");
  return names.slice(0, -1).join(", ") + " and " + names[names.length - 1];
}

function makeItem(key) {
  const f = FOODS[key];
  const t = now();
  const storage = f.store || "fridge";
  return { id: uid(), key, name: f.name, icon: f.icon, zone: f.zone, kg: f.kg, price: f.price,
           storage, opened: false, addedAt: t, expiresAt: t + shelfLife(key, storage, false) * DAY,
           frozen: storage === "freezer", counted: false };
}
const lifeWords = (days) => !days ? "no time" : days >= 60 ? `${Math.round(days / 30)} months` : days >= 14 ? `${Math.round(days / 7)} weeks` : plural(days, "day");
const lifeText = (days) => !days ? "doesn't keep" : days >= 60 ? `${Math.round(days / 30)} mo` : days >= 14 ? `${Math.round(days / 7)} wk` : `${days} d`;

// ---------------------------------------------------------------- haunt level
// 0 = just bought, 1 = reached its date, >1 = past it. Uses exact time so it moves smoothly.
function hauntLevel(it) {
  if (it.frozen) return 0;
  const life = Math.max(DAY, it.expiresAt - it.addedAt);
  return Math.max(0, (now() - it.addedAt) / life);
}
const HAUNT_STAGES = [
  { at: 0,   label: "Fresh" },
  { at: 0.5, label: "Use soon" },
  { at: 0.8, label: "Expiring" },
  { at: 1,   label: "Haunting the back of the fridge" },
];
const hauntStage = (h) => [...HAUNT_STAGES].reverse().find((s) => h >= s.at).label;
// Colour shifts continuously through the palette: lime -> peach -> coral -> ghost grey.
const HAUNT_STOPS = [[0, [194, 207, 102]], [0.55, [255, 213, 166]], [0.85, [255, 136, 126]], [1.15, [147, 160, 153]]];
function hauntColor(h) {
  const x = Math.min(h, 1.15);
  for (let i = 1; i < HAUNT_STOPS.length; i++) {
    const [a, ca] = HAUNT_STOPS[i - 1], [b, cb] = HAUNT_STOPS[i];
    if (x <= b) {
      const t = (x - a) / (b - a);
      return `rgb(${ca.map((v, j) => Math.round(v + (cb[j] - v) * t)).join(",")})`;
    }
  }
  return "rgb(147,160,153)";
}
// Meter markup; it starts at the previous value and animates to the new one after render.
function hauntMeter(it, cls = "") { return meterHTML(it.id + cls, hauntLevel(it), cls); }
function meterHTML(id, h, cls = "") {
  const w = Math.round(Math.min(h, 1) * 100);
  const c = hauntColor(h);
  const prev = ui.prevHaunt.get(id);
  ui.nextHaunt.set(id, { w, c });
  const start = prev || { w, c };
  return `<span class="haunt ${cls} ${h >= 1 ? "is-haunting" : ""}" role="meter" aria-valuemin="0" aria-valuemax="100" aria-valuenow="${w}" aria-label="Haunt level ${w}%: ${hauntStage(h)}">
    <i style="width:${start.w}%;background:${start.c}" data-w="${w}" data-c="${c}"></i></span>`;
}
function animateMeters() {
  requestAnimationFrame(() => requestAnimationFrame(() => {
    document.querySelectorAll(".haunt i[data-w]").forEach((el) => { el.style.width = el.dataset.w + "%"; el.style.background = el.dataset.c; });
  }));
  ui.prevHaunt = new Map([...ui.prevHaunt, ...ui.nextHaunt]);
  ui.nextHaunt = new Map();
}

// Move an item between fridge, freezer and pantry, re-estimating how long it has left.
function moveItem(it, where) {
  const days = shelfLife(it.key, where, it.opened);
  if (!days) return false;
  if (where === "freezer") {
    it.addedAt = now(); it.expiresAt = now() + days * DAY;
  } else if (it.storage === "freezer") {
    it.addedAt = now(); it.expiresAt = now() + Math.min(2, days) * DAY;     // thawed: use soon
  } else {
    const life = Math.max(DAY, it.expiresAt - it.addedAt);
    const left = Math.min(1, Math.max(0, (it.expiresAt - now()) / life));  // keep the same share of life left
    it.expiresAt = now() + Math.max(DAY / 2, days * DAY * left);
    it.addedAt = Math.min(it.addedAt, now());
  }
  it.storage = where;
  it.frozen = where === "freezer";
  return true;
}
function daysLeft(it) { return Math.round((it.expiresAt - now()) / DAY); }
function status(it) {
  if (it.frozen) return "frozen";
  const d = daysLeft(it);
  if (d < 0) return "ghost";
  if (d <= 1) return "urgent";
  if (d <= 3) return "soon";
  return "fresh";
}
// Date types: "estimate" (our guess), "best" (best before on the pack: quality), "expiry" (expiry on the pack: safety).
const DATE_WORD = { estimate: "Estimated", best: "Best before", expiry: "Expires" };
const dateType = (it) => it.dateType || "estimate";
const isHighRisk = (it) => FOODS[it.key] && FOODS[it.key].risk === "high";
// What a passed date means for this item: "expired" (don't eat), "past" (high-risk food, follow the date), "check" (quality only).
function pastKind(it) {
  if (dateType(it) === "expiry") return "expired";
  if (isHighRisk(it)) return "past";
  return "check";
}
function daysText(it) {
  const d = daysLeft(it);
  if (it.frozen) return d >= 60 ? `${Math.round(d / 30)} months` : plural(d, "day");
  if (d < 0) return { expired: "Expired", past: "Past date", check: "Check it" }[pastKind(it)];
  if (d === 0) return "Today";
  return plural(d, "day");
}
function useWithin(it) {
  const d = daysLeft(it);
  if (it.frozen) return `In the freezer · keeps about ${d >= 60 ? Math.round(d / 30) + " months" : plural(d, "day")}`;
  if (d < 0) {
    const n = plural(-d, "day");
    const k = pastKind(it);
    if (k === "expired") return `Expired ${n} ago. Don't eat it.`;
    if (k === "past") return `Past its date by ${n}. For raw meat, fish and leftovers, follow the date.`;
    return dateType(it) === "best"
      ? `Past best before by ${n}. Usually still fine, so check it first.`
      : `Past our estimate by ${n}. Check it before throwing it out.`;
  }
  if (d === 0) return "Use today";
  if (d === 1) return "Use by tomorrow";
  return `Use within ${d} days`;
}
function freshness(it) { return Math.max(0, 1 - hauntLevel(it)); }
const byUrgency = (a, b) => a.expiresAt - b.expiresAt;
const fridgeItems = () => state.items.filter((i) => !i.frozen);

function applyTheme(t) {
  document.documentElement.setAttribute("data-theme", t);
  document.querySelectorAll(".theme-icon").forEach((el) => { el.innerHTML = icon(t === "dark" ? "sun" : "moon"); });
  document.querySelectorAll(".theme-btn").forEach((b) => b.setAttribute("aria-label", t === "dark" ? "Switch to light mode" : "Switch to night mode"));
  const meta = document.querySelector('meta[name="theme-color"]');
  if (meta) meta.setAttribute("content", t === "dark" ? "#0E1412" : "#426D5E");
}

function hydrateIcons(root = document) {
  root.querySelectorAll("[data-icon]").forEach((el) => {
    if (!el.dataset.done) { el.innerHTML = icon(el.dataset.icon); el.dataset.done = "1"; }
  });
}

// ---------------------------------------------------------------- feedback
let toastTimer;
function toast(msg, iconName = "check") {
  const t = $("#toast");
  t.innerHTML = `${icon(iconName)}<span>${msg}</span>`;
  t.classList.add("show");
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => t.classList.remove("show"), 3200);
}

// ---------------------------------------------------------------- recipes
function rescueCandidates() {
  // one entry per food type: the most urgent copy that's still usable (not expired, not frozen)
  const map = new Map();
  fridgeItems().filter((i) => status(i) !== "ghost").sort(byUrgency)
    .forEach((i) => { if (!map.has(i.key)) map.set(i.key, i); });
  return map;
}
// Only recipes that use EVERY selected ingredient, ranked by how urgent the fridge items they use are.
function recipesUsingAll(selected, avail) {
  return RECIPES.filter((r) => [...selected].every((k) => r.uses.includes(k))).map((r) => {
    const have = r.uses.filter((k) => avail.has(k));
    const missing = r.uses.filter((k) => !avail.has(k));
    const urgency = have.reduce((s, k) => { const d = daysLeft(avail.get(k)); return s + (d <= 1 ? 3 : d <= 3 ? 2 : 1); }, 0);
    return { r, have, missing, score: urgency * 2 - missing.length };
  }).sort((a, b) => b.score - a.score);
}
function recipeRow(x, avail) {
  const uses = x.have.map((k) => {
    const it = avail.get(k);
    const d = daysLeft(it);
    return d <= 3 ? `<span class="urgent-text">${esc(lower(FOODS[k].name))} (${lower(daysText(it))})</span>` : esc(lower(FOODS[k].name));
  });
  const need = [...x.missing.map((k) => lower(FOODS[k].name)), ...stillNeed(x.r)];
  return `<button class="recipe-row" data-action="recipe" data-id="${x.r.id}">
    <div>
      <h3 class="recipe-title">${esc(x.r.title)}</h3>
      <div class="recipe-meta">${x.r.mins} min · ${x.have.length} of ${x.r.uses.length} ingredients in your fridge</div>
      <div class="recipe-uses">Uses ${uses.join(", ")}</div>
      ${need.length ? `<div class="recipe-need">Also need: ${esc(need.join(", "))}</div>` : ""}
    </div>${icon("chevron-right")}</button>`;
}

// ---------------------------------------------------------------- FRIDGE
function itemRow(it) {
  const st = status(it);
  const h = hauntLevel(it);
  const fade = it.frozen ? 1 : 1 - 0.5 * Math.min(1, Math.max(0, (h - 0.5) / 0.7));   // icons go ghostly as they age
  const meta = it.frozen ? `frozen ${fmtShort(it.addedAt)}` : `${it.opened ? `opened ${fmtShort(it.openedAt)}` : `bought ${fmtShort(it.addedAt)}`}`;
  return `<button class="row ${st === "ghost" ? "is-ghost" : ""} ${ui.newIds.has(it.id) ? "is-new" : ""}" data-action="item" data-id="${it.id}">
    <span class="ico-box" style="opacity:${fade.toFixed(2)}">${icon(it.icon)}</span>
    <span style="min-width:0"><span class="row-name" style="display:block">${esc(it.name)}</span><span class="row-meta">${meta}</span></span>
    <span class="row-right">${it.frozen ? "" : hauntMeter(it)}
      <span class="days is-${st}">${daysText(it)}</span></span>
  </button>`;
}
// ---------------------------------------------------------------- fridge view (illustrated)
const shortName = (name) => {
  const n = name.replace(/^(Baby|Greek|Bell|Ground|Leftover) /i, "");
  const w = n.split(" ");
  if (w.length < 2) return n.charAt(0).toUpperCase() + n.slice(1);
  return /^(Pasta|Orange)$/.test(w[0]) ? w[w.length - 1].replace(/^./, (c) => c.toUpperCase()) : w[0];
};
function fvItem(it) {
  const h = hauntLevel(it);
  const haunting = status(it) === "ghost";   // only once it's actually past its date
  const fade = it.frozen ? 1 : 1 - 0.55 * Math.min(1, Math.max(0, (h - 0.5) / 0.6));
  return `<button class="fv-item ${haunting ? "is-haunting" : ""}" data-action="item" data-id="${it.id}" title="${esc(it.name)}: ${esc(daysText(it))}">
    <span class="fv-ico" style="opacity:${fade.toFixed(2)}">${icon(it.icon)}</span>
    ${haunting ? `<span class="fv-ghost">${icon("ghost")}</span>` : ""}
    <span class="fv-name">${esc(shortName(it.name))}</span>
    ${it.frozen ? `<span class="fv-days mono">${esc(daysText(it))}</span>` : meterHTML(it.id + "fv", h, "haunt-xs")}
  </button>`;
}
function fvShelf(items, label, drop, cls = "") {
  return `<div class="fv-shelf ${cls}" data-drop="${drop}"><span class="fv-shelf-label">${label}</span>
    <div class="fv-items">${items.length ? items.sort(byUrgency).map(fvItem).join("") : `<span class="fv-empty">empty</span>`}</div></div>`;
}
function fridgeView(fr, frozen) {
  const at = (z) => fr.filter((i) => groupOf(i) === z);
  return `<div class="fv">
    <div class="fv-fridge" aria-label="Fridge">
      <div class="fv-door fv-top"><span class="fv-handle"></span>${fvShelf(frozen, "Freezer", "freezer", "is-freezer")}</div>
      <div class="fv-door fv-bottom"><span class="fv-handle"></span>
        ${fvShelf(at("top"), "Top shelf", "top")}
        ${fvShelf(at("middle"), "Middle shelf", "middle")}
        ${fvShelf(at("crisper"), "Crisper drawer", "crisper", "is-drawer")}
      </div>
      <div class="fv-feet"><i></i><i></i></div>
    </div>
    <div class="fv-pantry" aria-label="Counter and pantry">
      ${fvShelf(at("counter"), "Counter and pantry", "pantry", "is-pantry")}
    </div>
  </div>
  <p class="section-note">${matchMedia("(pointer: coarse)").matches ? "Press and hold" : "Drag"} food to another shelf, into the freezer or onto the counter, or onto Ate it, Give away or Throw out. Tap to open it. A ghost appears once something's past its date.</p>`;
}

// ---------------------------------------------------------------- drag and drop (fridge view)
// Pointer events, so it works with a mouse, a trackpad and touch. On touch a short press-and-hold
// starts the drag, so a normal swipe still scrolls the page.
const DROP_LABEL = { freezer: "the freezer", top: "the top shelf", middle: "the middle shelf", crisper: "the crisper drawer",
                     pantry: "the counter", ate: "Ate it", give: "Give away", toss: "Throw out" };
const dropWhere = (t) => t === "freezer" ? "freezer" : t === "pantry" ? "pantry" : "fridge";
function dropAllowed(it, t) {
  if (["ate", "give", "toss"].includes(t)) return true;
  const where = dropWhere(t);
  return shelfLife(it.key, where, it.opened && where !== "freezer") > 0;
}
function isCurrentSpot(it, t) {
  if (t === "freezer") return it.storage === "freezer";
  if (t === "pantry") return it.storage === "pantry";
  return it.storage === "fridge" && groupOf(it) === t;
}
function dropItem(it, t) {
  if (t === "ate") return actions.ate({ id: it.id });
  if (t === "toss") return actions.toss({ id: it.id });
  if (t === "give") return actions.shareItem({ id: it.id });
  if (isCurrentSpot(it, t)) return;
  if (t === "freezer") return freezeItem(it, true);
  const where = dropWhere(t);
  const wasFrozen = it.frozen;
  if (it.storage !== where) moveItem(it, where);
  if (where === "fridge") it.zone = t;
  save(); render();
  toast(`Moved ${esc(lower(it.name))} to ${DROP_LABEL[t]}.${wasFrozen ? " Thawed, so use it within 2 days." : it.storage !== "fridge" || where !== "fridge" ? ` About ${lifeWords(Math.max(1, daysLeft(it)))} left.` : ""}`,
    where === "pantry" ? "archive" : "refrigerator");
}

let drag = null;
function dragTray() {
  let tray = $("#dragTray");
  if (!tray) {
    tray = document.createElement("div");
    tray.id = "dragTray"; tray.className = "drag-tray"; tray.setAttribute("aria-hidden", "true");
    tray.innerHTML = `<div class="drop-ate" data-drop="ate">${icon("check")}Ate it</div>
      <div class="drop-give" data-drop="give">${icon("heart-handshake")}Give away</div>
      <div class="drop-toss" data-drop="toss">${icon("trash-2")}Throw out</div>`;
    $("#app").appendChild(tray);
  }
  return tray;
}
function startDrag(x, y) {
  const it = findItem(drag.id);
  if (!it) { drag = null; return; }
  drag.active = true;
  const r = drag.el.getBoundingClientRect();
  drag.dx = x - r.left; drag.dy = y - r.top;
  const ghost = drag.el.cloneNode(true);
  ghost.className = "fv-item fv-drag"; ghost.style.width = r.width + "px";
  document.body.appendChild(ghost);
  drag.ghost = ghost;
  drag.el.classList.add("is-lifted");
  document.body.classList.add("is-dragging");
  document.querySelectorAll("[data-drop]").forEach((t) => {
    t.classList.toggle("is-invalid", !dropAllowed(it, t.dataset.drop));
    t.classList.toggle("is-home", isCurrentSpot(it, t.dataset.drop));
  });
  dragTray().classList.add("show");
  if (drag.touch && navigator.vibrate) navigator.vibrate(12);
  moveDrag(x, y);
}
function moveDrag(x, y) {
  drag.ghost.style.left = x - drag.dx + "px";
  drag.ghost.style.top = y - drag.dy + "px";
  const under = document.elementFromPoint(x, y);
  const target = under && under.closest("[data-drop]");
  if (target !== drag.target) {
    if (drag.target) drag.target.classList.remove("is-over");
    if (target) target.classList.add("is-over");
    drag.target = target;
  }
  const main = $("#main").getBoundingClientRect();     // auto-scroll near the edges
  if (y < main.top + 48) $("#main").scrollTop -= 12;
  else if (y > main.bottom - 140) $("#main").scrollTop += 12;
}
function endDrag(cancelled) {
  const d = drag;
  drag = null;
  d.ghost.remove();
  d.el.classList.remove("is-lifted");
  document.body.classList.remove("is-dragging");
  document.querySelectorAll("[data-drop]").forEach((t) => t.classList.remove("is-over", "is-invalid", "is-home"));
  dragTray().classList.remove("show");
  ui.justDragged = true; setTimeout(() => { ui.justDragged = false; }, 60);
  if (cancelled || !d.target) return;
  const it = findItem(d.id), t = d.target.dataset.drop;
  if (!dropAllowed(it, t)) { toast(`${esc(it.name)} doesn't keep in ${DROP_LABEL[t]}.`, "info"); return; }
  dropItem(it, t);
}
document.addEventListener("pointerdown", (e) => {
  const el = e.target.closest(".fv-item");
  if (!el || e.button > 0 || drag) return;
  drag = { el, id: el.dataset.id, x0: e.clientX, y0: e.clientY, pointerId: e.pointerId, touch: e.pointerType !== "mouse", active: false };
  if (drag.touch) drag.timer = setTimeout(() => { if (drag && !drag.active) startDrag(drag.x0, drag.y0); }, 220);
});
document.addEventListener("pointermove", (e) => {
  if (!drag || e.pointerId !== drag.pointerId) return;
  if (!drag.active) {
    const dist = Math.hypot(e.clientX - drag.x0, e.clientY - drag.y0);
    if (drag.touch) { if (dist > 8) { clearTimeout(drag.timer); drag = null; } return; }   // that was a scroll
    if (dist < 6) return;
    startDrag(e.clientX, e.clientY);
  }
  moveDrag(e.clientX, e.clientY);
});
document.addEventListener("pointerup", (e) => {
  if (!drag || e.pointerId !== drag.pointerId) return;
  clearTimeout(drag.timer);
  if (drag.active) endDrag(false); else drag = null;
});
document.addEventListener("pointercancel", () => { if (!drag) return; clearTimeout(drag.timer); if (drag.active) endDrag(true); else drag = null; });
document.addEventListener("touchmove", (e) => { if (drag && drag.active) e.preventDefault(); }, { passive: false });
document.addEventListener("contextmenu", (e) => { if (e.target.closest(".fv-item")) e.preventDefault(); });

// Where an item shows on the Fridge page.
const groupOf = (it) => it.storage === "pantry" ? "counter" : (it.zone === "counter" ? "middle" : it.zone);

// Whole-fridge haunt level: weighted by weight, so a forgotten chicken counts more than a lemon.
function fridgeHaunt() {
  const items = state.items.filter((i) => !i.frozen);
  if (!items.length) return null;
  const kg = items.reduce((s, i) => s + i.kg, 0) || 1;
  const h = items.reduce((s, i) => s + Math.min(hauntLevel(i), 1.15) * i.kg, 0) / kg;
  const counts = { fresh: 0, soon: 0, haunting: 0 };
  items.forEach((i) => { const x = hauntLevel(i); counts[x >= 1 ? "haunting" : x >= 0.5 ? "soon" : "fresh"]++; });
  return { h, counts };
}

function renderFridge() {
  const el = $("#screen-fridge");
  if (!state.items.length) {
    el.innerHTML = `
      <header class="masthead">
        <p class="masthead-date mono">${new Date(now()).toLocaleDateString("en-CA", { weekday: "long", month: "long", day: "numeric" })}</p>
        <h1 class="masthead-title">Your fridge is empty. Nothing to haunt it yet.</h1>
      </header>
      <div class="empty">
        <div class="empty-mark">${icon("logo")}</div>
        <h2>Start with a receipt</h2>
        <p>Scan a grocery receipt and every item gets an estimated expiry date. SpoilSpecter then tells you what to use first.</p>
        <div class="btn-row">
          <button class="btn btn-primary" data-action="scan">${icon("camera")}Scan receipt</button>
          <button class="btn btn-secondary" data-action="scanSample">${icon("receipt")}Use sample receipt</button>
        </div>
      </div>`;
    return;
  }
  const fr = fridgeItems();
  const ghosts = fr.filter((i) => status(i) === "ghost");
  const first = fr.filter((i) => daysLeft(i) <= 3).sort(byUrgency);
  const frozen = state.items.filter((i) => i.frozen).sort(byUrgency);
  const soonCount = first.filter((i) => status(i) !== "ghost").length;

  const checkable = ghosts.filter((i) => pastKind(i) === "check").length;
  const notice = ghosts.length ? `<div class="notice">${icon("triangle-alert")}<div><b>${plural(ghosts.length, "item")} ${ghosts.length === 1 ? "is" : "are"} past ${ghosts.length === 1 ? "its" : "their"} date.</b>
    ${checkable ? `For ${checkable === ghosts.length ? (ghosts.length === 1 ? "it" : "all of them") : checkable + " of them"}, the date is about quality, not safety, so check before you throw anything out.` : "Raw meat, fish and leftovers should follow the date."}
    <button class="link-btn" data-action="learnDates">Best before vs expiry${icon("chevron-right")}</button></div></div>` : "";

  const firstHTML = first.length ? `
    <div class="section">
      <div class="section-head"><h2>Use first</h2><span class="count">next 3 days</span></div>
      <ol class="first-list">${first.slice(0, 5).map((it) => {
        const st = status(it), d = daysLeft(it);
        const big = st === "ghost" ? icon("ghost") : d;
        const small = st === "ghost" ? { expired: "expired", past: "past date", check: "check it" }[pastKind(it)] : d === 0 ? "today" : d === 1 ? "day left" : "days left";
        return `<li class="first-item">
          <div class="first-days is-${st}">${big}<small>${small}</small></div>
          <div style="min-width:0"><button class="first-name" data-action="item" data-id="${it.id}">${esc(it.name)}</button>
            <div class="first-meta">${zoneLabel(groupOf(it))} · ${it.opened ? "opened" : "bought"} ${fmtShort(it.opened ? it.openedAt : it.addedAt)}</div></div>
          ${st === "ghost" ? `<button class="link-btn" data-action="item" data-id="${it.id}">Check${icon("chevron-right")}</button>`
                           : `<button class="link-btn" data-action="cookWith" data-key="${it.key}">Recipes${icon("chevron-right")}</button>`}
        </li>`;
      }).join("")}</ol>
    </div>` : "";

  const zones = ZONES.map((z) => {
    const items = fr.filter((i) => groupOf(i) === z.id).sort(byUrgency);
    if (!items.length) return "";
    return `<div class="zone"><div class="zone-head"><h3>${z.id === "counter" ? icon("archive") : ""}${z.label}</h3><span>${plural(items.length, "item")}</span></div>${items.map(itemRow).join("")}</div>`;
  }).join("");
  const fh = fridgeHaunt();
  const freezer = `<div class="zone"><div class="zone-head"><h3>${icon("snowflake")}Freezer</h3><span>${frozen.length ? plural(frozen.length, "item") : ""}</span></div>
    ${frozen.length ? frozen.map(itemRow).join("") : `<div class="zone-empty">Freezing an item pauses its clock. Open any item and choose Freeze.</div>`}</div>`;

  // Masthead: today's date and one plain sentence about what matters most right now.
  const live = fr.filter((i) => status(i) !== "ghost").sort(byUrgency);
  const top = live[0];
  const tonight = planWeek().days[0];
  let headline;
  if (ghosts.length) headline = `${ghosts.length === 1 ? `Your ${esc(lower(ghosts[0].name))} is` : `${ghosts.length} things are`} haunting the back of the fridge.`;
  else if (top && daysLeft(top) <= 1) headline = `Use the ${esc(lower(top.name))} ${daysLeft(top) === 0 ? "today" : "by tomorrow"}.`;
  else if (soonCount) headline = `${soonCount === 1 ? "One thing needs" : `${soonCount} things need`} you in the next 3 days.`;
  else headline = "Everything's fresh. Nothing needs you today.";
  const view = state.view === "fridge" ? "fridge" : "list";

  el.innerHTML = `
    <header class="masthead">
      <p class="masthead-date mono">${new Date(now()).toLocaleDateString("en-CA", { weekday: "long", month: "long", day: "numeric" })}</p>
      <h1 class="masthead-title">${headline}</h1>
      ${tonight && tonight.r ? `<button class="masthead-plan" data-action="openPlan">${icon("calendar-days")}Tonight: <b>${esc(tonight.r.title)}</b>${icon("chevron-right")}</button>` : ""}
    </header>
    <div class="strip">
      <div><b>${state.items.length}</b><span>tracked${frozen.length ? ` · ${frozen.length} frozen` : ""}</span></div>
      <div><b class="${soonCount ? "urgent-text" : ""}">${soonCount}</b><span>to use in 3 days</span></div>
      <div class="strip-haunt"><b>${fh ? Math.round(Math.min(fh.h, 1) * 100) : 0}%</b><span>haunt level</span>${fh ? meterHTML("__fridge", fh.h, "haunt-sm") : ""}</div>
    </div>
    ${notice}${firstHTML}
    <div class="section"><div class="section-head"><h2>Everything</h2>
      <div class="seg seg-view" role="radiogroup" aria-label="View">
        <button role="radio" aria-checked="${view === "list"}" class="${view === "list" ? "on" : ""}" data-action="view" data-v="list" aria-label="List view">${icon("list")}List</button>
        <button role="radio" aria-checked="${view === "fridge"}" class="${view === "fridge" ? "on" : ""}" data-action="view" data-v="fridge" aria-label="Fridge view">${icon("layout-grid")}Fridge</button>
      </div></div>
      ${view === "fridge" ? fridgeView(fr, frozen) : zones + freezer}
    </div>`;

  if (ui.newIds.size) {
    const ids = [...ui.newIds];
    ui.newIds.clear();
    setTimeout(() => ids.forEach((id) => { const r = el.querySelector(`[data-id="${id}"].row`); if (r) r.classList.remove("is-new"); }), 1800);
  }
}

// ---------------------------------------------------------------- COOK
// ---------------------------------------------------------------- PLAN MY WEEK
// Greedy scheduler: for each night (tonight first) pick the recipe that rescues the most
// urgent food that night. "Urgent" is judged against that night's date, so an item that
// would already be gone by Thursday can't be planned for Thursday. Each item is used once,
// each recipe at most once a week, and recipes needing many extra fridge foods score lower.
const PLAN_DAYS = 5;
function planWeek() {
  const pool = rescueCandidates();
  const used = new Set();
  const days = [];
  const value = (left) => left <= 0 ? 6 : left <= 1 ? 4 : left <= 3 ? 2 : 0.6;
  for (let d = 0; d < PLAN_DAYS; d++) {
    const skip = new Set(ui.planSkip[d] || []);
    let best = null;
    for (const r of RECIPES) {
      if (used.has(r.id) || skip.has(r.id)) continue;
      const have = r.uses.filter((k) => pool.has(k) && daysLeft(pool.get(k)) - d >= 0);
      if (!have.length) continue;
      const missing = r.uses.filter((k) => !pool.has(k));
      const urgent = have.reduce((s, k) => s + value(daysLeft(pool.get(k)) - d), 0);
      const score = urgent + have.length * 0.3 - missing.length * 1.2;
      if (score > 0.5 && (!best || score > best.score)) best = { r, have, missing, score };
    }
    const date = now() + d * DAY;
    if (!best) { days.push({ d, date, empty: true }); continue; }
    used.add(best.r.id);
    const items = best.have.map((k) => pool.get(k));
    best.have.forEach((k) => pool.delete(k));
    days.push({ d, date, r: best.r, items, missing: best.missing });
  }
  const planned = days.flatMap((x) => x.items || []);
  const atRisk = [...pool.values()].filter((it) => daysLeft(it) < PLAN_DAYS).sort(byUrgency);
  const dueThisWeek = planned.filter((it) => daysLeft(it) < PLAN_DAYS).length + atRisk.length;
  return {
    days, atRisk, planned, dueThisWeek,
    plannedDue: planned.filter((it) => daysLeft(it) < PLAN_DAYS).length,
    kg: planned.reduce((s, it) => s + it.kg, 0), money: planned.reduce((s, it) => s + it.price, 0),
  };
}
const nightLabel = (d, date) => d === 0 ? "Tonight" : d === 1 ? "Tomorrow" : new Date(date).toLocaleDateString("en-CA", { weekday: "long" });

function renderPlan() {
  const p = planWeek();
  const shop = new Map();
  p.days.forEach((x) => { if (x.r) { x.missing.forEach((k) => shop.set(lower(FOODS[k].name), "fridge")); stillNeed(x.r).forEach((e) => { if (!shop.has(e)) shop.set(e, "pantry"); }); } });
  const nights = p.days.map((x) => {
    const when = `<div class="night-when"><b>${nightLabel(x.d, x.date)}</b><span class="mono">${fmtShort(x.date)}</span></div>`;
    if (x.empty) return `<li class="night is-free">${when}<div class="night-body"><p class="night-free">Free night. Nothing in the fridge needs you yet.</p></div></li>`;
    const uses = x.items.map((it) => {
      const left = daysLeft(it) - x.d;
      return left <= 1 ? `<span class="urgent-text">${esc(lower(it.name))}${left <= 0 ? " (last day)" : ""}</span>` : esc(lower(it.name));
    });
    return `<li class="night">
      ${when}
      <div class="night-body">
        <button class="night-title" data-action="recipe" data-id="${x.r.id}">${esc(x.r.title)}</button>
        <div class="night-meta">${x.r.mins} min · uses ${uses.join(", ")}</div>
        ${x.missing.length ? `<button class="night-need" data-action="buyRecipe" data-id="${x.r.id}">${icon("shopping-basket")}Buy ${esc(listNames(x.missing.map((k) => lower(FOODS[k].name))))}<span class="link-btn">Compare prices${icon("chevron-right")}</span></button>` : ""}
        <div class="night-actions">
          ${x.d === 0 ? `<button class="btn btn-primary btn-sm" data-action="planCooked" data-id="${x.r.id}">${icon("check")}Cooked it</button>` : ""}
          <button class="btn btn-quiet btn-sm" data-action="planSwap" data-day="${x.d}" data-id="${x.r.id}">${icon("shuffle")}Swap</button>
        </div>
      </div>
    </li>`;
  }).join("");
  return `
    <div class="plan-summary">
      <div><b>${p.plannedDue}<small>/${p.dueThisWeek}</small></b><span>items expiring this week, used</span></div>
      <div><b>${round1(p.kg)}<small>kg</small></b><span>food the plan rescues</span></div>
      <div><b>$${Math.round(p.money)}</b><span>kept out of the bin</span></div>
    </div>
    <ol class="nights">${nights}</ol>
    ${Object.keys(ui.planSkip).length ? `<button class="link-btn" data-action="planReset">${icon("refresh-cw")}Rebuild the plan</button>` : ""}
    ${p.atRisk.length ? `<div class="section"><div class="section-head"><h2>Won't fit this week</h2><span class="count">${plural(p.atRisk.length, "item")}</span></div>
      ${p.atRisk.map((it) => `<button class="mini-row" data-action="item" data-id="${it.id}">${icon(it.icon)}<span class="mini-name">${esc(it.name)}</span><span class="days is-${status(it)}" style="min-width:0">${daysText(it)}</span></button>`).join("")}
      <div class="btn-row" style="margin-top:12px">
        ${p.atRisk.some((it) => FOODS[it.key].freezer) ? `<button class="btn btn-secondary btn-sm" data-action="freezeAtRisk">${icon("snowflake")}Freeze what freezes</button>` : ""}
        <button class="btn btn-secondary btn-sm" data-tab="share">${icon("heart-handshake")}Give some away</button>
      </div></div>` : ""}
    ${shop.size ? `<div class="section"><div class="section-head"><h2>Shopping list for this plan</h2><button class="link-btn" data-action="buyPlan">${icon("shopping-basket")}Compare prices</button></div>
      <ul class="shop-list">${[...shop.entries()].map(([n, kind]) => `<li><span class="box"></span>${esc(n)}${kind === "pantry" ? `<small>check the pantry first</small>` : ""}</li>`).join("")}</ul></div>` : ""}
    <p class="section-note" style="margin-top:24px">The plan puts the food that expires soonest first, uses each item once, and avoids recipes that need lots of extra shopping. It updates as your fridge changes.</p>`;
}

function renderCook() {
  const el = $("#screen-cook");
  const avail = rescueCandidates();
  if (!avail.size) {
    el.innerHTML = `<h1 class="page-title">Cook before it expires</h1>
      <div class="empty"><div class="ghost-icon">${icon("chef-hat")}</div><h2>Nothing to cook with yet</h2>
      <p>Add your groceries and recipes will be ranked by what expires first.</p>
      <button class="btn btn-primary" data-action="scan">${icon("camera")}Scan receipt</button></div>`;
    return;
  }
  const modes = `<div class="seg seg-mode" role="radiogroup" aria-label="How to choose">
    ${[["plan", "calendar-days", "This week's plan"], ["pick", "list", "Pick ingredients"]].map(([m, ic, l]) =>
      `<button role="radio" aria-checked="${ui.cookMode === m}" class="${ui.cookMode === m ? "on" : ""}" data-action="cookMode" data-m="${m}">${icon(ic)}${l}</button>`).join("")}
  </div>`;
  if (ui.cookMode === "plan") {
    el.innerHTML = `<h1 class="page-title">Cook before it expires</h1>
      <p class="lede">Five nights of dinners, planned around whatever expires first.</p>${modes}${renderPlan()}`;
    return;
  }
  if (!ui.selected) ui.selected = new Set([[...avail.keys()][0]]);
  for (const k of [...ui.selected]) if (!avail.has(k)) ui.selected.delete(k);

  const sel = [...ui.selected];
  const selNames = sel.map((k) => lower(FOODS[k].name));
  let results;
  if (!sel.length) {
    results = `<p class="result-line">Pick at least one ingredient to see recipes.</p>`;
  } else {
    const matches = recipesUsingAll(ui.selected, avail);
    if (matches.length) {
      results = `<p class="result-line"><b>${plural(matches.length, "recipe")}</b> use ${esc(listNames(selNames))}</p>
        ${matches.slice(0, 8).map((x) => recipeRow(x, avail)).join("")}`;
    } else {
      results = `<p class="result-line">No recipe uses ${esc(listNames(selNames))} together. Here's what works with each one.</p>
        ${sel.map((k) => {
          const each = recipesUsingAll(new Set([k]), avail).slice(0, 3);
          return `<h3 class="group-title">With ${esc(lower(FOODS[k].name))}</h3>
            ${each.length ? each.map((x) => recipeRow(x, avail)).join("") : `<p class="zone-empty">No recipes for this one yet.</p>`}`;
        }).join("")}`;
    }
  }

  el.innerHTML = `
    <h1 class="page-title">Cook before it expires</h1>
    <p class="lede">Pick what you want to use up. Every recipe shown uses all of your picks.</p>
    ${modes}
    <div class="toggles">${[...avail.values()].map((i) => `<button class="toggle ${ui.selected.has(i.key) ? "on" : ""}" data-action="toggleIng" data-key="${i.key}" aria-pressed="${ui.selected.has(i.key)}">
      ${icon(i.icon)}${esc(i.name)}<span class="d is-${status(i)}">${daysText(i)}</span></button>`).join("")}</div>
    ${results}`;
}

// ---------------------------------------------------------------- IMPACT
// CO2e of a logged item, using that food's own footprint (beef >> lettuce).
const co2Of = (e) => e.kg * ((FOODS[e.key] && FOODS[e.key].co2) || CO2_PER_KG);

function totals(until = Infinity, since = -Infinity) {
  const t = { kg: 0, money: 0, co2: 0, rescued: 0, tossed: 0, tossedKg: 0, tossedCo2: 0 };
  for (const e of state.log) {
    if (e.at > until || e.at < since) continue;
    if (e.type === "toss") { t.tossed++; t.tossedKg += e.kg; t.tossedCo2 += co2Of(e); continue; }
    if (e.counts) { t.kg += e.kg; t.money += e.price; t.co2 += co2Of(e); t.rescued++; }
  }
  t.rate = t.rescued + t.tossed ? Math.round((t.rescued / (t.rescued + t.tossed)) * 100) : null;
  return t;
}

// Animated number: counts from what was on screen last time to the new value.
function num(key, value, dec = 0) {
  const from = ui.prevTotals ? ui.prevTotals[key] : 0;
  return `<span class="num" data-from="${from}" data-to="${value}" data-dec="${dec}">${Number(from).toFixed(dec)}</span>`;
}
function countUp(root = document) {
  root.querySelectorAll(".num[data-to]").forEach((el) => {
    const from = parseFloat(el.dataset.from), to = parseFloat(el.dataset.to), dec = +el.dataset.dec;
    el.removeAttribute("data-to");
    if (from === to) { el.textContent = to.toFixed(dec); return; }
    const start = performance.now(), dur = ui.fastAnim ? 380 : 900;
    if (to > from) el.classList.add("is-rising");
    const step = (t) => {
      const p = Math.min(1, (t - start) / dur), e = 1 - Math.pow(1 - p, 3);
      el.textContent = (from + (to - from) * e).toFixed(dec);
      if (p < 1) requestAnimationFrame(step); else setTimeout(() => el.classList.remove("is-rising"), 400);
    };
    requestAnimationFrame(step);
  });
}

// Cumulative totals per day, from the first logged action to today.
function impactSeries() {
  const evs = state.log.filter((e) => e.counts || e.type === "toss");
  const today = new Date(now()); today.setHours(23, 59, 59, 999);
  const first = evs.length ? Math.min(...evs.map((e) => e.at)) : now();
  const start = new Date(Math.min(first, today.getTime() - 6 * DAY)); start.setHours(23, 59, 59, 999);
  const out = [];
  for (let t = start.getTime(); t <= today.getTime() + 1; t += DAY) out.push({ t, ...totals(t) });
  return out;
}

function trendChart() {
  const m = ui.impactMetric;
  const meta = { kg: ["Food rescued", "kg", 1], money: ["Money saved", "$", 0], co2: ["CO₂e avoided", "kg", 1] }[m];
  const s = impactSeries();
  const W = window.innerWidth < 600 ? 380 : 700, H = 220, L = 44, R = 16, B = 28, T = 16;
  const peak = Math.max(...s.map((p) => p[m]), 0.1);
  const max = [1, 2, 5, 10, 20, 25, 50, 75, 100, 150, 200, 250, 500, 750, 1000, 2000, 5000].find((v) => v >= peak) || Math.ceil(peak);
  const x = (i) => L + (s.length < 2 ? 0 : (i / (s.length - 1)) * (W - L - R));
  const y = (v) => T + (H - T - B) * (1 - v / max);
  const pts = s.map((p, i) => `${x(i).toFixed(1)},${y(p[m]).toFixed(1)}`);
  const line = `M${pts.join(" L")}`;
  const area = `${line} L${x(s.length - 1).toFixed(1)},${y(0)} L${x(0)},${y(0)} Z`;
  const last = s[s.length - 1];
  const fmt = (v) => (meta[1] === "$" ? "$" : "") + (meta[2] ? round1(v) : Math.round(v)) + (meta[1] === "kg" ? " kg" : "");
  const grid = [0, max / 2, max].map((v) => `<line x1="${L}" x2="${W - R}" y1="${y(v)}" y2="${y(v)}" class="c-grid"/>
    <text x="${L - 8}" y="${y(v) + 4}" text-anchor="end" font-size="12" class="c-axis" font-family="IBM Plex Mono, monospace">${meta[1] === "$" ? "$" : ""}${round1(v)}</text>`).join("");
  const label = (i, txt, anchor) => `<text x="${x(i)}" y="${H - 8}" text-anchor="${anchor}" font-size="12" class="c-axis" font-family="Public Sans, sans-serif">${txt}</text>`;
  return `<div class="seg seg-sm" role="radiogroup" aria-label="Chart metric">
      ${[["kg", "Food rescued"], ["money", "Money saved"], ["co2", "CO₂e avoided"]].map(([v, l]) =>
        `<button role="radio" aria-checked="${m === v}" class="${m === v ? "on" : ""}" data-action="impactMetric" data-m="${v}">${l}</button>`).join("")}
    </div>
    <svg class="chart" viewBox="0 0 ${W} ${H}" role="img" aria-label="${meta[0]} over time, now ${fmt(last[m])}">
      ${grid}
      <path d="${area}" class="c-area"/>
      <path class="trend-line" d="${line}" fill="none" class="c-line" stroke-width="2.5" stroke-linejoin="round" stroke-linecap="round" pathLength="1"/>
      <circle cx="${x(s.length - 1)}" cy="${y(last[m])}" r="5" class="c-dot" stroke-width="2"/>
      <text x="${Math.min(x(s.length - 1), W - R) - 8}" y="${Math.max(y(last[m]) - 12, 12)}" text-anchor="end" font-size="13" font-weight="700" class="c-label" font-family="Public Sans, sans-serif">${fmt(last[m])}</text>
      ${label(0, fmtShort(s[0].t), "start")}${label(s.length - 1, "Today", "end")}
    </svg>`;
}

function weekChart() {
  const end = new Date(now()); end.setHours(0, 0, 0, 0);
  const days = Array.from({ length: 7 }, (_, i) => {
    const start = end.getTime() - (6 - i) * DAY;
    const inDay = (e) => e.at >= start && e.at < start + DAY;
    return {
      label: new Date(start).toLocaleDateString("en-CA", { weekday: "short" }),
      saved: state.log.filter((e) => e.counts && inDay(e)).reduce((s, e) => s + e.kg, 0),
      wasted: state.log.filter((e) => e.type === "toss" && inDay(e)).reduce((s, e) => s + e.kg, 0),
    };
  });
  const W = window.innerWidth < 600 ? 380 : 700, H = 210, L = 40, B = 28, T = 10;
  const peak = Math.max(...days.map((d) => Math.max(d.saved, d.wasted)));
  const max = [1, 2, 3, 4, 5, 6, 8, 10, 15, 20, 30, 40, 50, 100].find((m) => m >= peak) || Math.ceil(peak);
  const ph = H - B - T, gw = (W - L) / 7, bw = Math.min(26, gw * 0.28);
  const y = (v) => T + ph - (v / max) * ph;
  const grid = [0, max / 2, max].map((v) => `<line x1="${L}" x2="${W}" y1="${y(v)}" y2="${y(v)}" class="c-grid"/>
    <text x="${L - 8}" y="${y(v) + 4}" text-anchor="end" font-size="12" class="c-axis" font-family="IBM Plex Mono, monospace">${round1(v)}</text>`).join("");
  const bars = days.map((d, i) => {
    const cx = L + gw * i + gw / 2;
    const bar = (v, x, color) => v > 0 ? `<rect x="${x}" y="${y(v)}" width="${bw}" height="${T + ph - y(v)}" rx="2" class="${color}"><title>${round1(v)} kg</title></rect>` : "";
    return `${bar(d.saved, cx - bw - 2, "c-saved")}${bar(d.wasted, cx + 2, "c-wasted")}
      <text x="${cx}" y="${H - 8}" text-anchor="middle" font-size="12" class="${i === 6 ? "c-axis-now" : "c-axis"}" font-weight="${i === 6 ? 600 : 400}" font-family="Public Sans, sans-serif">${i === 6 ? "Today" : d.label}</text>`;
  }).join("");
  return `<svg class="chart" viewBox="0 0 ${W} ${H}" role="img" aria-label="Kilograms of food rescued and thrown out over the last 7 days">${grid}${bars}</svg>
    <div class="legend"><span><i class="c-saved"></i>Rescued (kg)</span><span><i class="c-wasted"></i>Thrown out (kg)</span></div>`;
}

// ---------------------------------------------------------------- buying trends
// Each "buy" event is matched to the last thing that happened to that item:
// thrown out = wasted; eaten / cooked / given away / frozen = used; still in the fridge = pending.
const TREND_WINDOW_DAYS = 56;

function purchaseOutcomes() {
  const last = new Map();
  for (const e of state.log) if (e.type !== "buy" && e.type !== "kept" && e.itemId) last.set(e.itemId, e.type);
  return state.log.filter((e) => e.type === "buy").map((b) => {
    const o = last.get(b.itemId);
    const outcome = o ? (o === "toss" ? "wasted" : "used") : state.items.some((i) => i.id === b.itemId) ? "pending" : "unknown";
    return { ...b, outcome };
  });
}

// Per food: how often you bought it in the last 8 weeks and how often it ended up in the bin.
// Flag a food when at least 2 purchases were thrown out AND that's at least half of them.
function buyingTrends() {
  const since = now() - TREND_WINDOW_DAYS * DAY;
  const groups = new Map();
  for (const p of purchaseOutcomes()) {
    if (p.at < since) continue;
    if (!groups.has(p.key)) groups.set(p.key, []);
    groups.get(p.key).push(p);
  }
  return [...groups.entries()].map(([key, list]) => {
    const decided = list.filter((p) => p.outcome === "used" || p.outcome === "wasted");
    const wasted = decided.filter((p) => p.outcome === "wasted");
    const rate = decided.length ? wasted.length / decided.length : 0;
    return {
      key, list, decided: decided.length, wasted: wasted.length, rate,
      money: wasted.reduce((s, p) => s + p.price, 0),
      flagged: wasted.length >= 2 && rate >= 0.5,
      good: decided.length >= 3 && wasted.length === 0,
    };
  }).sort((a, b) => b.rate - a.rate || b.wasted - a.wasted);
}
function trendFor(key) { return buyingTrends().find((t) => t.key === key && t.flagged) || null; }

function adviceFor(t) {
  const f = FOODS[t.key];
  const name = lower(f.name);
  const tips = [t.rate >= 0.75
    ? `Buy ${name} half as often, or choose the smallest pack.`
    : `Buy a smaller pack of ${name}, or skip it every other shop.`];
  if (f.freezer) tips.push(`Freeze some the day you buy it. Frozen, it keeps about ${f.freezer >= 60 ? Math.round(f.freezer / 30) + " months" : f.freezer + " days"}.`);
  else tips.push(`It only keeps about ${f.fridge} days and doesn't freeze well, so buy it closer to when you'll use it.`);
  return tips;
}

function trendRow(t) {
  const f = FOODS[t.key];
  const recent = t.list.slice(-8);
  const dots = recent.map((p) => `<span class="dot is-${p.outcome}" title="Bought ${fmtShort(p.at)}: ${p.outcome === "wasted" ? "thrown out" : p.outcome === "used" ? "used" : "not finished yet"}"></span>`).join("");
  return `<div class="trend">
    <div class="trend-top"><span class="ico-box">${icon(f.icon)}</span>
      <div style="min-width:0"><div class="trend-name">${esc(f.name)}</div>
        <div class="trend-stat">Thrown out ${t.wasted} of the last ${t.decided} you bought · about $${Math.round(t.money)} in the bin</div></div>
      <span class="trend-tag">Buy less</span></div>
    <div class="dots" aria-label="Recent purchases, oldest first">${dots}<span class="dots-label">oldest → newest</span></div>
    <ul class="trend-advice">${adviceFor(t).map((a) => `<li>${esc(a)}</li>`).join("")}</ul>
  </div>`;
}

// Demo: four weeks of past shops with some foods that keep getting thrown out.
function seedHistory() {
  const plan = {
    spinach: ["toss", "toss", "ate", "toss"], strawberries: ["toss", "ate", "toss"], yogurt: ["toss", "cook", "toss"],
    milk: ["ate", "ate", "ate", "ate"], chicken: ["cook", "cook", "freeze"], bread: ["ate", "toss", "share", "ate"], bananas: ["cook", "ate", "ate"],
  };
  const events = [];
  for (const [key, outcomes] of Object.entries(plan)) {
    const f = FOODS[key];
    outcomes.forEach((o, i) => {
      const bought = now() - (29 - 7 * i + (key.length % 3)) * DAY;
      const base = { itemId: uid(), key, name: f.name, icon: f.icon, kg: f.kg, price: f.price };
      events.push({ ...base, type: "buy", at: bought, counts: false });
      const after = o === "toss" ? f.fridge + 1 : Math.min(2, f.fridge);
      events.push({ ...base, type: o, at: Math.min(bought + after * DAY, now() - 3600000), counts: o !== "toss" });
    });
  }
  state.log = [...events, ...state.log].sort((a, b) => a.at - b.at);
  state.seeded = true;
  state.autopilot = true;
  if (!state.items.length) quietAdd(["milk", "eggs", "chicken", "spinach", "strawberries", "bread", "yogurt", "bananas", "salsa", "broccoli"]);
  save();
  render();
  toast("Added 4 weeks of history. Simulated household is on: each skipped day it cooks, freezes, shops and sometimes forgets food.", "chart-column");
}

function demoTools() {
  return `<div class="section demo-tools mobile-only"><div class="section-head"><h2>Demo controls</h2></div>
    <p class="section-note">For pitching: load past shops, then skip ahead and watch the numbers change.</p>
    <button class="switch-row" role="switch" aria-checked="${!!state.autopilot}" data-action="autopilot" style="margin-top:12px">
      <span class="switch ${state.autopilot ? "on" : ""}"><i></i></span>
      <span><b>Simulated household</b><small>Each skipped day it uses, freezes, opens, buys and sometimes forgets food.</small></span></button>
    <div class="btn-row" style="margin-top:12px"><button class="btn btn-secondary" data-action="skip">${icon("fast-forward")}Skip a day</button>
    <button class="btn btn-secondary" data-action="skipWeek">${icon("fast-forward")}Skip a week</button>
    ${state.seeded ? "" : `<button class="btn btn-secondary" data-action="seed">${icon("chart-column")}Load sample history</button>`}
    <button class="btn btn-quiet" data-action="reset">${icon("rotate-ccw")}Reset demo</button></div></div>`;
}

function renderImpact() {
  const el = $("#screen-impact");
  const t = totals();
  if (!t.rescued && !t.tossed) {
    el.innerHTML = `
      <h1 class="page-title">Impact</h1>
      <div class="empty"><div class="ghost-icon">${icon("chart-column")}</div>
        <h2>Nothing to measure yet</h2>
        <p>Each time you eat, cook, freeze, give away or throw out something, it's counted here. After a few shops, SpoilSpecter also spots food you keep throwing out and suggests buying less of it.</p>
        <div class="btn-row"><button class="btn btn-primary" data-tab="fridge">${icon("refrigerator")}Go to your fridge</button>
        ${state.seeded ? "" : `<button class="btn btn-secondary" data-action="seed">${icon("chart-column")}Load sample history</button>`}</div>
      </div>${demoTools()}`;
    return;
  }
  const trends = buyingTrends();
  const flagged = trends.filter((x) => x.flagged);
  const good = trends.filter((x) => x.good);
  const neigh = Math.round(312 + t.kg);
  const wk = totals(Infinity, now() - 7 * DAY);
  const delta = (v, unit, dec) => v > 0 ? `<div class="figure-delta">${icon("trending-up")}+${unit === "$" ? "$" : ""}${dec ? round1(v) : Math.round(v)}${unit === "kg" ? " kg" : ""} this week</div>` : `<div class="figure-delta is-flat">no change this week</div>`;
  el.innerHTML = `
    <h1 class="page-title">Impact</h1>
    <p class="lede">Food you used instead of throwing out, and what your shopping says about what to buy less of.</p>
    <div class="figures">
      <div class="figure"><div class="figure-value">${num("kg", round1(t.kg), 1)}<small>kg</small></div><div class="figure-label">food rescued · ${num("rescued", t.rescued)} items</div>${delta(wk.kg, "kg", 1)}</div>
      <div class="figure"><div class="figure-value">$${num("money", Math.round(t.money))}</div><div class="figure-label">saved</div>${delta(wk.money, "$", 0)}</div>
      <div class="figure"><div class="figure-value">${num("co2", round1(t.co2), 1)}<small>kg</small></div><div class="figure-label">CO₂e avoided</div>${delta(wk.co2, "kg", 1)}</div>
    </div>

    <div class="section"><div class="section-head"><h2>Over time</h2><span class="count">running total</span></div>${trendChart()}</div>

    <div class="section"><div class="section-head"><h2>Buying patterns</h2><span class="count">last 8 weeks</span></div>
      ${flagged.length ? flagged.map(trendRow).join("")
        : `<p class="zone-empty">No waste patterns yet. When you throw out the same food more than once, it shows up here with a suggestion.</p>`}
      ${good.length ? `<p class="section-note" style="margin-top:12px">Always used: ${esc(listNames(good.map((g) => lower(FOODS[g.key].name))))}. Keep buying these the way you do now.</p>` : ""}
    </div>

    <div class="section"><div class="section-head"><h2>Last 7 days</h2></div>${weekChart()}</div>

    <div class="section"><div class="section-head"><h2>At a glance</h2></div>
      <div class="stat-line"><span>Share of food you used before it went off</span><b>${t.rate}%</b></div>
      <div class="stat-line"><span>Items rescued</span><b>${t.rescued}</b></div>
      ${state.log.some((e) => e.type === "kept") ? `<div class="stat-line"><span>Kept after checking instead of binning by the date</span><b>${state.log.filter((e) => e.type === "kept").length}</b></div>` : ""}
      <div class="stat-line"><span>Items thrown out</span><b class="${t.tossed ? "urgent-text" : ""}">${t.tossed}${t.tossed ? ` · ${round1(t.tossedKg)} kg` : ""}</b></div>
      <div class="stat-line" style="display:block"><div style="display:flex;justify-content:space-between;gap:12px"><span>Neighbourhood this week <span class="muted">(sample figure)</span></span><b>${neigh} of 500 kg</b></div>
        <div class="bar-track"><i style="width:${Math.min(100, (neigh / 500) * 100)}%"></i></div></div>
    </div>
    ${demoTools()}
    <p class="section-note" style="margin-top:32px">Expiry dates are estimates based on USDA FoodKeeper storage guidance. CO₂e uses each food's own footprint per kg (rounded from Our World in Data, Poore &amp; Nemecek 2018), so rescuing beef counts far more than rescuing lettuce. Money saved uses typical Canadian grocery prices.</p>`;
}

// ---------------------------------------------------------------- pantry extras you own
// Extras (soy sauce, rice…) become pantry items when bought, so recipes stop listing them.
const EXTRA_CAT = { "soy sauce": "jar", "olive oil": "jar", "maple syrup": "jar", "chicken stock": "jar", "stock": "jar",
                    "mayo or hummus": "jar", "taco seasoning": "dry", "chili flakes": "dry", "dried herbs": "dry", "cinnamon": "dry" };
const extraKey = (name) => FOODS[name] ? name : "c_" + name.toLowerCase().replace(/[^a-z0-9]+/g, "_").slice(0, 30);
const hasExtra = (name) => { const k = extraKey(name); return state.items.some((i) => i.key === k); };
const stillNeed = (r) => r.extras.filter((e) => !hasExtra(e));

// ---------------------------------------------------------------- price comparison (DEMO estimates, real store links)
const money = (n) => `$${n.toFixed(2)}`;
function hash01(s) {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); }
  return (h >>> 0) / 4294967296;
}
// An ingredient to price: a food from FOODS, or a pantry extra like "soy sauce".
function ingredient(entry) {
  if (entry.key) {
    const f = FOODS[entry.key];
    return { id: entry.key, name: f.name, query: f.name.toLowerCase(), base: f.price, cat: COUPON_CAT[f.cat] || "pantry", kg: f.kg, icon: f.icon };
  }
  return { id: "x_" + entry.name, name: entry.name.charAt(0).toUpperCase() + entry.name.slice(1), query: entry.name.replace(/^mayo or /, ""),
           base: EXTRA_PRICES[entry.name] || 3.99, cat: "pantry", kg: null, icon: "package" };
}
// Usable coupons: subscribed, not used, not expired.
const liveCoupons = () => (state.coupons || []).filter((c) => !c.used && c.expiresAt > now());
function couponFor(storeId, cat, price) {
  let best = null;
  for (const c of liveCoupons()) {
    if (c.store !== storeId) continue;
    if (!(c.cat === cat || (c.cat === "any" && price >= 5))) continue;
    const off = Math.min(price, c.kind === "amount" ? c.value : price * c.value / 100);
    if (!best || off > best.off) best = { c, off };
  }
  return best;
}
function quote(store, ing) {
  const mult = ing.cat === "produce" && store.produce ? store.produce : store.factor;
  const jitter = 0.93 + hash01(store.id + ing.id) * 0.14;          // stores don't price everything the same way
  const pack = store.pack || 1;
  const price = Math.round(ing.base * mult * jitter * pack * 100) / 100;
  const cp = couponFor(store.id, ing.cat, price);
  return { store, price, coupon: cp, final: Math.round((price - (cp ? cp.off : 0)) * 100) / 100, pack,
           unit: ing.kg ? price / (ing.kg * pack) : null, km: distKm(HOME, store) };
}

// Sheet: every missing ingredient with its price at each store; each option opens that store's real search.
function openBuy(spec) {
  ui.buy = { more: new Set(), sort: "price", ...spec };
  renderBuy();
}
function renderBuy() {
  const b = ui.buy;
  const list = [...b.foods.map((k) => ({ key: k })), ...b.extras.filter((e) => !SKIP_EXTRAS.includes(e)).map((name) => ({ name })),
                ...[...b.more].map((k) => ({ key: k, more: true }))].map((e) => ({ ...ingredient(e), more: e.more }));
  const totals = STORES.map((s) => ({ s, total: list.reduce((t, ing) => t + quote(s, ing).final, 0) })).sort((x, y) => x.total - y.total);
  const sections = list.map((ing) => {
    const qs = STORES.map((s) => quote(s, ing));
    const cheapest = Math.min(...qs.map((q) => q.final)), nearest = Math.min(...qs.map((q) => q.km));
    qs.sort((x, y) => b.sort === "near" ? x.km - y.km : x.final - y.final);
    return `<div class="buy-ing">
      <div class="buy-ing-head">${icon(ing.icon)}<b>${esc(ing.name)}</b>${ing.more ? `<span class="tag-soft">top-up</span>` : ""}
        <button class="btn btn-secondary btn-sm bought-btn" data-action="buyBought" data-id="${esc(ing.id)}">${icon("check")}Bought</button>
        <button class="link-btn drop-btn" data-action="buyDrop" data-id="${esc(ing.id)}" aria-label="Remove ${esc(ing.name)} from the list">${icon("x")}</button></div>
      ${qs.map((q) => `<a class="buy-opt" href="${q.store.url(ing.query)}" target="_blank" rel="noopener" data-store="${q.store.id}">
        <span class="buy-store"><b>${q.store.name}</b>
          <small>${q.km.toFixed(1)} km · ${esc(q.store.how)}</small>
          <span class="buy-badges">${q.final === cheapest ? `<i class="badge-good">Lowest price</i>` : ""}${q.km === nearest ? `<i class="badge-plain">Closest</i>` : ""}${q.coupon ? `<i class="badge-coupon">${icon("ticket-percent")}Your coupon</i>` : ""}</span></span>
        <span class="buy-price">${q.coupon ? `<s>${money(q.price)}</s>` : ""}<b>${money(q.final)}</b>
          <small>${q.pack > 1 ? `${q.pack}× pack · ` : ""}${q.unit ? `${money(q.unit)}/kg` : "per pack"}</small></span>
        ${icon("external-link")}
      </a>`).join("")}
    </div>`;
  }).join("");
  const extraHave = (b.have || []).filter((k) => !b.more.has(k));
  openSheet(`
    <div class="sheet-head"><span class="ico-box">${icon("shopping-basket")}</span>
      <div><h2 class="sheet-title" id="sheetTitle">Buy missing ingredients</h2><div class="sheet-sub">${esc(b.title)}${list.length ? ` · <b class="left-count">${list.length} left to buy</b>` : ""}</div></div></div>
    ${list.length ? `
    <div class="basket">
      <div class="basket-head"><b>Everything at one store</b><span>${plural(list.length, "item")}</span></div>
      ${totals.map((t, i) => `<div class="basket-row ${i === 0 ? "is-best" : ""}"><span>${t.s.name}${t.s.pack ? " <small>(bulk)</small>" : ""}</span><span class="basket-bar"><i style="width:${Math.round((totals[0].total / t.total) * 100)}%"></i></span><b>${money(t.total)}</b></div>`).join("")}
    </div>
    <div class="seg seg-sm" role="radiogroup" aria-label="Sort stores" style="grid-template-columns:1fr 1fr;margin-bottom:8px">
      <button role="radio" aria-checked="${b.sort === "price"}" class="${b.sort === "price" ? "on" : ""}" data-action="buySort" data-s="price">Cheapest first</button>
      <button role="radio" aria-checked="${b.sort === "near"}" class="${b.sort === "near" ? "on" : ""}" data-action="buySort" data-s="near">Closest first</button>
    </div>
    ${sections}` : `<div class="all-bought">${icon("badge-check")}<div><b>${b.bought ? "All bought." : "Nothing to buy."}</b> ${b.bought ? `${plural(b.bought, "item")} added to your fridge and pantry${b.back ? ", so this recipe is ready to cook" : ""}.` : "Add something below if you're running low."}</div></div>`}
    ${extraHave.length ? `<h3 class="sub-head">Need a bit more of something you have?</h3>
      <div class="toggles">${extraHave.map((k) => `<button class="toggle" data-action="buyMore" data-key="${k}">${icon(FOODS[k].icon)}${esc(FOODS[k].name)}</button>`).join("")}</div>` : ""}
    <p class="hint" style="margin-top:16px">Prices are estimates for this demo; tap a store to check its real price and buy. Distances are straight-line from ${esc(HOME.name)}.
      ${liveCoupons().length ? "Your SpoilSpecter Plus coupons are already taken off." : `<button class="link-btn" data-tab="plus">Get coupons with SpoilSpecter Plus</button>`}</p>
    ${b.back ? `<button class="link-btn" data-action="recipe" data-id="${b.back}">${icon("chevron-left")}Back to the recipe</button>` : ""}
  `);
}

// ---------------------------------------------------------------- SpoilSpecter Plus (DEMO subscription + coupons)
function issueCoupons(n, bonus) {
  state.coupons = state.coupons || [];
  for (let i = 0; i < n; i++) {
    const tpl = COUPON_CATALOG[(state.coupons.length * 3 + i) % COUPON_CATALOG.length];
    const code = "SPEC-" + Math.random().toString(36).slice(2, 6).toUpperCase();
    state.coupons.push({ id: uid(), ...tpl, code, bonus: !!bonus, issuedAt: now(), expiresAt: now() + 30 * DAY, used: false });
  }
}
const tierOf = () => TIERS.find((t) => state.sub && t.id === state.sub.tier) || TIERS[0];
const rescuedLast30 = () => totals(Infinity, now() - 30 * DAY).kg;
const bonusReady = () => state.sub && rescuedLast30() >= 5 && !(state.bonusAt && now() - state.bonusAt < 30 * DAY);
// Monthly renewal: new coupons every 30 days while subscribed (moves with Skip a day in the demo).
function renewCoupons() {
  if (!state.sub || now() - state.sub.lastIssued < 30 * DAY) return false;
  state.sub.lastIssued = now();
  issueCoupons(tierOf().coupons);
  return true;
}

function couponCard(c) {
  const s = STORES.find((x) => x.id === c.store);
  const left = Math.ceil((c.expiresAt - now()) / DAY);
  return `<div class="coupon ${c.used ? "is-used" : ""}">
    <div class="coupon-store">${esc(s.name)}${c.bonus ? `<span class="tag-soft">${icon("gift")}rescue reward</span>` : ""}</div>
    <div class="coupon-title">${esc(c.title)}</div>
    <div class="coupon-meta mono">${c.used ? "Used" : left <= 0 ? "Expired" : `Expires ${fmtShort(c.expiresAt)} · ${plural(left, "day")} left`}</div>
    <div class="coupon-code"><span class="mono">${c.code}</span>
      ${c.used ? "" : `<button class="link-btn" data-action="couponCopy" data-code="${c.code}">${icon("copy")}Copy</button>
      <a class="link-btn" href="${s.url(c.cat === "any" ? "groceries" : c.cat)}" target="_blank" rel="noopener">${icon("external-link")}Shop</a>
      <button class="link-btn" data-action="couponUsed" data-id="${c.id}">${icon("check")}Mark used</button>`}</div>
  </div>`;
}

function renderPlus() {
  const el = $("#screen-plus");
  const tier = tierOf();
  const live = liveCoupons();
  const used = (state.coupons || []).filter((c) => c.used || c.expiresAt <= now()).slice(-6).reverse();
  const kg = rescuedLast30();
  const bonusN = tier.id === "family" ? 2 : 1;
  el.innerHTML = `
    <header class="masthead">
      <p class="masthead-date mono">SpoilSpecter Plus</p>
      <h1 class="masthead-title">Rescue food. Get paid back in groceries.</h1>
    </header>
    <div class="notice">${icon("info")}<div><b>Demo:</b> no payment is taken and these coupons aren't real offers. The store names show how partnerships with local grocers could work.</div></div>

    ${state.sub ? `
    <div class="strip">
      <div><b>${esc(tier.name)}</b><span>$${tier.price.toFixed(2)}/month</span></div>
      <div><b>${live.length}</b><span>coupons ready</span></div>
      <div><b>${fmtShort(state.sub.lastIssued + 30 * DAY)}</b><span>next ${tier.coupons} coupons</span></div>
    </div>
    <div class="section"><div class="section-head"><h2>Rescue reward</h2><span class="count">last 30 days</span></div>
      <div class="reward">
        <div class="reward-top"><span>${icon("gift")}Rescue 5 kg of food for ${bonusN === 2 ? "2 bonus coupons" : "a bonus coupon"}</span><b>${round1(Math.min(kg, 5))} / 5 kg</b></div>
        <div class="bar-track"><i style="width:${Math.min(100, (kg / 5) * 100)}%"></i></div>
        ${bonusReady() ? `<button class="btn btn-primary btn-sm" style="margin-top:12px" data-action="claimBonus">${icon("gift")}Claim ${bonusN === 2 ? "2 bonus coupons" : "your bonus coupon"}</button>`
          : state.bonusAt && now() - state.bonusAt < 30 * DAY ? `<p class="hint" style="margin:8px 0 0">Claimed this month. The next one unlocks ${fmtShort(state.bonusAt + 30 * DAY)}.</p>` : ""}
      </div>
    </div>
    <div class="section"><div class="section-head"><h2>Your coupons</h2><span class="count">applied automatically when you compare prices</span></div>
      ${live.length ? `<div class="coupons">${live.map(couponCard).join("")}</div>` : `<p class="zone-empty">No coupons left this month.</p>`}
      ${used.length ? `<h3 class="sub-head">Used or expired</h3><div class="coupons">${used.map(couponCard).join("")}</div>` : ""}
    </div>` : ""}

    <div class="section"><div class="section-head"><h2>${state.sub ? "Change plan" : "Choose a plan"}</h2><span class="count">cancel anytime</span></div>
      <div class="tiers">${TIERS.map((t) => {
        const current = tier.id === t.id;
        return `<div class="tier ${t.id === "plus" ? "is-pick" : ""} ${current ? "is-current" : ""}">
          ${t.id === "plus" ? `<div class="tier-flag">Most popular</div>` : ""}
          <h3>${esc(t.name)}</h3>
          <div class="tier-price">${t.price ? `<b>$${t.price.toFixed(2)}</b><span>/month</span>` : `<b>$0</b><span>forever</span>`}</div>
          <ul>${t.perks.map((p) => `<li>${icon("check")}${esc(p)}</li>`).join("")}</ul>
          ${current ? `<button class="btn btn-secondary btn-block" disabled>Current plan</button>`
            : t.id === "free" ? `<button class="btn btn-secondary btn-block" data-action="subCancel">Switch to Free</button>`
            : `<button class="btn ${t.id === "plus" ? "btn-primary" : "btn-secondary"} btn-block" data-action="subPick" data-tier="${t.id}">Choose ${esc(t.name)}</button>`}
        </div>`;
      }).join("")}</div>
    </div>
    <div class="section"><div class="section-head"><h2>Where coupons work</h2></div>
      ${STORES.map((s) => `<div class="mini-row">${icon("store")}<span class="mini-name">${esc(s.name)} <span class="muted" style="font-weight:400">· ${esc(s.branch)}</span></span><span class="mono muted" style="font-size:12.5px">${distKm(HOME, s).toFixed(1)} km</span></div>`).join("")}
    </div>`;
}

function openCheckout(tierId) {
  const t = TIERS.find((x) => x.id === tierId);
  openSheet(`
    <div class="sheet-head"><span class="ico-box">${icon("ticket-percent")}</span>
      <div><h2 class="sheet-title" id="sheetTitle">${esc(t.name)}</h2><div class="sheet-sub">$${t.price.toFixed(2)} a month · cancel anytime</div></div></div>
    <ul class="checkout-perks">${t.perks.map((p) => `<li>${icon("check")}${esc(p)}</li>`).join("")}</ul>
    <div class="notice">${icon("info")}<div><b>Demo checkout.</b> No card is needed and nothing is charged. In a real launch this step would use a payment provider such as Stripe.</div></div>
    <button class="btn btn-primary btn-lg btn-block" data-action="subConfirm" data-tier="${t.id}">${icon("badge-check")}Start ${esc(t.name)} (demo)</button>
  `);
}

// ---------------------------------------------------------------- SHARE
// Straight-line distance in km (haversine).
function distKm(a, b) {
  const R = 6371, rad = (d) => (d * Math.PI) / 180;
  const dLat = rad(b.lat - a.lat), dLng = rad(b.lng - a.lng);
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(rad(a.lat)) * Math.cos(rad(b.lat)) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(h));
}
// Places within SPOT_RADIUS_KM of HOME, nearest first; places without coordinates (your building) last.
function nearbySpots() {
  return COMMUNITY_SPOTS.map((s, i) => ({ ...s, i, km: s.lat ? distKm(HOME, s) : null }))
    .filter((s) => s.km === null || s.km <= SPOT_RADIUS_KM)
    .sort((a, b) => (a.km ?? 99) - (b.km ?? 99));
}
const spotSummary = (s) => s.km === null ? `${s.kind} · ${s.hours}` : `${s.kind} · ${s.km.toFixed(1)} km · ${s.hours}`;
const postPlace = (p) => p.place || (COMMUNITY_SPOTS[p.spot] || {}).name || "Other location";
const mapsUrl = (s) => `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(s.name + ", " + s.address)}`;

function renderShare() {
  const el = $("#screen-share");
  const posts = state.posts.slice().reverse();
  const spots = nearbySpots();
  el.innerHTML = `
    <h1 class="page-title">Give it away</h1>
    <p class="lede">Can't finish something in time? Take it to a food program near you or offer it to your building.</p>
    <button class="btn btn-primary btn-lg" data-action="postItem">${icon("plus")}Post an item</button>
    <div class="section"><div class="section-head"><h2>Your posts</h2><span class="count">${posts.length || ""}</span></div>
      ${posts.length ? posts.map((p) => `<div class="mini-row">${icon(p.icon)}<span class="mini-name">${esc(p.name)} <span class="muted" style="font-weight:400">· ${esc(postPlace(p))}</span></span><span class="mono muted" style="font-size:12.5px">${fmtShort(p.at)}</span></div>`).join("")
        : `<p class="zone-empty">Nothing given away yet.</p>`}
    </div>
    <div class="section"><div class="section-head"><h2>Drop-off points</h2><span class="count">within ${SPOT_RADIUS_KM} km</span></div>
      <figure class="home-card">
        <img src="${HOME.photo}" alt="${esc(HOME.name)}" loading="lazy" />
        <figcaption><span class="home-label">${icon("map-pin")}Distances measured from</span>
          <b>${esc(HOME.name)}</b><span class="mono">${esc(HOME.address)}</span>
          <a class="credit" href="${HOME.creditUrl}" target="_blank" rel="noopener">${esc(HOME.credit)}</a></figcaption>
      </figure>
      ${spots.map((s) => `<div class="place ${s.photo || s.map ? "has-img" : ""}"><span class="ico-box">${icon(s.icon)}</span><div style="min-width:0">
        <div class="spot-name">${esc(s.name)}</div>
        <div class="spot-detail">${esc(s.kind)}${s.km !== null ? ` · ${s.km.toFixed(1)} km away` : ""}</div>
        ${s.address ? `<div class="place-meta">${esc(s.address)}<br>${esc(s.hours)}</div>` : `<div class="place-meta">${esc(s.hours)}</div>`}
        ${s.note ? `<div class="place-note">${icon("info")}${esc(s.note)}</div>` : ""}
        ${s.phone || s.address ? `<div class="place-links">
          ${s.phone ? `<a class="link-btn" href="tel:${s.phone.replace(/[^\d]/g, "").slice(0, 10)}">Call ${esc(s.phone)}</a>` : ""}
          ${s.address ? `<a class="link-btn" href="${mapsUrl(s)}" target="_blank" rel="noopener">Directions</a>` : ""}</div>` : ""}
      </div>
      ${s.photo || s.map ? `<a class="place-img" href="${mapsUrl(s)}" target="_blank" rel="noopener" aria-label="Open ${esc(s.name)} in maps">
        <img src="${s.photo || s.map}" alt="${s.photo ? "Photo of " : "Map showing "}${esc(s.name)}" loading="lazy" />${s.photo ? "" : `<span class="img-tag">Map</span>`}</a>` : ""}
      </div>`).join("")}
      <p class="section-note" style="margin-top:12px">Food banks mostly accept packaged, non-perishable food, so call ahead about fresh food. Hours change; confirm before you go. Posts are saved in the app only and aren't sent to these organisations yet.</p>
      <p class="section-note">Maps © <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">OpenStreetMap contributors</a>.</p>
    </div>`;
}

// ---------------------------------------------------------------- RAIL (desktop)
function railImpact() {
  const t = totals();
  if (!t.rescued && !t.tossed) return "";
  return `<div class="section"><h2>Your impact</h2>
    <div class="rail-figs">
      <button data-tab="impact"><b>${num("kg", round1(t.kg), 1)}<small>kg</small></b><span>food rescued</span></button>
      <button data-tab="impact"><b>$${num("money", Math.round(t.money))}</b><span>saved</span></button>
      <button data-tab="impact"><b>${num("co2", round1(t.co2), 1)}<small>kg</small></b><span>CO₂e avoided</span></button>
    </div></div>`;
}
function renderRail() {
  const el = $("#rail");
  if (!state.items.length) {
    el.innerHTML = `<div class="section"><h2>Getting started</h2>
      <p class="section-note" style="margin-bottom:16px">Scan a receipt or drop a photo of one anywhere on this page.</p>
      <button class="btn btn-primary btn-block" data-action="scan">${icon("camera")}Scan receipt</button></div>${railImpact()}`;
    return;
  }
  const first = fridgeItems().sort(byUrgency).slice(0, 6);
  const tonight = planWeek().days[0];
  el.innerHTML = `${railImpact()}
    <div class="section"><h2>Use first</h2>
      ${first.length ? first.map((it) => `<button class="mini-row" data-action="item" data-id="${it.id}">${icon(it.icon)}<span class="mini-name">${esc(it.name)}</span><span class="days is-${status(it)}" style="min-width:0">${daysText(it)}</span></button>`).join("")
        : `<p class="zone-empty">Everything is in the freezer.</p>`}
    </div>
    ${tonight && tonight.r ? `<div class="section"><h2>Tonight</h2><div class="suggest">
      <h3 class="recipe-title">${esc(tonight.r.title)}</h3>
      <p>Uses your ${esc(listNames(tonight.items.map((i) => lower(i.name))))}. ${tonight.r.mins} min.</p>
      <div class="btn-row"><button class="btn btn-secondary btn-sm" data-action="recipe" data-id="${tonight.r.id}">View recipe</button>
      <button class="btn btn-quiet btn-sm" data-action="openPlan">${icon("calendar-days")}Whole week</button></div></div></div>` : ""}
    ${(() => {
      const flagged = buyingTrends().filter((t) => t.flagged).slice(0, 3);
      return flagged.length ? `<div class="section"><h2>Next shop</h2>
        ${flagged.map((t) => `<button class="mini-row" data-tab="impact">${icon(FOODS[t.key].icon)}<span class="mini-name">Buy less ${esc(lower(FOODS[t.key].name))}</span><span class="days is-soon" style="min-width:0">${t.wasted} of ${t.decided} wasted</span></button>`).join("")}
      </div>` : "";
    })()}
    <p class="rail-note">Expiry dates are estimates based on USDA FoodKeeper storage guidance. Adjust any item if its package says otherwise.</p>`;
}

// ---------------------------------------------------------------- render + navigation
function renderDates() {
  const label = fmtDate(now()) + (state.dayOffset ? ` (+${state.dayOffset}d)` : "");
  $("#sideDate").textContent = label;
  $("#topDate").textContent = fmtDate(now());
  $("#seedBtn").hidden = !!state.seeded;
  const ap = $("#autoBtn");
  ap.setAttribute("aria-checked", !!state.autopilot);
  ap.querySelector(".switch").classList.toggle("on", !!state.autopilot);
}
function render() {
  renderDates();
  ({ fridge: renderFridge, cook: renderCook, impact: renderImpact, share: renderShare, plus: renderPlus })[ui.tab]();
  renderRail();
  animateMeters();
  countUp();
  ui.prevTotals = totals();
}
function setTab(tab) {
  ui.tab = tab;
  document.querySelectorAll("[data-tab]").forEach((t) => t.classList.toggle("active", t.dataset.tab === tab));
  document.querySelectorAll(".screen").forEach((s) => s.classList.toggle("active", s.id === "screen-" + tab));
  $("#main").scrollTop = 0;
  render();
}

// ---------------------------------------------------------------- sheet
function setBackdrop(on) {
  const sheetOpen = $("#sheet").classList.contains("show");
  const scanOpen = $("#scan").classList.contains("show");
  $("#backdrop").classList.toggle("show", on || sheetOpen || scanOpen);
}
function openSheet(html, forId = null) {
  ui.sheetFor = forId;
  $("#sheetBody").innerHTML = html;
  $("#sheet").scrollTop = 0;
  $("#sheet").classList.add("show");
  setBackdrop(true);
  animateMeters();
}
function closeSheet() {
  ui.sheetFor = null;
  stopListening();
  $("#sheet").classList.remove("show");
  setBackdrop(false);
}

function openAdd() {
  if ($("#scan").classList.contains("show")) closeScan();
  openSheet(`
    <h2 class="sheet-title" id="sheetTitle">Add items</h2>
    <p class="sheet-sub" style="margin-bottom:16px">Type or say what you bought, or tap common items below.</p>
    <div class="say-row">
      <input id="sayInput" placeholder="milk, eggs and spinach" autocomplete="off" aria-label="Items to add" />
      <button class="icon-btn" id="micBtn" data-action="mic" aria-label="Say it">${icon("mic")}</button>
      <button class="btn btn-primary" style="height:44px" data-action="sayAdd">Add</button>
    </div>
    <h3 class="sub-head">Common items</h3>
    <div class="toggles">${QUICK_ADD.map((k) => `<button class="toggle" data-action="quick" data-key="${k}">${icon(FOODS[k].icon)}${esc(FOODS[k].name)}</button>`).join("")}</div>
    <h3 class="sub-head">Not on the list?</h3>
    <p class="hint" style="margin:-4px 0 8px">Pick a category and the shelf life is estimated for you.</p>
    <div class="say-row">
      <input id="customName" placeholder="e.g. hummus" autocomplete="off" aria-label="Food name" maxlength="40" />
      <select id="customCat" aria-label="Category">${Object.entries(CATEGORIES).map(([k, c]) => `<option value="${k}">${esc(c.label)}</option>`).join("")}</select>
      <button class="btn btn-primary" style="height:44px" data-action="addCustom">Add</button>
    </div>
  `);
}

function openItem(id) {
  const it = state.items.find((i) => i.id === id);
  if (!it) return closeSheet();
  const st = status(it);
  const f = FOODS[it.key];
  const h = hauntLevel(it);
  const cat = CATEGORIES[f.cat] || CATEGORIES.dry;
  const life = shelfLife(it.key, it.storage, it.opened);
  openSheet(`
    <div class="sheet-head"><span class="ico-box">${icon(it.icon)}</span>
      <div><h2 class="sheet-title" id="sheetTitle">${esc(it.name)}</h2><div class="sheet-sub is-${st}">${useWithin(it)}</div></div></div>

    ${it.frozen ? "" : `<div class="haunt-detail">
      <div class="haunt-card-top"><span class="haunt-card-label">${icon("ghost")}Haunt level</span>
        <b>${Math.round(Math.min(h, 1) * 100)}% · ${hauntStage(h)}</b></div>
      ${hauntMeter(it, "haunt-lg")}
      <div class="haunt-scale"><span>Fresh</span><span>Use soon</span><span>Expiring</span><span>Haunting</span></div>
    </div>`}

    <div class="field-label">Stored in</div>
    <div class="seg seg-tall" role="radiogroup" aria-label="Where it's stored">
      ${Object.entries(STORAGE).map(([v, l]) => {
        const d = shelfLife(it.key, v, it.opened && v !== "freezer");
        return `<button role="radio" aria-checked="${it.storage === v}" class="${it.storage === v ? "on" : ""}" data-action="setStorage" data-id="${it.id}" data-where="${v}" ${d ? "" : "disabled"}>
          ${l}<small>${lifeText(d)}</small></button>`;
      }).join("")}
    </div>

    ${canOpen(it.key) && !it.frozen ? `<button class="switch-row" role="switch" aria-checked="${!!it.opened}" data-action="toggleOpened" data-id="${it.id}">
      <span class="switch ${it.opened ? "on" : ""}"><i></i></span>
      <span><b>${it.opened ? `Opened ${fmtShort(it.openedAt)}` : "Opened today"}</b>
        <small>${it.opened ? `Opened, it keeps about ${lifeWords(shelfLife(it.key, "fridge", true))} in the fridge.` : `Once open, ${esc(lower(it.name))} keeps about ${lifeWords(shelfLife(it.key, "fridge", true))} in the fridge.`}</small></span>
    </button>` : ""}

    <p class="estimate-line">${icon("info")}Estimate: <b>${esc(cat.label)}</b> · ${STORAGE[it.storage]}${it.opened ? " · opened" : ""} → about ${lifeWords(life)}${f.custom ? " (category average)" : ""}</p>

    <dl class="facts">
      <div><dt>${it.frozen ? "Frozen" : "Bought"}</dt><dd>${fmtDate(it.addedAt)}</dd></div>
      <div><dt>Shelf</dt><dd>${it.frozen ? "Freezer" : zoneLabel(groupOf(it))}</dd></div>
      <div><dt>Weight</dt><dd>~${it.kg} kg</dd></div>
      <div><dt>Value</dt><dd>~$${it.price.toFixed(2)}</dd></div>
    </dl>
    ${it.frozen ? "" : `<div class="field-label">Date on the package</div>
    <div class="seg" role="radiogroup" aria-label="Date on the package">
      ${[["estimate", "None, estimate it"], ["best", "Best before"], ["expiry", "Expiry date"]].map(([v, l]) =>
        `<button role="radio" aria-checked="${dateType(it) === v}" class="${dateType(it) === v ? "on" : ""}" data-action="setDateType" data-id="${it.id}" data-type="${v}">${l}</button>`).join("")}
    </div>`}
    <div class="stepper">
      <button data-action="adjust" data-id="${it.id}" data-delta="-1" aria-label="One day earlier">${icon("minus")}</button>
      <div class="mid">${it.frozen ? "Good until" : DATE_WORD[dateType(it)]} ${fmtDate(it.expiresAt)}</div>
      <button data-action="adjust" data-id="${it.id}" data-delta="1" aria-label="One day later">${icon("plus")}</button>
    </div>
    <p class="hint">${it.frozen ? "Thaw it in the fridge a day before you need it." : {
      estimate: "Estimated from USDA FoodKeeper storage guidance. If the package has a date, choose its type above and match it.",
      best: "Best before is about quality (taste, texture) for unopened food stored properly. Once opened, it may not last as long.",
      expiry: "Expiry dates are about safety. Don't eat it after this date.",
    }[dateType(it)]} <button class="link-btn" data-action="learnDates">What's the difference?</button></p>
    <div class="actions">
      <button class="btn btn-primary btn-lg" data-action="ate" data-id="${it.id}">${icon("check")}Ate it</button>
      ${it.frozen
        ? `<button class="btn btn-secondary btn-lg" data-action="thaw" data-id="${it.id}">${icon("flame")}Thaw</button>`
        : `<button class="btn btn-secondary btn-lg" data-action="freeze" data-id="${it.id}" ${f.freezer ? "" : 'title="Doesn\'t freeze well"'}>${icon("snowflake")}Freeze</button>`}
      <button class="btn btn-secondary btn-lg" data-action="shareItem" data-id="${it.id}">${icon("heart-handshake")}Give away</button>
      <button class="btn btn-danger btn-lg" data-action="toss" data-id="${it.id}">${icon("trash-2")}Throw out</button>
    </div>
  `, id);
}

// ---------------------------------------------------------------- date labels explainer + check before tossing
function openLearnDates(backId) {
  ui.learnBack = backId || null;
  openSheet(`
    <h2 class="sheet-title" id="sheetTitle">Best before vs expiry</h2>
    <p class="sheet-sub" style="margin-bottom:16px">They sound alike but mean different things. Mixing them up is one of the biggest reasons good food gets thrown out.</p>
    <div class="compare">
      <div class="compare-col">
        <div class="compare-tag">Best before</div>
        <h3>About quality</h3>
        <ul>
          <li>Food is at its best taste and texture until this date, if <b>unopened</b> and stored properly.</li>
          <li>After it, food is usually still safe to eat. It may be less fresh or lose some nutrients.</li>
          <li>Found on most groceries, like milk, yogurt, bread and bagged salad.</li>
        </ul>
        <div class="compare-do">${icon("check")}Check it, then decide</div>
      </div>
      <div class="compare-col is-strict">
        <div class="compare-tag">Expiry date</div>
        <h3>About safety</h3>
        <ul>
          <li>The food may no longer be safe or meet its nutrition requirements after this date.</li>
          <li>Only a few foods have one in Canada: infant formula, meal replacements, nutritional supplements and special liquid diets.</li>
        </ul>
        <div class="compare-do">${icon("x")}Don't eat it after the date</div>
      </div>
    </div>
    <h3 class="sub-head">Past the best before? Check it</h3>
    <ol class="steps">
      <li><b>Look.</b> Mould, slime or odd colours mean it's gone. ${icon("info", "inline-i")}Firm foods like hard cheese, carrots and peppers: cut away 2.5 cm around a small mould spot. Soft foods like bread, yogurt and berries: throw them out.</li>
      <li><b>Smell.</b> Sour or off smells mean it's gone.</li>
      <li><b>Taste a little.</b> Only if it looks and smells fine.</li>
    </ol>
    <div class="notice" style="margin-bottom:12px">${icon("triangle-alert")}<div><b>Raw meat, poultry, fish and leftovers are different.</b> Bacteria that make you sick don't always smell or show. Follow the date, and freeze them before it if you won't eat them in time.</div></div>
    <p class="hint">Once a package is opened, the best before date no longer applies. Sources:
      <a href="https://inspection.canada.ca/en/inspect-and-protect/food-safety/best-dates" target="_blank" rel="noopener">Canadian Food Inspection Agency</a>,
      <a href="https://www.canada.ca/en/health-canada/services/general-food-safety-tips/how-read-food-date-labels-packaging.html" target="_blank" rel="noopener">Health Canada</a>,
      <a href="https://www.fsis.usda.gov/food-safety/safe-food-handling-and-preparation/food-safety-basics/molds-food-are-they-dangerous" target="_blank" rel="noopener">USDA (mould)</a>.</p>
    ${backId ? `<button class="link-btn" data-action="item" data-id="${backId}">${icon("chevron-left")}Back</button>` : ""}
  `);
}

// Shown instead of tossing straight away when a low-risk food is only past its best before / our estimate.
function openTossCheck(it) {
  const f = FOODS[it.key];
  const mould = f.mould === "cut"
    ? `Small mould spot? This is a firm food: cut away 2.5 cm around it and use the rest.`
    : `Any mould at all? Throw it out. Soft foods can hide mould below the surface.`;
  openSheet(`
    <div class="sheet-head"><span class="ico-box">${icon(it.icon)}</span>
      <div><h2 class="sheet-title" id="sheetTitle">Check before you throw it out</h2><div class="sheet-sub">${esc(it.name)} · ${useWithin(it)}</div></div></div>
    <p style="margin:0 0 8px">The date has passed, but for ${esc(lower(it.name))} that's about <b>quality, not safety</b>. A quick check often shows it's still good.</p>
    <ol class="steps">
      <li><b>Look:</b> ${mould}</li>
      <li><b>Smell:</b> sour or off means it's gone.</li>
      <li><b>Taste a little</b> if it looks and smells fine.</li>
    </ol>
    <div class="actions">
      <button class="btn btn-primary btn-lg" data-action="keepChecked" data-id="${it.id}" data-cook="1">${icon("chef-hat")}It's fine, cook it</button>
      <button class="btn btn-secondary btn-lg" data-action="keepChecked" data-id="${it.id}">${icon("check")}It's fine, keep it</button>
    </div>
    <button class="btn btn-danger btn-lg btn-block" style="margin-top:8px" data-action="tossConfirm" data-id="${it.id}">${icon("trash-2")}It's gone off, throw out</button>
    <button class="link-btn" style="margin-top:16px" data-action="learnDates">Best before vs expiry${icon("chevron-right")}</button>
  `, it.id);
}
function tossItem(it) {
  logEvent(it, "toss", false);
  removeItem(it.id); save(); closeSheet(); render();
  toast(`${esc(it.name)} logged as thrown out.`, "trash-2");
}

// Where to give something away. ui.giving = { type: "item", id } or { type: "custom", text }.
function givingWhat() {
  const g = ui.giving;
  if (!g) return null;
  if (g.type === "item") { const it = findItem(g.id); return it ? { name: it.name, icon: it.icon, title: lower(it.name) } : null; }
  return { name: g.text, icon: "package", title: g.text };
}
function openGivePicker() {
  const w = givingWhat();
  if (!w) return closeSheet();
  const back = ui.giving.type === "item" ? `data-action="item" data-id="${ui.giving.id}"` : `data-action="postItem"`;
  openSheet(`
    <div class="sheet-head"><span class="ico-box">${icon(w.icon)}</span>
      <div><h2 class="sheet-title" id="sheetTitle">Give away ${esc(w.title)}</h2><div class="sheet-sub">Nearest first, from ${esc(HOME.name)}.</div></div></div>
    ${nearbySpots().map((s) => `<button class="spot" data-action="giveTo" data-spot="${s.i}"><span class="ico-box">${icon(s.icon)}</span>
      <div style="min-width:0"><div class="spot-name">${esc(s.name)}</div><div class="spot-detail">${esc(spotSummary(s))}</div></div>${icon("chevron-right")}</button>`).join("")}
    <button class="spot" data-action="giveOther"><span class="ico-box">${icon("map-pin")}</span>
      <div><div class="spot-name">Other location</div><div class="spot-detail">Somewhere not listed, like a friend or another community fridge</div></div>${icon("chevron-right")}</button>
    <button class="link-btn" style="margin-top:16px" ${back}>${icon("chevron-left")}Back</button>
  `, ui.giving.type === "item" ? ui.giving.id : null);
}
function openGiveOther() {
  const w = givingWhat();
  if (!w) return closeSheet();
  openSheet(`
    <div class="sheet-head"><span class="ico-box">${icon("map-pin")}</span>
      <div><h2 class="sheet-title" id="sheetTitle">Other location</h2><div class="sheet-sub">Where are you leaving your ${esc(w.title)}?</div></div></div>
    <div class="say-row">
      <input id="placeText" placeholder="e.g. Sam's place, or a community fridge" autocomplete="off" aria-label="Location" maxlength="60" />
      <button class="btn btn-primary" style="height:44px" data-action="giveOtherSubmit">Post</button>
    </div>
    <button class="link-btn" style="margin-top:16px" data-action="giveBack">${icon("chevron-left")}Back</button>
  `);
  setTimeout(() => { const i = $("#placeText"); if (i) i.focus(); }, 250);
}
function finishGive(place) {
  const g = ui.giving, w = givingWhat();
  if (!w) return closeSheet();
  if (g.type === "item") {
    const it = findItem(g.id);
    logEvent(it, "share", !it.counted);
    removeItem(it.id);
  }
  state.posts.push({ icon: w.icon, name: w.name, place, at: now() });
  ui.giving = null;
  save(); closeSheet(); render();
  toast(`${esc(w.name)} posted to ${esc(place)}.`, "heart-handshake");
}

function openPostPicker() {
  const items = state.items.slice().sort(byUrgency);
  openSheet(`
    <h2 class="sheet-title" id="sheetTitle">Post an item</h2>
    <p class="sheet-sub" style="margin-bottom:8px">Pick something from your fridge, or describe something else you'd like to give away.</p>
    <h3 class="sub-head">Something else</h3>
    <div class="say-row">
      <input id="postText" placeholder="e.g. half a lasagna, 2 portions" autocomplete="off" aria-label="What are you giving away?" maxlength="60" />
      <button class="btn btn-primary" style="height:44px" data-action="postCustom">Next</button>
    </div>
    ${items.length ? `<h3 class="sub-head">From your fridge</h3>
      ${items.map((it) => `<button class="spot" data-action="shareItem" data-id="${it.id}"><span class="ico-box">${icon(it.icon)}</span>
        <div><div class="spot-name">${esc(it.name)}</div><div class="spot-detail ${["soon", "urgent"].includes(status(it)) ? "urgent-text" : ""}">${it.frozen ? "Frozen" : daysLeft(it) < 0 ? daysText(it) : useWithin(it)}</div></div>${icon("chevron-right")}</button>`).join("")}` : ""}
  `);
}

// Search links (always up to date) rather than fixed video IDs, which can be taken down.
// Set `video` / `url` on a recipe in data.js to point at a specific page instead.
const recipeVideoUrl = (r) => r.video || `https://www.youtube.com/results?search_query=${encodeURIComponent(r.title + " recipe")}`;
const recipeWebUrl = (r) => r.url || `https://www.allrecipes.com/search?q=${encodeURIComponent(r.title)}`;

function openRecipe(rid) {
  const r = RECIPES.find((x) => x.id === rid);
  const avail = rescueCandidates();
  const have = r.uses.filter((k) => avail.has(k));
  const missing = r.uses.filter((k) => !avail.has(k)).map((k) => lower(FOODS[k].name));
  const need = [...missing, ...stillNeed(r)];
  openSheet(`
    <div class="sheet-head"><span class="ico-box">${icon("chef-hat")}</span>
      <div><h2 class="sheet-title" id="sheetTitle">${esc(r.title)}</h2><div class="sheet-sub">${r.mins} minutes</div></div></div>
    <div class="ing-list">
      <p><b>From your fridge:</b> ${have.length ? have.map((k) => { const it = avail.get(k); const d = daysLeft(it);
        return d <= 3 ? `<span class="urgent-text">${esc(lower(it.name))} (${lower(daysText(it))})</span>` : esc(lower(it.name)); }).join(", ") : "nothing yet"}</p>
      ${need.length ? `<p class="muted"><b style="color:var(--ink)">Also need:</b> ${esc(need.join(", "))}</p>` : ""}
    </div>
    ${need.filter((n) => !SKIP_EXTRAS.includes(n)).length
      ? `<button class="btn btn-secondary btn-block buy-btn" data-action="buyRecipe" data-id="${r.id}">${icon("shopping-basket")}Buy missing ingredients<small>compare ${STORES.length} stores nearby</small></button>`
      : `<button class="link-btn" style="margin-bottom:12px" data-action="buyRecipe" data-id="${r.id}">${icon("shopping-basket")}Need more of something? Compare prices</button>`}
    <ol class="steps">${r.steps.map((s) => `<li>${esc(s)}</li>`).join("")}</ol>
    <div class="recipe-links">
      <a class="btn btn-secondary" href="${recipeVideoUrl(r)}" target="_blank" rel="noopener">${icon("play")}Watch on YouTube</a>
      <a class="btn btn-secondary" href="${recipeWebUrl(r)}" target="_blank" rel="noopener">${icon("book-open")}Full recipe</a>
    </div>
    <button class="btn btn-primary btn-lg btn-block" data-action="cooked" data-id="${r.id}" ${have.length ? "" : "disabled"}>${icon("check")}Mark as cooked</button>
    <p class="hint" style="margin-top:8px">Removes the ${have.length} fridge item${have.length === 1 ? "" : "s"} this recipe uses and counts them as rescued.</p>
  `);
}

// ---------------------------------------------------------------- item actions
// Every event carries the item id, so each purchase ("buy") can be matched to what happened to it.
function logEvent(it, type, counts) {
  state.log.push({ type, itemId: it.id, key: it.key, name: it.name, icon: it.icon, kg: it.kg, price: it.price, at: now(), counts });
}
function removeItem(id) { state.items = state.items.filter((i) => i.id !== id); }
const findItem = (id) => state.items.find((i) => i.id === id);

function freezeItem(it, close) {
  const f = FOODS[it.key];
  if (!f.freezer) { toast(`${esc(it.name)} doesn't freeze well. Try a recipe instead.`, "info"); return; }
  moveItem(it, "freezer");
  if (!it.counted) { logEvent(it, "freeze", true); it.counted = true; }
  save();
  if (close) closeSheet();
  render();
  if (!close) openItem(it.id);
  toast(`${esc(it.name)} moved to the freezer. Keeps about ${lifeWords(f.freezer)}.`, "snowflake");
}

function addItems(keys) {
  const added = keys.filter((k) => FOODS[k]).map(makeItem);
  if (!added.length) return;
  state.items.push(...added);
  added.forEach((i) => { ui.newIds.add(i.id); logEvent(i, "buy", false); });
  ui.selected = null;
  save();
  if (ui.tab !== "fridge") setTab("fridge"); else render();
  const soonest = added.slice().sort(byUrgency)[0];
  toast(added.length > 1 ? `Added ${added.length} items. ${esc(soonest.name)} expires first.` : `Added ${esc(lower(soonest.name))}.`);
}

// ---------------------------------------------------------------- demo: simulated household
// When on, every skipped day a pretend household uses, freezes, opens, forgets and buys food,
// so the impact numbers move during a pitch. Seeded random, so the same demo plays out the same way.
const SIM_STAPLES = ["milk", "eggs", "bread", "bananas", "spinach", "chicken", "yogurt", "apples", "broccoli",
                     "tomatoes", "carrots", "cheese", "strawberries", "beef", "salmon", "salsa", "pastasauce", "mushrooms"];
function seededRandom(seed) {
  let s = seed >>> 0;
  return () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; };
}
function quietAdd(keys) {
  const added = keys.filter((k) => FOODS[k]).map(makeItem);
  state.items.push(...added);
  added.forEach((i) => { ui.newIds.add(i.id); logEvent(i, "buy", false); });
  return added.length;
}
function simulateDay() {
  const r = seededRandom(state.dayOffset * 7919 + 17);
  const s = { used: 0, froze: 0, opened: 0, tossed: 0, kept: 0, bought: 0 };
  for (const it of state.items.slice()) {
    if (it.frozen) {
      if (r() < 0.06) { logEvent(it, "ate", !it.counted); removeItem(it.id); s.used++; }
      continue;
    }
    const d = daysLeft(it);
    if (d < 0) {
      if (pastKind(it) === "check" && !it.simKept && r() < 0.5) {
        it.simKept = true; it.expiresAt = now() + 2 * DAY;
        state.log.push({ type: "kept", itemId: it.id, key: it.key, name: it.name, icon: it.icon, kg: it.kg, price: it.price, at: now(), counts: false });
        s.kept++;
      } else { logEvent(it, "toss", false); removeItem(it.id); s.tossed++; }
    } else if (d <= 1) {
      const x = r();
      if (x < 0.5) { logEvent(it, r() < 0.5 ? "ate" : "cook", !it.counted); removeItem(it.id); s.used++; }
      else if (x < 0.75 && FOODS[it.key].freezer) { moveItem(it, "freezer"); if (!it.counted) { logEvent(it, "freeze", true); it.counted = true; } s.froze++; }
    } else if (r() < 0.15) {
      logEvent(it, "ate", !it.counted); removeItem(it.id); s.used++;
    } else if (!it.opened && canOpen(it.key) && r() < 0.2) {
      it.opened = true; it.openedAt = now(); it.unopenedExpires = it.expiresAt;
      if (it.storage === "pantry") { it.storage = "fridge"; }
      it.expiresAt = Math.min(it.expiresAt, now() + shelfLife(it.key, "fridge", true) * DAY);
      s.opened++;
    }
  }
  if (state.dayOffset % 3 === 0 || fridgeItems().length < 4) {
    const pool = SIM_STAPLES.slice();
    const picks = [];
    const n = 4 + Math.floor(r() * 3);
    while (picks.length < n && pool.length) picks.push(pool.splice(Math.floor(r() * pool.length), 1)[0]);
    s.bought = quietAdd(picks);
  }
  return s;
}

function skipDays(n) {
  if (ui.skipping) return;
  ui.skipping = true;
  const sum = { used: 0, froze: 0, opened: 0, tossed: 0, kept: 0, bought: 0 };
  const beforeGhosts = fridgeItems().filter((i) => status(i) === "ghost").length;
  let i = 0;
  const step = () => {
    state.dayOffset++;
    ui.planSkip = {};
    if (renewCoupons()) setTimeout(() => toast(`New month: ${tierOf().coupons} new ${tierOf().name} coupons are ready.`, "ticket-percent"), 900);
    if (state.autopilot) Object.entries(simulateDay()).forEach(([k, v]) => { sum[k] += v; });
    ui.fastAnim = n > 1;
    save(); render();
    if (ui.sheetFor && findItem(ui.sheetFor)) openItem(ui.sheetFor);
    if (++i < n) { setTimeout(step, 650); return; }
    ui.skipping = false; ui.fastAnim = false;
    const label = n > 1 ? `Moved ahead ${n} days.` : "Moved ahead one day.";
    if (state.autopilot) {
      const parts = [sum.used && `used ${sum.used}`, sum.froze && `froze ${sum.froze}`, sum.opened && `opened ${sum.opened}`,
                     sum.kept && `kept ${sum.kept} after checking`, sum.tossed && `threw out ${sum.tossed}`, sum.bought && `bought ${sum.bought}`].filter(Boolean);
      toast(`${label} Household ${parts.length ? listNames(parts) : "did nothing"}.`, "users");
    } else {
      const after = fridgeItems().filter((x) => status(x) === "ghost").length;
      const soon = fridgeItems().filter((x) => ["urgent", "soon"].includes(status(x))).length;
      if (after > beforeGhosts) toast(`${label} ${plural(after - beforeGhosts, "item")} now past the estimated date.`, "fast-forward");
      else toast(`${label} ${soon} item${soon === 1 ? "" : "s"} to use soon.`, "fast-forward");
    }
  };
  step();
}
function skipDay() { skipDays(1); }

function submitSay(text) {
  const keys = parseFoods(text);
  if (!keys.length) { toast("No food recognised. Try something like “milk and eggs”.", "info"); return; }
  closeSheet();
  showReview(keys.map((k) => ({ raw: `You entered “${FOODS[k].words[0]}”`, key: k, on: true })), "typed");
}

const actions = {
  ...SCAN_ACTIONS,
  add: () => openAdd(),
  closeSheet: () => closeSheet(),
  quick: (d) => addItems([d.key]),
  sayAdd: () => { const v = $("#sayInput").value.trim(); if (v) submitSay(v); else $("#sayInput").focus(); },
  mic: () => toggleListening(),
  item: (d) => openItem(d.id),
  adjust: (d) => {
    const it = findItem(d.id);
    it.expiresAt += Number(d.delta) * DAY;
    if (it.expiresAt <= it.addedAt) it.addedAt = it.expiresAt - DAY;
    save(); render(); openItem(it.id);
  },
  ate: (d) => {
    const it = findItem(d.id);
    logEvent(it, "ate", !it.counted);
    removeItem(it.id); save(); closeSheet(); render();
    toast(it.counted ? `Logged ${esc(lower(it.name))} as eaten.` : `Logged ${esc(lower(it.name))} as eaten. ${it.kg} kg rescued.`);
  },
  freeze: (d) => freezeItem(findItem(d.id), true),
  thaw: (d) => {
    const it = findItem(d.id);
    moveItem(it, "fridge");
    save(); closeSheet(); render();
    toast(`${esc(it.name)} moved to the fridge. Use within 2 days.`);
  },
  setStorage: (d) => {
    const it = findItem(d.id);
    if (it.storage === d.where) return;
    if (d.where === "freezer") return freezeItem(it, false);
    const wasFrozen = it.frozen;
    if (!moveItem(it, d.where)) { toast(`${esc(it.name)} doesn't keep in the ${d.where}.`, "info"); return; }
    save(); render(); openItem(it.id);
    toast(wasFrozen ? `${esc(it.name)} thawed. Use within 2 days.` : `Moved to the ${d.where}. Now about ${lifeWords(Math.max(1, daysLeft(it)))} left.`, d.where === "pantry" ? "archive" : "refrigerator");
  },
  toggleOpened: (d) => {
    const it = findItem(d.id);
    if (!it.opened) {
      it.opened = true; it.openedAt = now(); it.unopenedExpires = it.expiresAt;
      const moved = it.storage === "pantry";
      if (moved) { it.storage = "fridge"; it.frozen = false; }
      it.expiresAt = Math.min(it.expiresAt, now() + shelfLife(it.key, "fridge", true) * DAY);
      it.addedAt = Math.min(it.addedAt, now() - 1);
      save(); render(); openItem(it.id);
      toast(`${moved ? "Moved to the fridge. " : ""}Opened ${esc(lower(it.name))} keeps about ${lifeWords(shelfLife(it.key, "fridge", true))}.`, "package-open");
    } else {
      it.opened = false;
      if (it.unopenedExpires) it.expiresAt = it.unopenedExpires;
      delete it.openedAt; delete it.unopenedExpires;
      save(); render(); openItem(it.id);
      toast(`Marked ${esc(lower(it.name))} as unopened.`);
    }
  },
  addCustom: () => {
    const name = $("#customName").value.trim();
    const cat = $("#customCat").value;
    if (!name) { $("#customName").focus(); return; }
    const key = "c_" + name.toLowerCase().replace(/[^a-z0-9]+/g, "_").slice(0, 30);
    registerCustomFood(key, name.charAt(0).toUpperCase() + name.slice(1), cat);
    state.custom[key] = { name: FOODS[key].name, cat };
    closeSheet();
    addItems([key]);
    const f = FOODS[key];
    toast(`Added ${esc(lower(f.name))}. ${CATEGORIES[cat].label} keeps about ${lifeWords(shelfLife(key, f.store, false))} in the ${f.store}.`);
  },
  shareItem: (d) => { ui.giving = { type: "item", id: d.id }; openGivePicker(); },
  postItem: () => openPostPicker(),
  postCustom: () => {
    const v = $("#postText").value.trim();
    if (!v) { $("#postText").focus(); return; }
    ui.giving = { type: "custom", text: v };
    openGivePicker();
  },
  giveTo: (d) => finishGive(COMMUNITY_SPOTS[Number(d.spot)].name),
  giveOther: () => openGiveOther(),
  giveBack: () => openGivePicker(),
  giveOtherSubmit: () => {
    const v = $("#placeText").value.trim();
    if (!v) { $("#placeText").focus(); return; }
    finishGive(v);
  },
  seed: () => seedHistory(),
  toss: (d) => {
    const it = findItem(d.id);
    if (!it.frozen && daysLeft(it) < 0 && pastKind(it) === "check") openTossCheck(it);
    else tossItem(it);
  },
  tossConfirm: (d) => tossItem(findItem(d.id)),
  keepChecked: (d) => {
    const it = findItem(d.id);
    it.expiresAt = now() + 2 * DAY;
    state.log.push({ type: "kept", itemId: it.id, key: it.key, name: it.name, icon: it.icon, kg: it.kg, price: it.price, at: now(), counts: false });
    save();
    if (d.cook) { ui.selected = new Set([it.key]); ui.cookMode = "pick"; closeSheet(); setTab("cook"); }
    else { closeSheet(); render(); }
    toast(`Kept ${esc(lower(it.name))}. Use it in the next 2 days.`);
  },
  learnDates: () => openLearnDates(ui.sheetFor && findItem(ui.sheetFor) ? ui.sheetFor : null),
  setDateType: (d) => {
    const it = findItem(d.id);
    it.dateType = d.type;
    save(); render(); openItem(it.id);
  },
  cookWith: (d) => { ui.selected = new Set([d.key]); ui.cookMode = "pick"; setTab("cook"); },
  toggleIng: (d) => {
    ui.selected.has(d.key) ? ui.selected.delete(d.key) : ui.selected.add(d.key);
    render();
  },
  recipe: (d) => openRecipe(d.id),
  cooked: (d) => {
    const r = RECIPES.find((x) => x.id === d.id);
    const avail = rescueCandidates();
    const used = r.uses.filter((k) => avail.has(k)).map((k) => avail.get(k));
    used.forEach((it) => { logEvent(it, "cook", !it.counted); removeItem(it.id); });
    const kg = round1(used.reduce((s, i) => s + i.kg, 0));
    ui.selected = null;
    save(); closeSheet(); render();
    toast(`Cooked ${esc(lower(r.title))}. ${plural(used.length, "item")} used, ${kg} kg rescued.`, "chef-hat");
  },
  skip: () => skipDay(),
  skipWeek: () => skipDays(7),
  buyRecipe: (d) => {
    const r = RECIPES.find((x) => x.id === d.id);
    const avail = rescueCandidates();
    openBuy({ title: r.title, foods: r.uses.filter((k) => !avail.has(k)), extras: stillNeed(r), have: r.uses.filter((k) => avail.has(k)), back: r.id });
  },
  buyPlan: () => {
    const p = planWeek();
    const foods = new Set(), extras = new Set(), have = new Set();
    p.days.forEach((x) => { if (!x.r) return; x.missing.forEach((k) => foods.add(k)); stillNeed(x.r).forEach((e) => extras.add(e)); x.items.forEach((i) => have.add(i.key)); });
    openBuy({ title: "Everything this week's plan needs", foods: [...foods], extras: [...extras], have: [...have] });
  },
  buySort: (d) => { ui.buy.sort = d.s; renderBuy(); },
  buyBought: (d) => {
    const b = ui.buy;
    let key, name;
    if (FOODS[d.id] && (b.foods.includes(d.id) || b.more.has(d.id))) {
      key = d.id; name = FOODS[key].name;
      b.foods = b.foods.filter((k) => k !== key);
      b.more.delete(key);
    } else {
      const extra = d.id.replace(/^x_/, "");
      key = extraKey(extra);
      name = extra.charAt(0).toUpperCase() + extra.slice(1);
      if (!FOODS[key]) {
        registerCustomFood(key, name, EXTRA_CAT[extra] || "dry");
        state.custom[key] = { name, cat: EXTRA_CAT[extra] || "dry" };
      }
      b.extras = b.extras.filter((e) => e !== extra);
    }
    quietAdd([key]);
    b.bought = (b.bought || 0) + 1;
    save(); render(); renderBuy();
    const left = b.foods.length + b.extras.filter((e) => !SKIP_EXTRAS.includes(e)).length + b.more.size;
    toast(`Added ${esc(lower(name))} to your ${FOODS[key].store === "pantry" ? "pantry" : "fridge"}. ${left ? `${left} left to buy.` : "That's everything."}`, "check");
  },
  buyMore: (d) => { ui.buy.more.add(d.key); renderBuy(); },
  buyDrop: (d) => {
    const b = ui.buy;
    b.foods = b.foods.filter((k) => k !== d.id);
    b.extras = b.extras.filter((e) => "x_" + e !== d.id);
    b.more.delete(d.id);
    renderBuy();
  },
  subPick: (d) => openCheckout(d.tier),
  subConfirm: (d) => {
    const t = TIERS.find((x) => x.id === d.tier);
    const upgrade = !!state.sub;
    state.sub = { tier: t.id, since: now(), lastIssued: now() };
    issueCoupons(upgrade ? Math.max(0, t.coupons - liveCoupons().length) : t.coupons);
    save(); closeSheet(); render();
    toast(`Welcome to ${t.name}. ${plural(liveCoupons().length, "coupon")} ready to use.`, "badge-check");
  },
  subCancel: () => {
    if (!confirm("Switch to Free? Coupons you already have stay valid until they expire.")) return;
    state.sub = null;
    save(); render();
    toast("You're on the Free plan now.", "info");
  },
  claimBonus: () => {
    if (!bonusReady()) return;
    issueCoupons(tierOf().id === "family" ? 2 : 1, true);
    state.bonusAt = now();
    save(); render();
    toast("Bonus coupon added for rescuing 5 kg of food.", "gift");
  },
  couponCopy: (d) => {
    (navigator.clipboard ? navigator.clipboard.writeText(d.code) : Promise.reject()).then(
      () => toast(`Copied ${d.code}.`, "copy"), () => toast(`Code: ${d.code}`, "copy"));
  },
  couponUsed: (d) => {
    const c = state.coupons.find((x) => x.id === d.id);
    c.used = true; save(); render();
    toast("Coupon marked as used.");
  },
  theme: () => {
    const next = document.documentElement.getAttribute("data-theme") === "dark" ? "light" : "dark";
    localStorage.setItem("spoilspecter.theme", next);
    applyTheme(next);
  },
  view: (d) => { state.view = d.v; save(); render(); },
  openPlan: () => { ui.cookMode = "plan"; closeSheet(); setTab("cook"); },
  cookMode: (d) => { ui.cookMode = d.m; render(); },
  planSwap: (d) => {
    const day = Number(d.day);
    ui.planSkip[day] = [...(ui.planSkip[day] || []), d.id];
    render();
  },
  planReset: () => { ui.planSkip = {}; render(); toast("Plan rebuilt from what's in your fridge now.", "refresh-cw"); },
  planCooked: (d) => actions.cooked({ id: d.id }),
  freezeAtRisk: () => {
    const plan = planWeek();
    const can = plan.atRisk.filter((it) => FOODS[it.key].freezer);
    can.forEach((it) => { moveItem(it, "freezer"); if (!it.counted) { logEvent(it, "freeze", true); it.counted = true; } });
    save(); render();
    toast(`Froze ${plural(can.length, "item")} the plan couldn't fit in.`, "snowflake");
  },
  autopilot: () => {
    state.autopilot = !state.autopilot;
    save(); render();
    toast(state.autopilot ? "Simulated household on. Skip a day to watch it use, buy and waste food." : "Simulated household off.", "users");
  },
  impactMetric: (d) => { ui.impactMetric = d.m; render(); },
  reset: () => {
    if (!confirm("Reset the demo? This clears your fridge and your impact numbers.")) return;
    localStorage.removeItem(STORE);
    ui.prevTotals = null; ui.prevHaunt = new Map();
    Object.assign(state, { items: [], log: [], posts: [], dayOffset: 0, seeded: false, autopilot: false, custom: {}, sub: null, coupons: [], bonusAt: null });
    ui.selected = null;
    closeSheet();
    setTab("fridge");
    toast("Demo reset.", "rotate-ccw");
  },
};

// ---------------------------------------------------------------- voice input
let recog = null;
function toggleListening() {
  const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
  const input = $("#sayInput");
  if (!SR) { input.focus(); toast("Voice input isn't supported in this browser. Type the items instead.", "info"); return; }
  if (recog) { stopListening(); return; }
  recog = new SR();
  recog.lang = "en-US";
  recog.interimResults = true;
  $("#micBtn").classList.add("listening");
  recog.onresult = (e) => {
    const text = [...e.results].map((r) => r[0].transcript).join(" ");
    input.value = text;
    if (e.results[e.results.length - 1].isFinal) { stopListening(); submitSay(text); }
  };
  recog.onerror = () => { stopListening(); toast("Couldn't hear that. Try typing instead.", "info"); };
  recog.onend = () => stopListening();
  recog.start();
}
function stopListening() {
  if (recog) { recog.onend = null; try { recog.stop(); } catch (e) { /* already stopped */ } recog = null; }
  const m = $("#micBtn");
  if (m) m.classList.remove("listening");
}

// ---------------------------------------------------------------- wiring
document.addEventListener("click", (e) => {
  if (ui.justDragged) return;                 // the click that follows a drop isn't a tap
  const el = e.target.closest("[data-action], [data-tab]");
  if (!el || el.disabled) return;
  if (el.dataset.action) {
    const fn = actions[el.dataset.action];
    if (fn) fn(el.dataset, el, e);
  } else {
    closeSheet();
    setTab(el.dataset.tab);
  }
});
document.addEventListener("keydown", (e) => {
  if (e.key === "Enter" && e.target.id === "sayInput" && e.target.value.trim()) submitSay(e.target.value);
  if (e.key === "Enter" && e.target.id === "postText") actions.postCustom();
  if (e.key === "Enter" && e.target.id === "placeText") actions.giveOtherSubmit();
  if (e.key === "Escape") { if ($("#scan").classList.contains("show")) closeScan(); else closeSheet(); }
});
$("#backdrop").addEventListener("click", () => { if ($("#scan").classList.contains("show")) closeScan(); else closeSheet(); });

if ("serviceWorker" in navigator && location.protocol.startsWith("http")) {
  navigator.serviceWorker.register("sw.js").catch(() => { /* offline support is optional */ });
}

hydrateIcons();
applyTheme(document.documentElement.getAttribute("data-theme") || "light");
render();
