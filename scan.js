/* SpoilSpecter: receipt scanning.
   Live camera (getUserMedia) or photo upload -> canvas preprocessing -> Tesseract.js OCR in the
   browser -> receipt parsing (abbreviations, typos, non-food lines) -> review screen.
   Depends on globals from data.js / icons.js, and on app.js helpers at call time
   (addItems, toast, esc, closeSheet, setBackdrop). */

const TESSERACT_URL = "https://cdn.jsdelivr.net/npm/tesseract.js@5/dist/tesseract.min.js";

const scanState = { stream: null, token: 0, lines: [], onProgress: null };
const scanEl = () => document.getElementById("scan");

// ---------------------------------------------------------------- text matching
function lev(a, b) {
  if (Math.abs(a.length - b.length) > 1) return 2;
  const prev = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    let diag = prev[0];
    prev[0] = i;
    for (let j = 1; j <= b.length; j++) {
      const tmp = prev[j];
      prev[j] = Math.min(prev[j] + 1, prev[j - 1] + 1, diag + (a[i - 1] === b[j - 1] ? 0 : 1));
      diag = tmp;
    }
  }
  return prev[b.length];
}

// One word -> FOODS key, tolerating plurals and (for longer words) a single OCR typo.
function matchWord(w) {
  if (!w) return null;
  const variants = [w, w.replace(/es$/, ""), w.replace(/s$/, "")];
  for (const [key, f] of Object.entries(FOODS)) {
    if (variants.some((v) => f.words.includes(v))) return key;
  }
  if (w.length >= 5) {
    for (const [key, f] of Object.entries(FOODS)) {
      if (f.words.some((fw) => fw.length >= 5 && lev(w, fw) <= 1)) return key;
    }
  }
  return null;
}

// Free text ("milk, two bananas and spinach") -> unique FOODS keys in order.
function parseFoods(text) {
  const found = [];
  text.toLowerCase().split(/[^a-z]+/).filter(Boolean).forEach((t) => {
    const k = matchWord(t);
    if (k && !found.includes(k)) found.push(k);
  });
  return found;
}

function expandToken(t) {
  if (t in ABBREV) return ABBREV[t];
  if (t.length >= 4) {
    for (const [abbr, word] of Object.entries(ABBREV)) {
      if (abbr.length >= 4 && lev(t, abbr) <= 1) return word;
    }
  }
  return t;
}

const SKIP_LINE = /\b(sub-?total|total|tax|tps|tvq|hst|gst|pst|change|cash|visa|debit|credit|mastercard|amex|balance|thank|approved|card|cashier|member|points|savings|saved|items? sold|market|grocery|store|tel|phone|www)\b/i;

// OCR text -> review lines: { raw, key, on, note }
function parseReceipt(text) {
  const out = [];
  for (const rawLine of text.split(/\r?\n/)) {
    const raw = rawLine.replace(/\s+/g, " ").trim();
    if (raw.length < 3 || !/[a-z]{3,}/i.test(raw)) continue;
    if (SKIP_LINE.test(raw) || /#\s?\d/.test(raw) || /\d{1,2}[\/:-]\d{2}/.test(raw)) continue;
    const tokens = raw.toLowerCase().split(/[^a-z0-9]+/).filter((t) => t && !/\d/.test(t));
    if (!tokens.length) continue;
    if (tokens.some((t) => NON_FOOD.includes(t))) { out.push({ raw, key: null, on: false, note: "Not food" }); continue; }
    let key = null;
    for (const t of tokens.map(expandToken)) { key = matchWord(t); if (key) break; }
    out.push({ raw, key, on: !!key, note: key ? null : "Not recognised" });
  }
  return out;
}

// ---------------------------------------------------------------- OCR engine
let tesseractLoad = null;
let workerPromise = null;
function loadTesseract() {
  if (window.Tesseract) return Promise.resolve();
  if (!tesseractLoad) {
    tesseractLoad = new Promise((resolve, reject) => {
      const s = document.createElement("script");
      s.src = TESSERACT_URL;
      s.onload = resolve;
      s.onerror = () => { tesseractLoad = null; s.remove(); reject(new Error("Could not load text recognition")); };
      document.head.appendChild(s);
    });
  }
  return tesseractLoad;
}
function getWorker() {
  if (!workerPromise) {
    workerPromise = (async () => {
      const w = await Tesseract.createWorker("eng", 1, { logger: (m) => scanState.onProgress && scanState.onProgress(m) });
      await w.setParameters({ tessedit_pageseg_mode: "6", preserve_interword_spaces: "1" });
      return w;
    })().catch((e) => { workerPromise = null; throw e; });
  }
  return workerPromise;
}

// Scale to a size OCR likes, convert to grayscale and stretch contrast.
function prepareCanvas(source, w, h) {
  const scale = Math.min(1, 1800 / Math.max(w, h)) * (Math.max(w, h) < 1000 ? 1000 / Math.max(w, h) : 1);
  const c = document.createElement("canvas");
  c.width = Math.round(w * scale);
  c.height = Math.round(h * scale);
  const ctx = c.getContext("2d", { willReadFrequently: true });
  ctx.drawImage(source, 0, 0, c.width, c.height);
  const img = ctx.getImageData(0, 0, c.width, c.height);
  const d = img.data;
  let lo = 255, hi = 0;
  for (let i = 0; i < d.length; i += 4) {
    const v = 0.299 * d[i] + 0.587 * d[i + 1] + 0.114 * d[i + 2];
    d[i] = v;
    if (v < lo) lo = v;
    if (v > hi) hi = v;
  }
  const range = Math.max(1, hi - lo);
  for (let i = 0; i < d.length; i += 4) {
    const v = ((d[i] - lo) / range) * 255;
    d[i] = d[i + 1] = d[i + 2] = v;
  }
  ctx.putImageData(img, 0, 0);
  return c;
}

// ---------------------------------------------------------------- views
function showScan(dark) {
  const el = scanEl();
  el.className = "scan show" + (dark ? " dark" : "");
  setBackdrop(true);
}
function scanHead(title, closeLabel = "Close") {
  return `<div class="scan-head"><h2>${title}</h2><button data-action="scanClose">${icon("x")}${closeLabel}</button></div>`;
}

function openScan() {
  closeSheet();
  scanState.token++;
  showScan(true);
  scanEl().innerHTML = `
    ${scanHead("Scan receipt")}
    <div class="scan-body">
      <div class="viewfinder" id="viewfinder">
        <video id="camVideo" playsinline muted autoplay></video>
        <div class="guide"><span></span><span></span><span></span><span></span></div>
        <div class="vf-hint"><span>Fit the whole receipt inside the frame</span></div>
      </div>
    </div>
    <div class="scan-foot">
      <div class="cam-controls">
        <button class="cam-side" data-action="scanUpload">${icon("image-up")}Upload</button>
        <button class="shutter" id="shutter" data-action="scanCapture" aria-label="Take photo" disabled></button>
        <button class="cam-side" data-action="scanSample">${icon("receipt")}Sample</button>
      </div>
      <button class="type-link" data-action="add">Type items instead</button>
    </div>`;
  startCamera(scanState.token);
}

function cameraMessage(title, text, withPhotoButton) {
  const vf = document.getElementById("viewfinder");
  if (!vf) return;
  vf.innerHTML = `<div class="vf-message"><h3>${title}</h3><p>${text}</p>
    <div class="btn-row">${withPhotoButton ? `<button class="btn btn-primary" data-action="scanPhoto">${icon("camera")}Take a photo</button>` : ""}
    <button class="btn btn-secondary" data-action="scanUpload">${icon("image-up")}Upload a photo</button></div></div>`;
}

async function startCamera(token) {
  if (!window.isSecureContext || !navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
    cameraMessage("Live camera isn't available here",
      "The browser only allows the camera on secure (https) pages. You can still take or upload a photo of your receipt.", true);
    return;
  }
  try {
    const stream = await navigator.mediaDevices.getUserMedia({
      video: { facingMode: { ideal: "environment" }, width: { ideal: 1920 }, height: { ideal: 1080 } }, audio: false,
    });
    if (token !== scanState.token) { stream.getTracks().forEach((t) => t.stop()); return; }
    scanState.stream = stream;
    const video = document.getElementById("camVideo");
    video.srcObject = stream;
    await video.play();
    document.getElementById("shutter").disabled = false;
  } catch (err) {
    if (token !== scanState.token) return;
    if (err.name === "NotAllowedError" || err.name === "SecurityError") {
      cameraMessage("Camera access is blocked", "Allow camera access for this site in your browser settings, or upload a photo instead.", false);
    } else if (err.name === "NotFoundError" || err.name === "OverconstrainedError") {
      cameraMessage("No camera found", "This device doesn't seem to have a camera. Upload a photo of your receipt instead.", false);
    } else {
      cameraMessage("Couldn't start the camera", "Another app may be using it. Close it and try again, or upload a photo instead.", true);
    }
  }
}
function stopCamera() {
  if (scanState.stream) scanState.stream.getTracks().forEach((t) => t.stop());
  scanState.stream = null;
}

function closeScan() {
  scanState.token++;
  scanState.onProgress = null;
  stopCamera();
  scanEl().className = "scan";
  scanEl().innerHTML = "";
  setBackdrop(false);
}

function showProcessing(previewHTML) {
  showScan(true);
  scanEl().innerHTML = `
    ${scanHead("Reading receipt", "Cancel")}
    <div class="scan-body"><div class="processing">
      ${previewHTML}
      <div class="progress-wrap">
        <div class="progress-label"><span id="progText">Starting</span><span class="mono" id="progPct">0%</span></div>
        <div class="progress"><i id="progBar"></i></div>
      </div>
    </div></div>`;
}
function setProgress(label, frac) {
  const pct = Math.max(0, Math.min(100, Math.round(frac * 100)));
  const t = document.getElementById("progText"), p = document.getElementById("progPct"), b = document.getElementById("progBar");
  if (t) t.textContent = label;
  if (p) p.textContent = pct + "%";
  if (b) b.style.width = pct + "%";
}

function showError(title, text) {
  showScan(false);
  scanEl().innerHTML = `
    ${scanHead("Scan receipt")}
    <div class="scan-body"><div class="review"><h2 class="review-title">${title}</h2><p class="review-sub">${text}</p></div></div>
    <div class="scan-foot"><div class="btn-row">
      <button class="btn btn-secondary btn-lg" data-action="scan">${icon("camera")}Try again</button>
      <button class="btn btn-primary btn-lg" data-action="scanSample">${icon("receipt")}Use sample receipt</button>
    </div></div>`;
}

// ---------------------------------------------------------------- pipeline
async function recognise(canvas, previewUrl) {
  const token = ++scanState.token;
  stopCamera();
  showProcessing(`<img src="${previewUrl}" alt="Your receipt" />`);
  const stages = {
    "loading tesseract core": [0, .08, "Loading text recognition"],
    "initializing tesseract": [.08, .12, "Loading text recognition"],
    "loading language traineddata": [.12, .35, "Loading language data"],
    "initializing api": [.35, .4, "Getting ready"],
    "recognizing text": [.4, 1, "Reading receipt"],
  };
  scanState.onProgress = (m) => {
    if (token !== scanState.token) return;
    const s = stages[m.status];
    if (s) setProgress(s[2], s[0] + (s[1] - s[0]) * (m.progress || 0));
  };
  try {
    setProgress("Loading text recognition", 0.02);
    await loadTesseract();
    const worker = await getWorker();
    if (token !== scanState.token) return;
    setProgress("Reading receipt", 0.4);
    const { data } = await worker.recognize(canvas);
    if (token !== scanState.token) return;
    setProgress("Done", 1);
    showReview(parseReceipt(data.text || ""), "receipt");
  } catch (e) {
    if (token !== scanState.token) return;
    console.warn(e);
    showError("Text recognition didn't load",
      "Reading receipts needs an internet connection the first time. Check your connection and try again, or use the sample receipt.");
  }
}

function captureFrame() {
  const video = document.getElementById("camVideo");
  if (!video || !video.videoWidth) return;
  const canvas = prepareCanvas(video, video.videoWidth, video.videoHeight);
  recognise(canvas, canvas.toDataURL("image/jpeg", 0.85));
}

function scanFile(file) {
  if (!file || !file.type.startsWith("image/")) { toast("That file isn't an image. Choose a photo of your receipt.", "info"); return; }
  const url = URL.createObjectURL(file);
  const img = new Image();
  img.onload = () => {
    const canvas = prepareCanvas(img, img.naturalWidth, img.naturalHeight);
    recognise(canvas, url);
  };
  img.onerror = () => toast("Couldn't open that image. Try another photo.", "info");
  img.src = url;
}

function scanSample() {
  const token = ++scanState.token;
  stopCamera();
  const paper = `<div class="paper"><div class="c">${SAMPLE_RECEIPT.store}</div><hr>
    ${SAMPLE_RECEIPT.lines.map((l) => `<div class="ln"><span>${l.raw}</span><span>${l.price.toFixed(2)}</span></div>`).join("")}
    <hr><div class="ln"><span>TOTAL</span><span>${SAMPLE_RECEIPT.lines.reduce((s, l) => s + l.price, 0).toFixed(2)}</span></div></div>`;
  showProcessing(paper);
  const start = performance.now();
  const tick = (t) => {
    if (token !== scanState.token) return;
    const p = Math.min(1, (t - start) / 1200);
    setProgress("Reading receipt", p);
    if (p < 1) requestAnimationFrame(tick);
    else showReview(SAMPLE_RECEIPT.lines.map((l) => ({ raw: l.raw, key: l.key, on: !!l.key, note: l.note || null })), "receipt");
  };
  requestAnimationFrame(tick);
}

// ---------------------------------------------------------------- review
function estimateText(key) {
  const f = FOODS[key];
  const d = shelfLife(key, f.store, false);
  const where = f.store === "pantry" ? " · pantry" : "";
  if (d >= 60) return `about ${Math.round(d / 30)} months${where}`;
  return (d === 1 ? "about 1 day" : d >= 28 ? `about ${Math.round(d / 7)} weeks` : `about ${d} days`) + where;
}

function showReview(lines, source) {
  scanState.lines = lines;
  showScan(false);
  const food = lines.filter((l) => l.key).length;
  const skipped = lines.length - food;
  const sub = food
    ? `Untick anything that's wrong. Expiry dates are estimates from USDA FoodKeeper storage guidance.${skipped ? ` ${skipped} line${skipped > 1 ? "s" : ""} weren't food or couldn't be read.` : ""}`
    : "Couldn't find any food on this receipt. Try again with the whole receipt flat and well lit, or type the items instead.";
  scanEl().innerHTML = `
    ${scanHead("Check the items")}
    <div class="scan-body"><div class="review">
      <h2 class="review-title">${food ? `Found ${food} food item${food > 1 ? "s" : ""}` : "No food found"}</h2>
      <p class="review-sub">${sub}</p>
      <div class="res-list">
      ${lines.map((l, i) => {
        if (!l.key) return `<div class="res skip"><span class="check"></span><span class="ico-box">${icon("package")}</span>
          <div style="min-width:0"><div class="res-name">${l.note}</div><div class="res-raw">${esc(l.raw)}</div></div><span></span></div>`;
        const f = FOODS[l.key];
        const trend = trendFor(l.key);
        const warn = trend ? `<div class="res-warn">You threw out ${trend.wasted} of the last ${trend.decided}. ${f.freezer ? "Freeze some today?" : "Use it early this week."}</div>` : "";
        return `<button class="res ${l.on ? "on" : ""}" data-action="toggleLine" data-i="${i}" aria-pressed="${l.on}">
          <span class="check">${icon("check")}</span><span class="ico-box">${icon(f.icon)}</span>
          <div style="min-width:0"><div class="res-name">${esc(f.name)}</div><div class="res-raw">${esc(l.raw)}</div>${warn}</div>
          <span class="res-est ${shelfLife(l.key, f.store, false) <= 3 ? "is-soon" : ""}">${estimateText(l.key)}</span></button>`;
      }).join("")}
      </div>
    </div></div>
    <div class="scan-foot"><div class="btn-row">
      <button class="btn btn-secondary btn-lg" data-action="${source === "typed" ? "add" : "scan"}">${source === "typed" ? "Edit" : "Rescan"}</button>
      <button class="btn btn-primary btn-lg" id="addLines" data-action="addLines"></button>
    </div></div>`;
  updateAddButton();
}
function updateAddButton() {
  const n = scanState.lines.filter((l) => l.key && l.on).length;
  const b = document.getElementById("addLines");
  if (!b) return;
  b.textContent = n ? `Add ${n} item${n > 1 ? "s" : ""}` : "Nothing selected";
  b.disabled = !n;
}

// ---------------------------------------------------------------- actions (merged into app.js `actions`)
const SCAN_ACTIONS = {
  scan: () => openScan(),
  scanClose: () => closeScan(),
  scanCapture: () => captureFrame(),
  scanSample: () => { closeSheet(); scanSample(); },
  scanUpload: () => { const f = document.getElementById("fileInput"); f.removeAttribute("capture"); f.click(); },
  scanPhoto: () => { const f = document.getElementById("fileInput"); f.setAttribute("capture", "environment"); f.click(); },
  toggleLine: (d, el) => {
    const l = scanState.lines[Number(d.i)];
    l.on = !l.on;
    el.classList.toggle("on", l.on);
    el.setAttribute("aria-pressed", l.on);
    updateAddButton();
  },
  addLines: () => {
    const keys = scanState.lines.filter((l) => l.key && l.on).map((l) => l.key);
    closeScan();
    addItems(keys);
  },
};

// ---------------------------------------------------------------- file input + drag and drop
document.getElementById("fileInput").addEventListener("change", (e) => {
  const file = e.target.files[0];
  e.target.value = "";
  if (!file) return;
  closeSheet();
  scanFile(file);
});

let dragDepth = 0;
const hasFiles = (e) => e.dataTransfer && [...e.dataTransfer.types].includes("Files");
window.addEventListener("dragenter", (e) => { if (!hasFiles(e)) return; dragDepth++; document.getElementById("dropHint").classList.add("show"); });
window.addEventListener("dragover", (e) => { if (hasFiles(e)) e.preventDefault(); });
window.addEventListener("dragleave", () => { dragDepth = Math.max(0, dragDepth - 1); if (!dragDepth) document.getElementById("dropHint").classList.remove("show"); });
window.addEventListener("drop", (e) => {
  if (!hasFiles(e)) return;
  e.preventDefault();
  dragDepth = 0;
  document.getElementById("dropHint").classList.remove("show");
  closeSheet();
  scanFile(e.dataTransfer.files[0]);
});
