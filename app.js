/* แอปสแกนกระดาษคำตอบ — คุยกับเว็บคลังข้อสอบ (Google Apps Script) ผ่านลิงก์ /exec
   ข้อมูลในเครื่อง: exs_api (ลิงก์เซิร์ฟเวอร์), exs_token, exs_user, exs_exams (แคชชุดข้อสอบ), exs_queue (ผลที่ยังไม่ได้ส่ง) */
"use strict";
const $ = (s, r = document) => r.querySelector(s);
const esc = s => String(s == null ? "" : s).replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const LS = { get: (k, d) => { try { const v = localStorage.getItem(k); return v == null ? d : JSON.parse(v); } catch (e) { return d; } }, set: (k, v) => localStorage.setItem(k, JSON.stringify(v)) };
const uid = p => p + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
const fmt = n => (Math.round(n * 100) / 100).toString();
let toastT;
function toast(m, ms) { const t = $("#toast"); t.textContent = m; t.hidden = false; clearTimeout(toastT); toastT = setTimeout(() => { t.hidden = true; }, ms || 2800); }

/* ---------- ภาพกระดาษคำตอบที่ยังไม่ได้ส่ง: เก็บใน IndexedDB (localStorage จุไม่พอ) ---------- */
const IMG = (function () {
  let dbp = null; const mem = new Map();
  const db = () => dbp || (dbp = new Promise((res, rej) => {
    const r = indexedDB.open("exs_img", 1);
    r.onupgradeneeded = () => r.result.createObjectStore("img");
    r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error);
  }));
  const tx = (mode, fn) => db().then(d => new Promise((res, rej) => { const t = d.transaction("img", mode), q = fn(t.objectStore("img")); t.oncomplete = () => res(q && q.result); t.onerror = () => rej(t.error); }));
  return {
    put: (k, v) => { mem.set(k, v); return tx("readwrite", st => st.put(v, k)).catch(() => {}); },
    get: k => mem.has(k) ? Promise.resolve(mem.get(k)) : tx("readonly", st => st.get(k)).catch(() => undefined),
    del: k => { mem.delete(k); return tx("readwrite", st => st.delete(k)).catch(() => {}); },
    cache: mem     // ภาพที่โหลดจากเซิร์ฟเวอร์แล้วในรอบนี้ ใช้ซ้ำได้
  };
})();
const SHOWN = new Map();   // recId → dataUrl ที่เคยเปิดดูแล้ว

/* ---------- ที่อยู่เซิร์ฟเวอร์: จาก #api=… ในลิงก์ (QR จากเว็บคลัง) หรือ config.js ---------- */
(function readHash() {
  const m = /[#&]api=([^&]+)/.exec(location.hash);
  if (m) { LS.set("exs_api", decodeURIComponent(m[1])); history.replaceState(null, "", location.pathname + location.search); }
})();
const API = () => LS.get("exs_api", "") || (window.EXB_API || "");
let TOKEN = LS.get("exs_token", "");

async function call(action, data) {
  let r;
  try {
    r = await fetch(API(), { method: "POST", headers: { "Content-Type": "text/plain;charset=utf-8" }, body: JSON.stringify({ action, token: TOKEN, data: data || {} }) });
  } catch (e) { const er = new Error("เชื่อมต่อเซิร์ฟเวอร์ไม่ได้ (ไม่มีอินเทอร์เน็ต?)"); er.net = true; throw er; }
  let j;
  try { j = await r.json(); } catch (e) { const er = new Error("เซิร์ฟเวอร์ตอบกลับผิดรูปแบบ — ตรวจลิงก์ /exec และการ Deploy"); er.net = !r.ok; throw er; }
  if (j.ok) return j.data;
  if (j.code === "NOAUTH") { logout(); }
  throw new Error(j.error || "ผิดพลาด");
}

/* ---------- หน้าจอ ---------- */
const VIEWS = ["vSetup", "vLogin", "vExams", "vScan", "vList", "vReview"];
function show(id) { VIEWS.forEach(v => { $("#" + v).hidden = v !== id; }); }

async function start() {
  $("#rvLegend").innerHTML = SheetReview.legend;
  if ("serviceWorker" in navigator && location.protocol === "https:") navigator.serviceWorker.register("sw.js").catch(() => {});
  if (!API()) return show("vSetup");
  if (!TOKEN) return showLogin();
  showExams(); refreshExams();
}
$("#suGo").onclick = () => {
  const u = $("#suUrl").value.trim();
  if (!/^https:\/\/script\.google(usercontent)?\.com\/.+/.test(u)) return toast("ลิงก์ต้องเป็นของ script.google.com และลงท้ายด้วย /exec");
  LS.set("exs_api", u); showLogin();
};

/* ---------- ล็อกอิน ---------- */
async function showLogin() {
  show("vLogin"); $("#lgErr").textContent = "";
  try {
    const c = await call("publicConfig");
    if (c.schoolName) $("#lgSchool").textContent = c.schoolName;
    const logo = c.logo && (c.logo.data || c.logo.url);
    if (logo) $("#lgLogo").src = logo;
  } catch (e) { $("#lgErr").textContent = e.message; }
}
$("#lgForm").onsubmit = async ev => {
  ev.preventDefault();
  const f = ev.target, btn = f.querySelector("button"); btn.disabled = true; $("#lgErr").textContent = "";
  try {
    const r = await call("login", { username: f.u.value, password: f.p.value });
    TOKEN = r.token; LS.set("exs_token", TOKEN); LS.set("exs_user", r.user); f.p.value = "";
    showExams(); refreshExams();
  } catch (e) { $("#lgErr").textContent = e.message; }
  finally { btn.disabled = false; }
};
function logout() {
  TOKEN = ""; LS.set("exs_token", ""); stopCamera(); showLogin();
}
$("#exOut").onclick = () => { if (LS.get("exs_queue", []).length && !confirm("ยังมีผลที่ยังไม่ได้ส่งขึ้นเซิร์ฟเวอร์ ออกจากระบบเลยไหม? (ผลจะยังเก็บในเครื่องนี้)")) return; logout(); };

/* ---------- ชุดข้อสอบ ---------- */
let EXAMS = LS.get("exs_exams", []), CUR = null;
function showExams() {
  show("vExams"); stopCamera();
  const u = LS.get("exs_user", null);
  $("#exUser").textContent = u ? "ผู้ใช้: " + u.name : "";
  renderExams();
}
function renderExams() {
  const list = EXAMS.slice().sort((a, b) => (b.updated || 0) - (a.updated || 0));
  $("#exList").innerHTML = list.map(e => '<button class="exam" data-id="' + esc(e.id) + '"><div><b>' + esc(e.name) + "</b><small>ปรนัย " + e.nA + " ข้อ" + (e.nB ? " · เขียนตอบ " + e.nB : "") +
    (e.subject || e.grade ? " · " + esc([e.subject, e.grade].filter(Boolean).join(" ")) : "") +
    (e.sharedFrom ? '<br><span style="color:#1d4fa8">👥 แชร์จาก ' + esc(e.sharedFrom) + "</span>" : "") + (e.answers.some(a => !a) ? " · ⚠️ เฉลยไม่ครบ" : "") +
    (e.imgDays != null && e.imgDays <= 7 ? '<br><span style="color:var(--bad)">⚠️ ภาพกระดาษคำตอบจะถูกลบใน ' + e.imgDays + " วัน — ดาวน์โหลดเก็บได้ที่ “ผลทั้งหมด”</span>" : "") + '</small></div><span class="go">›</span></button>').join("") ||
    '<div class="empty">ยังไม่มีชุดข้อสอบ<br>สร้างที่เว็บคลังข้อสอบก่อน แล้วกด ↻</div>';
}
/* ---------- รายชื่อนักเรียน (จากเว็บคลังข้อสอบ) — ฝนเลขประจำตัวแล้วขึ้นชื่อ ---------- */
let STU = new Map();
function setStu(list) {
  STU = new Map();
  (list || []).forEach(x => { STU.set(x.id, x); const k = "#" + Number(x.id); if (!STU.has(k)) STU.set(k, x); });
}
/* เก็บแยกตามระดับชั้น: โหลดเฉพาะชั้นของชุดข้อสอบในเครื่องนี้ จำไว้ในเครื่องตามรุ่นข้อมูล (ใช้ได้ตอนออฟไลน์) */
let STUG = LS.get("exs_stug", {});   // { "ม.1": {v, rows:[[id,name,room,no],...]} }
function applyStu() { setStu(Object.values(STUG).flatMap(x => (x.rows || []).map(r => ({ id: r[0], name: r[1], cls: r[2] || "", no: r[3] || "" })))); }
applyStu();
const stuOf = sid => (sid && /^\d+$/.test(sid) ? STU.get(String(sid)) || STU.get("#" + Number(sid)) : null) || null;
const stuText = x => x.name + (x.cls || x.no ? " (" + [x.cls, x.no && "เลขที่ " + x.no].filter(Boolean).join(" ") + ")" : "");
async function refreshStudents() {
  try {
    const ix = await call("stuIndex"), all = Object.keys(ix.grades || {}), norm = g => String(g || "").replace(/\s+/g, "");
    const want = new Set();
    EXAMS.forEach(e => { const g = norm(e.grade).split("/")[0], hit = all.filter(x => norm(x) === g); (hit.length ? hit : all).forEach(x => want.add(x)); });
    const next = {};
    for (const g of want) {
      const m = ix.grades[g];
      next[g] = STUG[g] && STUG[g].v === m.v ? STUG[g] : await call("stuGrade", { g }).then(r => ({ v: r.v, rows: r.rows }));
    }
    STUG = next; LS.set("exs_stug", STUG); applyStu();
  } catch (e) {}   // ออฟไลน์/เซิร์ฟเวอร์รุ่นเก่า → ใช้ของที่จำไว้
}
async function refreshExams() {
  try { EXAMS = await call("scanExams"); LS.set("exs_exams", EXAMS); renderExams(); refreshStudents(); }
  catch (e) { if (!e.net || !EXAMS.length) toast("⚠️ " + e.message, 4000); else toast("ออฟไลน์: ใช้รายชื่อชุดที่บันทึกไว้ในเครื่อง"); }
}
$("#exReload").onclick = () => refreshExams().then(() => toast("อัปเดตแล้ว"));
$("#exList").onclick = ev => { const b = ev.target.closest(".exam"); if (b) openExam(b.dataset.id); };

/* ---------- ให้คะแนน ---------- */
const specOf = e => Object.assign({ v: 2, nA: e.nA, nB: e.nB, D: e.D }, e.fit || e.sheet || { per: 1, head: 2, inst: true, seat: true });
function scoreRec(e, rec) {
  let c = 0;
  for (let k = 0; k < e.nA; k++) if (e.answers[k] && rec.ans[k] === e.answers[k]) c++;
  rec.correct = c; rec.score = c * e.ptA + (+rec.p2 || 0); rec.max = e.nA * e.ptA + e.nB * e.ptB; return rec;
}

/* ---------- ผลการตรวจ (ในเครื่อง + เซิร์ฟเวอร์) ---------- */
let RESULTS = [];   // ของชุดที่เปิดอยู่ (จากเซิร์ฟเวอร์)
const queue = () => LS.get("exs_queue", []);
const PENDING = [];   // อ่านแล้ว กำลังเตรียมภาพ (ไม่กี่สิบมิลลิวินาที) ก่อนเข้าคิวส่ง
const pendFor = id => queue().concat(PENDING).filter(j => j.examId === id).map(j => j.rec);
function allResults() { const p = pendFor(CUR && CUR.id); return RESULTS.filter(r => !p.some(x => x.id === r.id)).concat(p); }
async function loadResults() {
  if (!CUR) return;
  try { RESULTS = await call("listResults", { examId: CUR.id }); } catch (e) { if (!e.net) toast("⚠️ " + e.message, 4000); }
  updateCounts();
}
function updateCounts() {
  const n = allResults().length, p = queue().length;
  $("#scCount").textContent = n;
  $("#scPend").textContent = p ? "⏳ รอส่ง " + p : "";
}
let pumping = false;
async function pump() {
  if (pumping) return; pumping = true;
  try {
    while (queue().length) {
      const q = queue(), j = q[0];
      try {
        const img = await IMG.get("p_" + j.rec.id);
        const list = await call("saveResult", { examId: j.examId, rec: j.rec, img: img || "" });
        if (img) { SHOWN.set(j.rec.id, img); IMG.del("p_" + j.rec.id); }
        if (CUR && j.examId === CUR.id) RESULTS = list;
        const rest = queue(), k = rest.findIndex(x => x.rec.id === j.rec.id);
        if (k >= 0) rest.splice(k, 1);
        LS.set("exs_queue", rest);
      } catch (e) {
        if (e.net) break;   // ไม่มีเน็ต: เก็บไว้ ส่งใหม่ทีหลัง
        j.tries = (j.tries || 0) + 1;
        if (j.tries >= 3) { toast("⚠️ ส่งผลไม่สำเร็จ: " + e.message, 6000); LS.set("exs_queue", q.slice(1)); }
        else { LS.set("exs_queue", q); await new Promise(r => setTimeout(r, 1500)); }
      }
      updateCounts(); renderLastState();
    }
  } finally { pumping = false; updateCounts(); renderLastState(); }
}
window.addEventListener("online", pump);
setInterval(() => { if (queue().length) pump(); }, 15000);

/* ---------- กล้อง (หน้าสแกนแบบเต็มจอ: เล็งมุม → ถ่ายเอง → โชว์ผลทับภาพ → แผ่นถัดไป) ---------- */
let stream = null, loopT = null, stable = 0, lastQ = null, waitClear = 0, wake = null, busy = false, LAST = null;
let holdUntil = 0, fails = 0, small = null, lastDiag = 0;
async function openExam(id) {
  CUR = EXAMS.find(e => e.id === id); if (!CUR) return;
  RESULTS = []; LAST = null; $("#scLast").hidden = true; $("#scRes").hidden = true;
  show("vScan"); $("#scName").textContent = CUR.name; updateCounts();
  loadResults(); pump(); startCamera();
}
async function startCamera() {
  const msg = $("#scMsg");
  if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) { setMsg("เปิดกล้องในหน้าเว็บไม่ได้ ใช้ปุ่ม 🖼 แทน"); return; }
  try {
    stream = await navigator.mediaDevices.getUserMedia({ audio: false, video: {
      facingMode: { ideal: "environment" }, width: { ideal: 1920 }, height: { ideal: 1080 }, frameRate: { ideal: 30 },
      advanced: [{ focusMode: "continuous" }, { exposureMode: "continuous" }, { whiteBalanceMode: "continuous" }] } });
  } catch (e) {
    setMsg(e && e.name === "NotAllowedError" ? "ไม่ได้รับอนุญาตให้ใช้กล้อง — กดรูปแม่กุญแจที่ช่องลิงก์ แล้วอนุญาต “กล้อง”" : "เปิดกล้องไม่ได้ (" + (e.name || e.message) + ") ใช้ปุ่ม 🖼 แทน");
    return;
  }
  const v = $("#video"); v.srcObject = stream;
  try { await v.play(); } catch (e) {}
  const tr = stream.getVideoTracks()[0], cap = tr && tr.getCapabilities ? tr.getCapabilities() : {};
  // โฟกัสอัตโนมัติต่อเนื่อง (กล้องในเว็บหลายรุ่นล็อกโฟกัสไว้ ทำให้ภาพนุ่มจนอ่านไม่ได้)
  try { if ((cap.focusMode || []).includes("continuous")) await tr.applyConstraints({ advanced: [{ focusMode: "continuous" }] }); } catch (e) {}
  $("#scTorch").hidden = !cap.torch;
  try { if ("wakeLock" in navigator) wake = await navigator.wakeLock.request("screen"); } catch (e) {}
  stable = 0; lastQ = null; waitClear = 0; fails = 0; holdUntil = 0;
  fitCam(); scanLoop();
}
function stopCamera() {
  clearTimeout(loopT);
  if (stream) stream.getTracks().forEach(t => t.stop());
  stream = null; torchOn = false; $("#scTorch").classList.remove("on");
  if (wake) { wake.release().catch(() => {}); wake = null; }
}
/** ให้ภาพกล้องเต็มพื้นที่มากที่สุด (ไม่ตัดขอบ) และกรอบวาดตรงกับภาพพอดี */
function fitCam() {
  const v = $("#video"), cam = $("#cam"), box = $("#camBox");
  if (!v.videoWidth) return;
  const W = cam.clientWidth, H = cam.clientHeight, k = Math.min(W / v.videoWidth, H / v.videoHeight);
  box.style.width = Math.round(v.videoWidth * k) + "px"; box.style.height = Math.round(v.videoHeight * k) + "px";
}
window.addEventListener("resize", fitCam);
$("#video").addEventListener("loadedmetadata", fitCam);
let torchOn = false;
$("#scTorch").onclick = async () => {
  const tr = stream && stream.getVideoTracks()[0]; if (!tr) return;
  torchOn = !torchOn;
  try { await tr.applyConstraints({ advanced: [{ torch: torchOn }] }); } catch (e) { torchOn = false; }
  $("#scTorch").classList.toggle("on", torchOn);
};
/* แตะจอเพื่อโฟกัสตรงนั้น */
$("#camBox").addEventListener("pointerdown", async ev => {
  const tr = stream && stream.getVideoTracks()[0]; if (!tr) return;
  const b = $("#camBox").getBoundingClientRect(), x = (ev.clientX - b.left) / b.width, y = (ev.clientY - b.top) / b.height;
  const ring = $("#focusRing"); ring.style.left = (x * 100) + "%"; ring.style.top = (y * 100) + "%"; ring.hidden = false; ring.classList.remove("go"); void ring.offsetWidth; ring.classList.add("go");
  setTimeout(() => { ring.hidden = true; }, 900);
  const cap = tr.getCapabilities ? tr.getCapabilities() : {};
  try {
    const adv = { pointsOfInterest: [{ x, y }] };
    if ((cap.focusMode || []).includes("single-shot")) adv.focusMode = "single-shot";
    await tr.applyConstraints({ advanced: [adv] });
    if ((cap.focusMode || []).includes("continuous")) setTimeout(() => tr.applyConstraints({ advanced: [{ focusMode: "continuous" }] }).catch(() => {}), 1500);
  } catch (e) {}
});
document.addEventListener("visibilitychange", () => {
  if (document.hidden) { if (stream) { stopCamera(); window.__resume = true; } }
  else if (window.__resume && !$("#vScan").hidden) { window.__resume = false; startCamera(); }
});
const work = document.createElement("canvas");
function frameData(src, maxSide) {
  const w0 = src.videoWidth || src.naturalWidth || src.width, h0 = src.videoHeight || src.naturalHeight || src.height;
  const k = Math.min(1, maxSide / Math.max(w0, h0));
  work.width = Math.round(w0 * k); work.height = Math.round(h0 * k);
  const g = work.getContext("2d", { willReadFrequently: true });
  g.drawImage(src, 0, 0, work.width, work.height);
  return g.getImageData(0, 0, work.width, work.height);
}
function setMsg(t, cls) { const m = $("#scMsg"); m.textContent = t; m.className = "msg" + (cls ? " " + cls : ""); }
/** กรอบเล็ง 4 มุม: มุมที่เจอสี่เหลี่ยมดำแล้วเป็นสีเขียว · เจอครบเป็นกรอบเขียวเชื่อมกัน */
function drawGuide(g, guide, hits, all) {
  const L = guide.r * 0.6, lw = Math.max(4, g.canvas.width / 110);
  g.lineCap = "round"; g.lineJoin = "round";
  guide.pts.forEach(([x, y], i) => {
    const sx = i === 0 || i === 3 ? 1 : -1, sy = i < 2 ? 1 : -1, ok = hits && hits[i];
    const ox = x - sx * L * 0.3, oy = y - sy * L * 0.3;
    g.shadowColor = "rgba(0,0,0,.55)"; g.shadowBlur = 5;
    g.strokeStyle = ok ? "#22d36b" : "rgba(255,255,255,.95)"; g.lineWidth = lw;
    g.beginPath(); g.moveTo(ox, oy + sy * L); g.lineTo(ox, oy); g.lineTo(ox + sx * L, oy); g.stroke();
    g.shadowBlur = 0;
    if (!ok) { g.fillStyle = "rgba(255,255,255,.18)"; g.fillRect(x - L * 0.22, y - L * 0.22, L * 0.44, L * 0.44); }
  });
  if (all) {
    g.strokeStyle = "rgba(34,211,107,.9)"; g.lineWidth = lw * 0.6; g.beginPath();
    all.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y))); g.closePath(); g.stroke();
  }
}
function scanLoop() {
  clearTimeout(loopT);
  if (!stream) return;
  const v = $("#video");
  if (!v.videoWidth || busy || Date.now() < holdUntil) { loopT = setTimeout(scanLoop, 120); return; }
  if (!$("#scRes").hidden) $("#scRes").hidden = true;
  const img = frameData(v, 640), guide = OMRScan.guideFor(img.width, img.height), r = OMRScan.scan(img, () => null, true, guide);
  small = { width: img.width, height: img.height };
  const ov = $("#ov"); if (ov.width !== img.width || ov.height !== img.height) { ov.width = img.width; ov.height = img.height; }
  const g = ov.getContext("2d"); g.clearRect(0, 0, ov.width, ov.height);
  if (waitClear) {
    drawGuide(g, guide, null, null);
    if (r.ok) { waitClear = 1; setMsg("✓ บันทึกแล้ว — เปลี่ยนเป็นแผ่นถัดไป", "good"); }
    else if (++waitClear > 3) { waitClear = 0; }
    loopT = setTimeout(scanLoop, 120); return;
  }
  drawGuide(g, guide, r.hits, r.ok ? r.corners : null);
  if (r.ok) {
    const moved = lastQ ? Math.max(...r.corners.map((c, i) => Math.hypot(c[0] - lastQ[i][0], c[1] - lastQ[i][1]))) : 99;
    stable = moved < img.width * 0.025 ? stable + 1 : 1; lastQ = r.corners;
    setMsg(stable >= 2 ? "กำลังอ่าน…" : "ถือนิ่ง ๆ");
    if (stable >= 2) { captureLive(); return; }
  } else {
    stable = 0; lastQ = null;
    const n = (r.hits || []).filter(Boolean).length;
    setMsg(n === 0 ? "เล็งสี่เหลี่ยมดำทั้ง 4 มุมให้อยู่ในกรอบ" : n < 4 ? "เจอแล้ว " + n + " มุม — ขยับให้มุมที่เหลืออยู่ในกรอบ" : "ถือนิ่ง ๆ ให้เห็นกระดาษชัด");
  }
  loopT = setTimeout(scanLoop, 60);
}
/** อ่านเฟรมความละเอียดเต็มทันทีที่เจอครบ 4 มุม · อ่านไม่ผ่าน = ลองเฟรมถัดไปเงียบ ๆ */
function captureLive() {
  const v = $("#video"), img = frameData(v, 2400);
  const guide = small && lastQ ? (() => { const k = img.width / small.width; return { pts: lastQ.map(([x, y]) => [x * k, y * k]), r: Math.max(img.width, img.height) * 0.05 }; })() : OMRScan.guideFor(img.width, img.height);
  const res = processImage(img, guide, true);
  stable = 0; lastQ = null;
  if (res) { fails = 0; showResult(img, res); waitClear = 1; }
  else {
    fails++; saveDiag();
    if (fails >= 3) setMsg(res === null ? "กระดาษนี้ไม่ใช่ของชุดที่เลือก" : "ยังอ่านไม่ได้ — เข้าใกล้ขึ้นอีกนิด แสงพอ ไม่มีเงาทับ (แตะจอเพื่อโฟกัส)", "warn");
  }
  loopT = setTimeout(scanLoop, res ? 0 : 80);
}
/** โชว์ผลทับภาพที่ถ่าย: วงเขียว = ถูก · แดง = ผิด · ส้ม = ไม่ได้ตอบ · ม่วง = หลายวง แล้วไปแผ่นถัดไปเอง */
function showResult(img, res) {
  const { r, rec } = res, ov = $("#ov"), g = ov.getContext("2d"), k = ov.width / img.width, key = CUR.answers, C = SheetReview.COL;
  g.drawImage(work, 0, 0, ov.width, ov.height);
  g.fillStyle = "rgba(255,255,255,.12)"; g.fillRect(0, 0, ov.width, ov.height);
  const P = (x, y) => { const [u, w] = OMRScan.map(r.H, x, y); return [u * k, w * k]; };
  const R = (x, y) => { const a = P(x, y), b = P(x + r.layout.bd / 2, y); return Math.hypot(a[0] - b[0], a[1] - b[1]) + 1.5; };
  const ring = (x, y, col, w) => { const [u, v] = P(x, y); g.strokeStyle = col; g.lineWidth = w; g.beginPath(); g.arc(u, v, R(x, y), 0, 7); g.stroke(); };
  r.layout.A.forEach((row, i) => {
    const a = rec.ans[i], kk = key[i];
    if (a > 0) ring(row.c[a - 1][0], row.y, !kk ? C.none : a === kk ? C.ok : C.bad, 2.5);
    if (a === -1) row.c.forEach(([x], c) => { if (r.fillsA[i][c] >= r.thr) ring(x, row.y, C.multi, 2.2); });
    if (kk && a !== kk) ring(row.c[kk - 1][0], row.y, a === 0 ? C.miss : C.ok, a === 0 ? 2.5 : 1.5);
  });
  const st = SheetReview.stats(rec), t = SheetReview.statText(st), box = $("#scRes");
  box.innerHTML = '<div class="big">' + fmt(rec.score) + "<small> / " + rec.max + "</small></div>" +
    '<div class="sub">ถูก ' + rec.correct + " / " + CUR.nA + (rec.sid ? " · เลข " + esc(rec.sid) : " · แผ่นที่ " + rec.n) + "</div>" + (stuOf(rec.sid) ? '<div class="sub"><b>' + esc(stuText(stuOf(rec.sid))) + "</b></div>" : "") + (t ? '<div class="wr">⚠️ ' + esc(t) + "</div>" : "");
  box.hidden = false;
  setMsg("✓ บันทึกแล้ว — เปลี่ยนเป็นแผ่นถัดไป", "good");
  holdUntil = Date.now() + (st.need ? 2600 : 1600);
}
/* เก็บภาพที่อ่านไม่ผ่าน (ล่าสุด 10 ภาพ) ไว้ส่งให้ผู้พัฒนาปรับแก้ */
function saveDiag() {
  if (Date.now() - lastDiag < 3000) return; lastDiag = Date.now();
  try {
    const c = document.createElement("canvas"), k = Math.min(1, 1600 / Math.max(work.width, work.height));
    c.width = Math.round(work.width * k); c.height = Math.round(work.height * k); c.getContext("2d").drawImage(work, 0, 0, c.width, c.height);
    const list = LS.get("exs_diag", []); const key = "d_" + Date.now(); list.push(key);
    while (list.length > 10) IMG.del(list.shift());
    LS.set("exs_diag", list); IMG.put(key, c.toDataURL("image/jpeg", 0.8));
  } catch (e) {}
}
$("#scShot").onclick = () => {
  if (stream && $("#video").videoWidth) { clearTimeout(loopT); waitClear = 0; holdUntil = 0; captureLive(); if (fails) setMsg("อ่านไม่ได้ — ให้เห็นสี่เหลี่ยมดำครบ 4 มุมในกรอบ", "warn"); }
  else $("#scFile").click();
};
$("#scFile").onchange = async ev => {
  const f = ev.target.files[0]; ev.target.value = ""; if (!f) return;
  busy = true; setMsg("กำลังอ่านรูป…");
  try {
    const url = URL.createObjectURL(f), im = await new Promise((res, rej) => { const i = new Image(); i.onload = () => res(i); i.onerror = rej; i.src = url; });
    const img = frameData(im, 2400); URL.revokeObjectURL(url);
    const res = processImage(img);
    if (res) { setMsg("✓ บันทึกแล้ว", "good"); toast("บันทึกแล้ว · " + fmt(res.rec.score) + " / " + res.rec.max); }
  } catch (e) { toast("เปิดรูปไม่ได้"); }
  finally { busy = false; }
};

/* ---------- อ่าน 1 แผ่น → บันทึกทันที ---------- */
/** อ่าน 1 แผ่น → บันทึก · คืน {r, rec} เมื่อสำเร็จ, null = กระดาษของชุดอื่น, false = อ่านไม่ได้ (quiet = กล้องสด ไม่ต้องขึ้นข้อความ) */
function processImage(img, guide, quiet) {
  let e = CUR;
  const r = OMRScan.scan(img, qi => {
    if (!qi) return specOf(e);
    if (qi.id !== e.id) {
      const o = EXAMS.find(x => x.id === qi.id);
      if (!o) return null;
      CUR = e = o; $("#scName").textContent = o.name; RESULTS = []; loadResults(); toast("สลับเป็นชุด “" + o.name + "” ตาม QR บนกระดาษ", 3500);
    }
    return qi;
  }, false, guide);
  if (!r.ok) {
    const qi = OMR.parse(r.qr);
    if (qi) { setMsg("กระดาษนี้เป็นของชุดที่ไม่อยู่ในบัญชีนี้ (รหัส " + qi.id + ") — กด ↻ ที่หน้ารายชื่อชุด", "warn"); return null; }
    if (!quiet) setMsg(r.msg, "warn");
    return false;
  }
  const seat = r.seat && !/\?/.test(r.seat) ? r.seat : "";
  const n = allResults().reduce((m, x) => Math.max(m, x.n || 0), 0) + 1;
  const rec = scoreRec(e, { id: uid("r"), sid: seat, name: "", nameImg: stuOf(seat) ? "" : cropName(img, r.H, r.layout.nameBox), ans: r.A.slice(), p2: 0, n, at: Date.now(),
    fl: SheetReview.encFills(r.fillsA), thr: Math.round(r.thr * 100) / 100, unc: SheetReview.uncertain(r.fillsA, r.thr, r.A), lay: r.qr || "", rev: +e.rev || 0 });
  PENDING.push({ examId: e.id, rec });
  LAST = { rec, examId: e.id }; renderLast(); updateCounts(); feedback();
  // ภาพกระดาษทำทีหลัง (ให้ผลขึ้นจอก่อน) แล้วจึงเข้าคิวส่ง — คิวต้องมีภาพพร้อมก่อนเสมอ
  const H = r.H, L = r.layout;
  setTimeout(() => {
    try { const sheet = SheetReview.rectify(img, H, L); SHOWN.set(rec.id, sheet); IMG.put("p_" + rec.id, sheet); } catch (err) { console.warn(err); }
    const i = PENDING.findIndex(j => j.rec.id === rec.id); if (i >= 0) PENDING.splice(i, 1);
    const q = queue(); q.push({ examId: e.id, rec }); LS.set("exs_queue", q);
    updateCounts(); renderLastState(); pump();
  }, 30);
  return { r, rec };
}
function cropName(img, H, nb) {
  const [x0, y0, bw, bh] = nb, s = Math.min(5, 460 / bw), W = Math.round(bw * s), Hh = Math.round(bh * s);
  const c = document.createElement("canvas"); c.width = W; c.height = Hh;
  const g = c.getContext("2d"), out = g.createImageData(W, Hh), d = img.data;
  for (let j = 0; j < Hh; j++) for (let i = 0; i < W; i++) {
    const [u, v] = OMRScan.map(H, x0 + (i + 0.5) / s, y0 + (j + 0.5) / s);
    const xi = Math.min(img.width - 1, Math.max(0, u | 0)), yi = Math.min(img.height - 1, Math.max(0, v | 0)), p = (yi * img.width + xi) * 4;
    const y = d[p] * 0.3 + d[p + 1] * 0.55 + d[p + 2] * 0.15, o = (j * W + i) * 4;
    out.data[o] = out.data[o + 1] = out.data[o + 2] = y; out.data[o + 3] = 255;
  }
  g.putImageData(out, 0, 0);
  return c.toDataURL("image/jpeg", 0.6);
}
let actx;
function feedback() {
  try { navigator.vibrate && navigator.vibrate(70); } catch (e) {}
  try {
    actx = actx || new (window.AudioContext || window.webkitAudioContext)();
    const o = actx.createOscillator(), g = actx.createGain(); o.frequency.value = 1320; g.gain.value = 0.08;
    o.connect(g); g.connect(actx.destination); o.start(); o.stop(actx.currentTime + 0.09);
  } catch (e) {}
}
function renderLast() {
  const box = $("#scLast"); if (!LAST) { box.hidden = true; return; }
  const r = LAST.rec, e = EXAMS.find(x => x.id === LAST.examId) || CUR;
  const st = SheetReview.stats(r), w = SheetReview.statText(st);
  box.hidden = false;
  box.innerHTML = '<div><div class="sc">' + fmt(r.score) + " <small>/ " + r.max + '</small></div><div class="hint" id="lsState"></div></div>' +
    '<div class="mid">' + (r.nameImg ? '<img src="' + r.nameImg + '" alt="">' : stuOf(r.sid) ? "<b>" + esc(stuOf(r.sid).name) + "</b>" : "") + '<div class="' + (st.need ? "w" : "okk") + '">' + (w ? "⚠️ " + esc(w) : "✓ ไม่มีข้อที่ต้องตรวจ") + (r.sid ? " · " + esc(stuOf(r.sid) ? stuText(stuOf(r.sid)) : "เลข " + r.sid) : "") + "</div></div>" +
    '<div style="display:flex;flex-direction:column;gap:4px"><button class="btn sm" id="lastView">🔍 ดู</button><button class="btn sm danger" id="lastDel">ลบ</button></div>';
  $("#lastDel").onclick = () => deleteRec(LAST.examId, r.id);
  $("#lastView").onclick = () => openReview(LAST.examId, r.id, "scan");
  renderLastState();
}
function renderLastState() {
  const el = $("#lsState"); if (!el || !LAST) return;
  const p = queue().concat(PENDING).some(j => j.rec.id === LAST.rec.id);
  el.textContent = p ? "⏳ รอส่ง" : "✓ บันทึกแล้ว"; el.style.color = p ? "#9a6700" : "#1e7a3c";
}
async function deleteRec(examId, id) {
  if (!confirm("ลบผลแผ่นนี้?")) return;
  const q = queue(), i = q.findIndex(j => j.rec.id === id);
  if (i > 0 || (i === 0 && !pumping)) { q.splice(i, 1); LS.set("exs_queue", q); IMG.del("p_" + id); }
  else {
    while (pumping && queue().some(j => j.rec.id === id)) await new Promise(r => setTimeout(r, 300));
    try { const list = await call("deleteResult", { examId, id }); if (CUR && CUR.id === examId) RESULTS = list; }
    catch (e) { return toast("⚠️ ลบไม่สำเร็จ: " + e.message, 4000); }
  }
  RESULTS = RESULTS.filter(x => x.id !== id); SHOWN.delete(id);
  if (LAST && LAST.rec.id === id) { LAST = null; renderLast(); }
  updateCounts(); if (!$("#vList").hidden) renderList(); toast("ลบแล้ว");
}
$("#scBack").onclick = () => showExams();

/* ---------- รายการผล ---------- */
$("#scList").onclick = async () => { stopCamera(); show("vList"); $("#lsName").textContent = CUR.name; renderList(); await loadResults(); renderList(); };
$("#lsBack").onclick = async () => { show("vScan"); await startCamera(); waitClear = 1; };   // แผ่นเดิมยังอยู่ใต้กล้อง → รอให้เอาออกก่อน
const recName = r => r.name || (stuOf(r.sid) ? stuText(stuOf(r.sid)) : r.sid ? "เลข " + r.sid : "แผ่นที่ " + (r.n || "?"));
const hasImg = r => !!(r.img || SHOWN.has(r.id) || pendFor(CUR.id).some(x => x.id === r.id));
function renderList() {
  renderDiag();
  const all = allResults().slice().sort((a, b) => (b.at || 0) - (a.at || 0)), pend = pendFor(CUR.id).map(r => r.id);
  const needOf = r => SheetReview.stats(r).need || (+r.rev || 0) < (+CUR.rev || 0);
  const only = $("#lsNeed").checked, rs = only ? all.filter(needOf) : all;
  const avg = all.length ? all.reduce((s, r) => s + r.score, 0) / all.length : 0, nNeed = all.filter(needOf).length;
  $("#lsInfo").textContent = all.length ? all.length + " แผ่น · เฉลี่ย " + fmt(avg) + " / " + (all[0].max || "") + (nNeed ? " · ต้องตรวจ " + nNeed + " แผ่น" : "") : "";
  const dl = SheetReview.daysLeft(all), nImg = all.filter(hasImg).length;
  $("#lsImg").hidden = !nImg;
  $("#lsImg").className = "imgbar" + (dl != null && dl <= 7 ? " warn" : "");
  $("#lsImgT").innerHTML = dl == null ? "ภาพกระดาษคำตอบ " + nImg + " แผ่น (กำลังส่งขึ้นเซิร์ฟเวอร์)" :
    (dl <= 7 ? "⚠️ " : "") + "ภาพกระดาษคำตอบ " + nImg + " แผ่น จะถูกลบใน <b>" + dl + " วัน</b> หลังสแกนครั้งล่าสุด (คะแนนไม่ลบ)";
  const nStale = all.filter(r => (+r.rev || 0) < (+CUR.rev || 0)).length;
  $("#lsStale").hidden = !nStale;
  $("#lsStale").textContent = "⚠️ " + nStale + " แผ่นตรวจก่อนชุดข้อสอบถูกแก้ไข" + (CUR.sharedFrom ? " (โดย " + CUR.sharedFrom + ")" : "") + " — ตรวจสอบหรือคำนวณคะแนนใหม่ได้ที่เว็บคลังข้อสอบ";
  const lost = all.filter(r => !pend.includes(r.id) && !r.img && !r.imgGone && SHOWN.has(r.id)).length;
  $("#lsWarn").hidden = !lost;
  $("#lsWarn").textContent = "⚠️ ส่งผลขึ้นแล้ว " + lost + " แผ่น แต่เซิร์ฟเวอร์ไม่ได้เก็บภาพไว้ (ดูภาพได้เฉพาะในเครื่องนี้) — ผู้ดูแลต้องอัปเดต Code.gs แล้ว Deploy เวอร์ชันใหม่";
  $("#lsBody").innerHTML = rs.map(r => {
    const st = SheetReview.stats(r), t = [SheetReview.statText(st), (+r.rev || 0) < (+CUR.rev || 0) ? "ตรวจก่อนแก้ชุด" : ""].filter(Boolean).join(" · ");
    return '<div class="res' + (pend.includes(r.id) ? " pend" : "") + '" data-view="' + esc(r.id) + '">' + (r.nameImg ? '<img src="' + r.nameImg + '" alt="">' : '<div style="flex:1"></div>') +
      '<div><div class="s">' + fmt(r.score) + '</div><div class="n">' + esc(recName(r)) + (pend.includes(r.id) ? " · ⏳" : "") + "</div>" +
      (t ? '<div class="bad">⚠️ ' + esc(t) + "</div>" : "") + "</div>" +
      '<div style="display:flex;flex-direction:column;gap:4px">' + (hasImg(r) ? '<button class="btn sm">🔍</button>' : r.imgGone ? '<span class="n">ภาพลบแล้ว</span>' : "") +
      '<button class="btn sm danger" data-del="' + esc(r.id) + '">ลบ</button></div></div>';
  }).join("") || '<div class="empty">' + (only && all.length ? "ไม่มีแผ่นที่ต้องตรวจ 👍" : "ยังไม่มีผล") + "</div>";
}
function renderDiag() {
  const n = LS.get("exs_diag", []).length;
  $("#lsDiagBar").hidden = !n;
  $("#lsDiagT").textContent = "ภาพจากกล้องที่อ่านไม่ผ่าน " + n + " ภาพ — ส่งให้ผู้ดูแลระบบใช้ปรับการสแกนให้แม่นขึ้น";
}
$("#lsDiag").onclick = async () => {
  const keys = LS.get("exs_diag", []), files = [];
  for (const k of keys) { const u = await IMG.get(k); if (!u) continue; const b = atob(u.split(",")[1]), a = new Uint8Array(b.length); for (let i = 0; i < b.length; i++) a[i] = b.charCodeAt(i); files.push({ name: k + ".jpg", bytes: a }); }
  if (!files.length) return toast("ไม่มีภาพ");
  const info = { ua: navigator.userAgent, screen: screen.width + "x" + screen.height, at: new Date().toISOString() };
  files.push({ name: "device.txt", bytes: new TextEncoder().encode(JSON.stringify(info, null, 1)) });
  const a = document.createElement("a"); a.href = URL.createObjectURL(SheetReview.zip(files)); a.download = "scan-debug.zip"; document.body.append(a); a.click();
  setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 4000);
};
$("#lsDiagClr").onclick = () => { LS.get("exs_diag", []).forEach(k => IMG.del(k)); LS.set("exs_diag", []); renderDiag(); };
$("#lsNeed").onchange = renderList;
$("#lsBody").onclick = ev => {
  const b = ev.target.closest("[data-del]"); if (b) return deleteRec(CUR.id, b.dataset.del);
  const v = ev.target.closest("[data-view]"); if (v) openReview(CUR.id, v.dataset.view, "list");
};
$("#lsZip").onclick = async () => {
  const btn = $("#lsZip"); btn.disabled = true;
  try {
    const e = CUR, recs = await Promise.all(allResults().map(async r => Object.assign({}, r, { localImg: SHOWN.get(r.id) || (pendFor(e.id).some(x => x.id === r.id) ? await IMG.get("p_" + r.id) : null) })));
    const n = await SheetReview.downloadZip({
      recs, key: e.answers, layoutOf: r => layoutOf(e, r), label: recName, fileName: "กระดาษคำตอบ-" + e.name,
      fetch: ids => call("sheetImages", { examId: e.id, ids }), progress: t => toast(t, 60000)
    });
    toast("ดาวน์โหลด " + n + " ภาพแล้ว (ไฟล์ ZIP ในโฟลเดอร์ดาวน์โหลด)", 5000);
  } catch (err) { toast("⚠️ " + err.message, 5000); }
  finally { btn.disabled = false; }
};

/* ---------- ดูกระดาษคำตอบที่สแกน + แตะแก้คำตอบ ---------- */
const layoutOf = (e, r) => { const qi = r.lay && OMR.parse(r.lay); return OMR.layout(qi || specOf(e)); };
let RV = null;
async function openReview(examId, id, from) {
  const e = EXAMS.find(x => x.id === examId) || CUR, src = allResults().concat(LAST ? [LAST.rec] : []).find(r => r.id === id);
  if (!src) return;
  if (from === "scan") stopCamera();
  RV = { e, rec: JSON.parse(JSON.stringify(src)), from, dirty: false, im: null, geo: null, L: layoutOf(e, src) };
  show("vReview"); $("#rvName").textContent = recName(src); $("#rvSave").hidden = true;
  $("#rvMsg").textContent = "กำลังโหลดภาพ…"; $("#rvCv").hidden = true; rvHead();
  let url = SHOWN.get(id) || await IMG.get("p_" + id);
  if (!url && src.img) { try { url = (await call("sheetImages", { examId, ids: [id] }))[id]; if (url) SHOWN.set(id, url); } catch (err) { $("#rvMsg").textContent = "⚠️ " + err.message; return; } }
  if (!RV || RV.rec.id !== id) return;
  if (!url) { $("#rvMsg").textContent = src.imgGone ? "ภาพกระดาษแผ่นนี้ถูกลบแล้ว (เก็บไว้ " + SheetReview.DAYS + " วัน) — คะแนนและคำตอบยังอยู่ครบ" : "ไม่มีภาพของแผ่นนี้"; return; }
  RV.im = await SheetReview.loadImg(url); $("#rvMsg").textContent = ""; $("#rvCv").hidden = false; rvDraw();
}
function rvHead() {
  const r = RV.rec, st = SheetReview.stats(r), t = SheetReview.statText(st);
  $("#rvHead").innerHTML = '<span class="sc">' + fmt(r.score) + " <small>/ " + r.max + "</small></span> <span>ถูก " + r.correct + " / " + RV.e.nA + "</span>" +
    '<div class="' + (st.need ? "bad" : "okk") + '">' + (t ? "⚠️ " + esc(t) : "✓ ไม่มีข้อที่ต้องตรวจ") + "</div>";
}
function rvDraw() { if (RV && RV.im) RV.geo = SheetReview.draw($("#rvCv"), RV.im, RV.L, RV.e.answers, RV.rec); }
$("#rvCv").onclick = ev => {
  if (!RV || !RV.geo) return;
  const cv = $("#rvCv"), b = cv.getBoundingClientRect(), k = cv.width / b.width;
  const h = SheetReview.hit(RV.L, RV.geo, (ev.clientX - b.left) * k, (ev.clientY - b.top) * k);
  if (!h) return;
  const r = RV.rec; r.ans[h.q] = r.ans[h.q] === h.c ? 0 : h.c;
  r.ed = [...new Set([...(r.ed || []), h.q])];
  scoreRec(RV.e, r); RV.dirty = true; $("#rvSave").hidden = false; rvHead(); rvDraw();
  toast("ข้อ " + (h.q + 1) + " → " + (r.ans[h.q] ? "ตอบ " + r.ans[h.q] : "ไม่ตอบ"), 1500);
};
$("#rvSave").onclick = () => {
  const r = RV.rec, q = queue(); q.push({ examId: RV.e.id, rec: r }); LS.set("exs_queue", q);
  RESULTS = RESULTS.map(x => x.id === r.id ? r : x);
  if (LAST && LAST.rec.id === r.id) LAST.rec = r;
  RV.dirty = false; $("#rvSave").hidden = true; toast("บันทึกแล้ว · " + fmt(r.score) + " คะแนน"); pump(); updateCounts();
};
$("#rvBack").onclick = async () => {
  if (RV && RV.dirty && !confirm("ยังไม่ได้บันทึกการแก้ไข ออกเลยไหม?")) return;
  const from = RV ? RV.from : "list"; RV = null;
  if (from === "scan") { show("vScan"); renderLast(); await startCamera(); waitClear = 1; }
  else { show("vList"); renderList(); }
};

start();
