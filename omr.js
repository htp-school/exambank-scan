/* สร้างอัตโนมัติจาก gas/Js_Omr.html — อย่าแก้ไฟล์นี้โดยตรง */
/* =====================================================================
   OMR: ตำแหน่งทุกอย่างบนกระดาษคำตอบ (หน่วย มม.)
   ใช้ร่วมกันทั้งตอน "พิมพ์" และตอน "สแกน" (รวมถึงแอปสแกนแยก) → ห้ามแก้ตำแหน่งข้างเดียว
   แบบ v2: 1 / 2 / 4 แผ่นต่อหน้า A4 · เปิด-ปิด หัวกระดาษ คำชี้แจง ช่องเลขประจำตัวได้
   แบบ v1: กระดาษรุ่นแรก (ยังสแกนได้)
   ===================================================================== */
const OMR = (() => {
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v | 0));
  /* ---------- v1 (รุ่นแรก) ---------- */
  function layoutV1(nA, nB, D) {
    const X0 = 18, X1 = 192, YT = 112, YR = 125, YB = 264;
    nA = clamp(nA, 0, 90); nB = clamp(nB, 0, 30); D = clamp(D || 5, 3, 8);
    const L = { v: 1, spec: { v: 1, nA, nB, D, per: 1, head: 2, inst: true, seat: true }, cell: { w: 210, h: 297 }, nA, nB, D,
      fid: [[10, 10], [200, 10], [200, 287], [10, 287]], fs: 7, qr: { x: 168, y: 14, s: 24 }, bd: 4.2, sd: 3.8, A: [], B: [], seat: [], blocks: [], ok: true, nameBox: [17, 41, 114, 18] };
    const sp = Math.min(6.4, 38 / Math.max(1, D - 1)), sx = 150 + (6.4 * 4 - sp * (D - 1)) / 2, sy = 60, sr = 4.7;
    for (let c = 0; c < D; c++) { const x = sx + c * sp, col = []; for (let d = 0; d < 10; d++) col.push([x, sy + d * sr]); L.seat.push(col); }
    let b = nA ? Math.ceil(nA / 25) : 0;
    if (nB && b > 3) b = 3;
    const rows = b ? Math.ceil(nA / b) : 0, BW = 40;
    let g = 3, start = X0;
    if (!nB && b > 1) { g = Math.min(14, (X1 - X0 - b * BW) / (b - 1)); start = X0 + (X1 - X0 - b * BW - (b - 1) * g) / 2; }
    if (!nB && b === 1) start = X0 + (X1 - X0 - BW) / 2;
    const pA = rows ? Math.min(7, (YB - YR) / rows) : 0;
    for (let k = 0; k < b; k++) {
      const x0 = start + k * (BW + g), q0 = k * rows, q1 = Math.min(nA, q0 + rows);
      for (let q = q0; q < q1; q++) { const y = YR + (q - q0 + 0.5) * pA; L.A.push({ n: q + 1, y, c: [0, 1, 2, 3].map(c => [x0 + 14 + c * 7, y]) }); }
    }
    if (nB) { const x0 = b ? start + b * (BW + g) : X0, pB = Math.min(10, (YB - YR) / nB); for (let q = 0; q < nB; q++) L.B.push({ n: q + 1, y: YR + (q + 0.5) * pB }); }
    return L;
  }

  /* ---------- v2 ---------- */
  // W×H = ขนาดแผ่น (มม.), ix/iy = ระยะจุดกึ่งกลางสี่เหลี่ยมดำจากขอบแผ่น, fs = ขนาดสี่เหลี่ยมดำ, qs = ขนาด QR
  const FMT = {
    1: { W: 210, H: 297, ix: 15, iy: 15, fs: 7, qs: 26, bd: 4.2, sd: 3.7, cp: 6.6, pmin: 5.6, pmax: 7.2, fz: 1 },
    2: { W: 210, H: 148.5, ix: 9.5, iy: 9.5, fs: 6, qs: 21, bd: 3.9, sd: 3.5, cp: 6.1, pmin: 5.1, pmax: 6.6, fz: 0.88 },
    4: { W: 105, H: 148.5, ix: 7.5, iy: 7.5, fs: 5, qs: 17, bd: 3.8, sd: 3.4, cp: 5.9, pmin: 5.0, pmax: 6.2, fz: 0.8 }
  };
  function layout2(s) {
    const F = FMT[s.per] || FMT[1], per = FMT[s.per] ? +s.per : 1;
    const nA = clamp(s.nA, 0, 90), nB = clamp(s.nB, 0, 30), D = clamp(s.D || 5, 3, 8);
    const head = clamp(s.head, 0, 2), inst = !!s.inst, seat = !!s.seat, fz = F.fz, foot0 = s.foot !== false;
    const { W, H, ix, iy, fs } = F;
    // v3 = หัวกระดาษสูงขึ้น ช่องชื่อ–ชั้น–เลขที่ใหญ่และห่างขึ้น (แผ่นที่พิมพ์แบบ v2 ไปแล้วยังอ่านด้วยตำแหน่งเดิม)
    const v3 = +s.v >= 3, V = v3 ? 3 : 2;
    const L = { v: V, spec: { v: V, nA, nB, D, per, head, inst, seat, foot: foot0 }, F, cell: { w: W, h: H }, nA, nB, D, fz,
      fid: [[ix, iy], [W - ix, iy], [W - ix, H - iy], [ix, H - iy]], fs, bd: F.bd, sd: F.sd, A: [], B: [], seat: [], seatCols: [], blocks: [], ok: true, why: "" };
    const cx0 = ix + fs / 2 + 1.8, cx1 = W - ix - fs / 2 - 1.8, cy0 = iy - fs / 2, cy1 = H - iy + fs / 2;
    L.box = { cx0, cx1, cy0, cy1 };
    L.qr = { x: cx1 - F.qs, y: cy0, s: F.qs };
    // ---- แถบบน: หัวกระดาษ + ช่องชื่อ (ซ้ายของ QR)
    const lw = L.qr.x - 3 - cx0;
    const headH = head === 2 ? (per === 4 ? (v3 ? 12 : 10.5) : per === 2 ? (v3 ? 14 : 12) : (v3 ? 17 : 15)) : head === 1 ? (per === 4 ? (v3 ? 7.5 : 6.5) : 7.5 * fz + (v3 ? 1.5 : 0.5)) : 0;
    const lh = (v3 ? 8.6 : 6.4) * fz, fgap = head && v3 ? 2.5 * fz : 0;
    L.head = head ? { x: cx0, y: cy0 - 0.5, w: lw, h: headH } : null;
    L.fields = { x: cx0, y: cy0 + headH + fgap, w: lw, h: 2 * lh, lh };
    L.nameBox = [cx0 - 1, cy0 + headH + fgap - 1, lw + 2, 2 * lh + 2];
    let y = cy0 + Math.max(F.qs, headH + fgap + 2 * lh) + 2;
    if (inst) { const ih = per === 4 ? 9.5 : 8.5 * fz + 1; L.inst = { x: cx0, y, w: cx1 - cx0, h: ih }; y += ih + 2; }
    const foot = foot0 && head && per !== 4;   // ช่องคะแนน/ผู้ตรวจ (ปิดได้: QR มีธง n)
    const yId = cy1 - 3.4;
    L.idLine = { x: cx0, y: yId, w: cx1 - cx0, h: 3.4 };
    const yB = yId - 0.8 - (foot ? 10.5 * fz : 0);
    if (foot) L.foot = { x: cx0, y: yB + 1.2, w: cx1 - cx0, h: 10.5 * fz - 1.6 };
    // ---- พื้นที่คำตอบ
    const ay0 = y, AH = yB - ay0;
    let mx0 = cx0;
    if (seat) {
      const sp = F.sd + 1.05, sv = F.sd + 0.95, tH = 5 * fz + 0.6, bH = 5.6 * fz, sw = D * sp + 4;
      const sH = tH + bH + 1 + 10 * sv + 1;
      L.seatBox = { x: cx0, y: ay0, w: sw, h: sH, tH, bH };
      for (let c = 0; c < D; c++) {
        const x = cx0 + 2 + sp * (c + 0.5), col = [];
        for (let d = 0; d < 10; d++) col.push([x, ay0 + tH + bH + 1 + sv * (d + 0.5)]);
        L.seat.push(col); L.seatCols.push(x);
      }
      L.seatPitch = sp; L.seatBoxY = ay0 + tH + 0.5;
      if (sH > AH) { L.ok = false; L.why = "ช่องเลขประจำตัวสูงเกินพื้นที่"; }
      mx0 = cx0 + sw + 3;
    }
    const aw = cx1 - mx0, ttl = nB ? 4.6 * fz + 0.4 : 0, lab = 4.6 * fz + 0.4, hdr = ttl + lab;
    const BW = 7.5 + 4 * F.cp + 1, BWb = per === 4 ? 38 : 46, pBmin = per === 4 ? 6.5 : 7.5;
    const Rmax = Math.max(1, Math.floor((AH - hdr - 1) / F.pmin));
    const RmaxB = Math.max(1, Math.floor((AH - hdr - 1) / pBmin));
    const cB = nB ? Math.ceil(nB / RmaxB) : 0;
    // จำนวนคอลัมน์: อย่างน้อยเท่าที่ต้องใช้ และพยายามให้คอลัมน์ละไม่เกิน 25 ข้อ ถ้าความกว้างพอ
    const cMin = nA ? Math.ceil(nA / Rmax) : 0, roomA = Math.floor((aw - cB * (BWb + 3) + 3) / (BW + 3));
    const cA = nA ? Math.max(cMin, Math.min(Math.ceil(nA / 25), roomA)) : 0;
    const need = cA * BW + cB * BWb + Math.max(0, cA + cB - 1) * 3;
    if (need > aw + 0.01) { L.ok = false; L.why = L.why || "จำนวนข้อมากเกินกว่าจะใส่ได้"; }
    let x = mx0, g = 3;
    if (!nB && cA) {
      g = cA > 1 ? Math.min(12, (aw - cA * BW) / (cA - 1)) : 0;
      x = mx0 + Math.max(0, (aw - cA * BW - (cA - 1) * g) / 2);
      if (seat) x = Math.min(x, mx0 + Math.max(0, Math.min(10, (aw - cA * BW - (cA - 1) * g)) / 2));
    }
    const rowsA = cA ? Math.ceil(nA / cA) : 0, pA = rowsA ? Math.max(0.1, Math.min(F.pmax, (AH - hdr - 1) / rowsA)) : 0;
    for (let k = 0; k < cA; k++) {
      const q0 = k * rowsA, q1 = Math.min(nA, q0 + rowsA), bx = x + k * (BW + g);
      L.blocks.push({ part: 1, x: bx, y: ay0, w: BW, h: hdr + (q1 - q0) * pA + 1, ttl, lab, q0, q1, pitch: pA });
      for (let q = q0; q < q1; q++) {
        const yy = ay0 + hdr + (q - q0 + 0.5) * pA;
        L.A.push({ n: q + 1, y: yy, nx: bx + 6.5, c: [0, 1, 2, 3].map(c => [bx + 7.5 + F.cp * (c + 0.5), yy]) });
      }
    }
    if (cB) {
      const bx0 = cA ? x + cA * (BW + g) : mx0, wB = (cx1 - bx0 - (cB - 1) * 3) / cB, rowsB = Math.ceil(nB / cB);
      const pB = Math.min(10, (AH - hdr - 1) / rowsB);
      for (let k = 0; k < cB; k++) {
        const q0 = k * rowsB, q1 = Math.min(nB, q0 + rowsB), bx = bx0 + k * (wB + 3);
        L.blocks.push({ part: 2, x: bx, y: ay0, w: wB, h: hdr + (q1 - q0) * pB + 1, ttl, lab, q0, q1, pitch: pB });
        for (let q = q0; q < q1; q++) {
          const yy = ay0 + hdr + (q - q0 + 0.5) * pB;
          L.B.push({ n: q + 1, y: yy, nx: bx + 5.5, box: [bx + 7, yy - pB / 2 + 0.6, wB - 8.5, pB - 1.2] });
        }
      }
    }
    return L;
  }
  /** layout(spec) หรือ layout(nA, nB, D) = แบบ v1 เดิม */
  function layout(s, nB, D) {
    if (typeof s !== "object") return layoutV1(s, nB, D);
    return s.v === 1 ? layoutV1(s.nA, s.nB, s.D) : layout2(s);
  }
  /* QR v2: EXB|2|examId|nA|nB|D|per|h{0-2}[i][s][n]   (n = ไม่มีช่องคะแนน/ผู้ตรวจท้ายแผ่น · v1: EXB|1|examId|nA|nB|D) */
  const payload = o => ["EXB", +o.v >= 3 ? 3 : 2, o.id, o.nA, o.nB, o.D, o.per || 1, "h" + (o.head | 0) + (o.inst ? "i" : "") + (o.seat ? "s" : "") + (o.foot === false ? "n" : "")].join("|");
  function parse(s) {
    const p = String(s || "").split("|");
    if (p[0] !== "EXB" || p.length < 6) return null;
    const r = { v: +p[1], id: p[2], nA: +p[3], nB: +p[4], D: +p[5] };
    if (r.v >= 2) { const f = p[7] || ""; r.per = +p[6] || 1; r.head = +((/h(\d)/.exec(f) || [])[1] || 0); r.inst = f.includes("i"); r.seat = f.includes("s"); r.foot = !f.includes("n"); }
    return r;
  }
  return { layout, payload, parse, FMT };
})();

/* ====================== วาดกระดาษคำตอบ ====================== */
function omrQR(text) {
  if (!window.qrcode) return "";
  qrcode.stringToBytes = qrcode.stringToBytesFuncs["UTF-8"];
  const q = qrcode(0, "M"); q.addData(text, "Byte"); q.make();
  const n = q.getModuleCount(); let d = "";
  for (let r = 0; r < n; r++) for (let c = 0; c < n; c++) if (q.isDark(r, c)) d += "M" + c + " " + r + "h1v1h-1z";
  return '<svg viewBox="-2 -2 ' + (n + 4) + " " + (n + 4) + '" width="100%" height="100%" shape-rendering="crispEdges"><rect x="-2" y="-2" width="' + (n + 4) + '" height="' + (n + 4) + '" fill="#fff"/><path d="' + d + '" fill="#000"/></svg>';
}
/** ข้อมูลรูปแบบกระดาษจากชุดข้อสอบ (ค่าเริ่มต้นสำหรับชุดเดิม) */
function sheetSpec(e) {
  const s = e.sheet || {};
  return { per: [1, 2, 4].includes(+s.per) ? +s.per : 1, head: s.head != null ? +s.head : (+e.sheetHeader === 3 ? 1 : 2), inst: s.inst !== false, seat: s.seat !== false, foot: s.foot !== false };
}
/**
 * o = { id, nA, nB, D, per, head, inst, seat, ptA, ptB, answers:[1-4|0], openAns:[text], title, sub, school, logo, fill?, fillSeat? }
 * key = true → พิมพ์เป็นกระดาษเฉลย (แผ่นเดียว)
 */
function omrSheetHTML(o, key) {
  const L = OMR.layout({ v: o.v || 2, nA: o.nA, nB: o.nB, D: o.D, per: o.per, head: o.head, inst: o.inst, seat: o.seat, foot: o.foot });
  const per = L.spec.per, cells = o.half ? [[0, 0]] : per === 4 ? [[0, 0], [105, 0], [0, 148.5], [105, 148.5]] : per === 2 ? [[0, 0], [0, 148.5]] : [[0, 0]];
  const cell = omrCellHTML(o, L, key);
  const mm = v => (+v).toFixed(2) + "mm";
  let h = '<section class="page sheet omr">';
  (key ? cells.slice(0, 1) : cells).forEach(([x, y]) => { h += '<div class="ocell" style="left:' + mm(x) + ";top:" + mm(y) + ";width:" + mm(L.cell.w) + ";height:" + mm(L.cell.h) + ";font-size:" + (14 * L.fz).toFixed(2) + 'pt">' + cell + "</div>"; });
  if (!key && !o.half && per >= 2) h += '<div class="ocut h" style="top:148.5mm"><span>✂</span></div>';
  if (!key && !o.half && per === 4) h += '<div class="ocut v" style="left:105mm"><span>✂</span></div>';
  h += "</section>";
  const tmp = document.createElement("div"); tmp.innerHTML = h; return tmp.firstElementChild;
}
function omrCellHTML(o, L, key) {
  const mm = v => (+v).toFixed(2) + "mm";
  const at = (x, y, w, h, cls, inner, st) => '<div class="' + cls + '" style="left:' + mm(x) + ";top:" + mm(y) + (w != null ? ";width:" + mm(w) : "") + (h != null ? ";height:" + mm(h) : "") + (st || "") + '">' + (inner || "") + "</div>";
  const bub = (x, y, d, t, fill) => at(x - d / 2, y - d / 2, d, d, "ob" + (fill ? " on" : ""), t);
  const s = L.spec, per = s.per, badge = key ? ' <span class="badge">เฉลย</span>' : "";
  let h = "";
  // สี่เหลี่ยมดำวาดเป็น SVG (สีพื้นหลังจะไม่ถูกพิมพ์ถ้าผู้ใช้ไม่ได้เปิด "กราฟิกพื้นหลัง")
  const FSVG = '<svg viewBox="0 0 10 10" width="100%" height="100%" preserveAspectRatio="none"><rect width="10" height="10" fill="#000"/></svg>';
  L.fid.forEach(([x, y]) => { h += at(x - L.fs / 2, y - L.fs / 2, L.fs, L.fs, "of", FSVG); });
  h += at(L.qr.x, L.qr.y, L.qr.s, L.qr.s, "oq", omrQR(OMR.payload(Object.assign({}, o, s))));
  // ---- หัวกระดาษ
  if (L.head) {
    const hd = L.head;
    if (s.head === 2) {
      const logo = o.logo && per !== 4 ? imgTag(o.logo) : "";
      h += at(hd.x, hd.y, hd.w, hd.h, "oh h2" + (L.v >= 3 ? " v3" : ""), logo + '<div class="tx"><div class="t1">กระดาษคำตอบ' + badge + '</div><div class="t2">' + esc(o.title) + '</div><div class="t3">' + esc([o.sub, per === 1 ? o.school : ""].filter(Boolean).join(" · ")) + "</div></div>");
    } else h += at(hd.x, hd.y, hd.w, hd.h, "oh h1" + (L.v >= 3 ? " v3" : ""), '<div class="tx"><div class="t2">' + esc(o.title) + badge + '</div><div class="t3">' + esc(o.sub) + "</div></div>");
  }
  const f = L.fields;
  h += at(f.x, f.y, f.w, f.h, "ofld" + (L.v >= 3 ? " v3" : ""), '<div class="fl" style="height:' + mm(f.lh) + '"><span>ชื่อ – สกุล</span><span class="dl"></span></div>' +
    '<div class="fl" style="height:' + mm(f.lh) + '">' + (per === 4 ? "<span>ชั้น/ห้อง</span><span class=\"dl\"></span><span>เลขที่</span><span class=\"dl\" style=\"flex:.6\"></span>" : "<span>ชั้น</span><span class=\"dl\"></span><span>ห้อง</span><span class=\"dl\"></span><span>เลขที่</span><span class=\"dl\"></span>") + "</div>");
  if (L.inst) {
    const t = per === 4 ? "ระบายให้เต็มวง ข้อละ 1 วง" : "ระบายวงกลมให้เต็มวงด้วยดินสอ 2B หรือปากกาสีเข้ม ข้อละ 1 วง ห้ามขีดเขียนบนสี่เหลี่ยมดำและ QR code" + (o.nB ? " · ตอนที่ 2 เขียนคำตอบในกรอบ" : "");
    h += at(L.inst.x, L.inst.y, L.inst.w, L.inst.h, "oinst", '<div><b>วิธีตอบ</b> ' + t + '</div><div class="oex"><span class="ob on"></span><span>ถูก</span><span class="ob">✕</span><span class="ob">✓</span><span class="ob half"></span><span>ตรวจไม่ได้</span></div>');
  }
  // ---- เลขประจำตัว
  if (L.seatBox) {
    const sb = L.seatBox, fs = String(o.fillSeat || "");
    h += at(sb.x, sb.y, sb.w, sb.h, "oseat", '<div class="stt" style="height:' + mm(sb.tH) + ";line-height:" + mm(sb.tH) + '">เลขประจำตัว</div>');
    L.seatCols.forEach((x, c) => { h += at(x - L.seatPitch / 2 + 0.35, L.seatBoxY, L.seatPitch - 0.7, sb.bH, "obx", fs[c] || ""); });
    L.seat.forEach((col, c) => col.forEach(([x, y], d) => { h += bub(x, y, L.sd, String(d), fs[c] === String(d)); }));
  }
  // ---- ช่องคำตอบ
  L.blocks.forEach(b => {
    const p1 = b.part === 1;
    h += at(b.x, b.y, b.w, b.h, "oblk", b.ttl ? '<div class="obt" style="height:' + mm(b.ttl) + ";line-height:" + mm(b.ttl) + '">' + (p1 ? "ตอนที่ 1" : "ตอนที่ 2 คำตอบสั้น") + "</div>" : "");
    const ly = b.y + b.ttl;
    if (p1) { h += at(b.x, ly, 7, b.lab, "och", "ข้อ"); [1, 2, 3, 4].forEach((c, k) => { h += at(b.x + 7.5 + L.F.cp * k, ly, L.F.cp, b.lab, "och", String(c)); }); }
    else h += at(b.x + 7, ly, b.w - 8.5, b.lab, "och", "คำตอบ");
    h += at(b.x, ly + b.lab, b.w, 0, "ohl");
    if (p1) for (let r = 5; r < b.q1 - b.q0; r += 5) h += at(b.x + 1, b.y + b.ttl + b.lab + r * b.pitch, b.w - 2, 0, "ogl");
  });
  L.A.forEach((r, k) => {
    h += at(r.nx - 6, r.y - 2.2, 6, 4.4, "onum", String(r.n));
    const fl = o.fill ? o.fill[k] : (key ? o.answers[k] : 0);
    r.c.forEach(([x, y], c) => { h += bub(x, y, L.bd, String(c + 1), fl === c + 1); });
  });
  L.B.forEach((r, k) => {
    h += at(r.nx - 5, r.y - 2.2, 5.5, 4.4, "onum", String(r.n));
    const [bx, by, bw, bh] = r.box, a = key && o.openAns ? o.openAns[k] : "";
    h += at(bx, by, bw, bh, "oans", a ? rich(String(a).replace(/\n/g, " ").replace(/\\dfrac/g, "\\tfrac")) : "");
  });
  if (L.foot) h += at(L.foot.x, L.foot.y, L.foot.w, L.foot.h, "ofoot", '<b>คะแนน</b><span class="bx"></span><span class="mx">เต็ม ' + (o.nA * o.ptA + o.nB * o.ptB) + "</span>" + (per === 1 ? '<span class="sg">ผู้ตรวจ<span class="d2"></span></span>' : ""));
  h += at(L.idLine.x, L.idLine.y, L.idLine.w, L.idLine.h, "oid", "รหัสชุด " + esc(o.id));
  return h;
}

/* =====================================================================
   OMRScan: อ่านกระดาษคำตอบจากรูปถ่าย (JavaScript ล้วน ไม่ต้องใช้ OpenCV)
   1) หาสี่เหลี่ยมดำ 4 มุม  2) คำนวณ homography มม.→พิกเซล
   3) อ่าน QR  4) วัดความเข้มของแต่ละวงกลม
   ใช้ช่องสีแดงของภาพ: เส้นวงกลม/ตัวเลขที่พิมพ์สีส้มจะจางหาย เหลือรอยดินสอ/ปากกา
   ===================================================================== */
const OMRScan = (() => {
  function redChannel(img) {
    const n = img.width * img.height, R = new Uint8Array(n), d = img.data;
    for (let i = 0, j = 0; i < n; i++, j += 4) R[i] = d[j];
    return R;
  }
  /* ---------- 1) หาสี่เหลี่ยมดำ ---------- */
  function findMarks(R, w, h) {
    const n = w * h, M = Math.max(w, h);
    const W1 = w + 1, ii = new Uint32Array(W1 * (h + 1));
    for (let y = 0; y < h; y++) {
      let row = 0;
      for (let x = 0; x < w; x++) { row += R[y * w + x]; ii[(y + 1) * W1 + x + 1] = ii[y * W1 + x + 1] + row; }
    }
    const r = Math.max(8, Math.round(M / 14)), bin = new Uint8Array(n);
    for (let y = 0; y < h; y++) {
      const y0 = Math.max(0, y - r), y1 = Math.min(h, y + r + 1);
      for (let x = 0; x < w; x++) {
        const x0 = Math.max(0, x - r), x1 = Math.min(w, x + r + 1);
        const s = ii[y1 * W1 + x1] - ii[y0 * W1 + x1] - ii[y1 * W1 + x0] + ii[y0 * W1 + x0];
        const mean = s / ((x1 - x0) * (y1 - y0)), v = R[y * w + x];
        if (v < mean * 0.7 && v < 160) bin[y * w + x] = 1;
      }
    }
    const lab = new Int32Array(n), stack = new Int32Array(n), pix = new Int32Array(n), cands = [];
    const minS = Math.max(4, M * 0.006), maxS = M * 0.09;
    let id = 0;
    for (let p = 0; p < n; p++) {
      if (!bin[p] || lab[p]) continue;
      id++; let sp = 0; stack[sp++] = p; lab[p] = id;
      let area = 0, sx = 0, sy = 0, x0 = w, x1 = 0, y0 = h, y1 = 0;
      while (sp) {
        const q = stack[--sp], x = q % w, y = (q / w) | 0;
        pix[area] = q; area++; sx += x; sy += y;
        if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y;
        if (x > 0 && bin[q - 1] && !lab[q - 1]) { lab[q - 1] = id; stack[sp++] = q - 1; }
        if (x < w - 1 && bin[q + 1] && !lab[q + 1]) { lab[q + 1] = id; stack[sp++] = q + 1; }
        if (y > 0 && bin[q - w] && !lab[q - w]) { lab[q - w] = id; stack[sp++] = q - w; }
        if (y < h - 1 && bin[q + w] && !lab[q + w]) { lab[q + w] = id; stack[sp++] = q + w; }
      }
      const bw = x1 - x0 + 1, bh = y1 - y0 + 1;
      if (bw < minS || bh < minS || bw > maxS * 1.42 || bh > maxS * 1.42) continue;
      // กรอบสี่เหลี่ยมที่เล็กที่สุดเมื่อหมุนได้ทุกมุม (ลอง 16 มุม 0–84°) → สี่เหลี่ยมดำที่วางเอียงยังเต็มกรอบ ~100%
      // วงกลมที่ฝน/รอยดินสอเต็มกรอบได้ไม่เกิน ~80% จึงไม่ถูกนับเป็นมุมกระดาษ
      let best = Infinity, bA = 1;
      for (let k = 0; k < 16; k++) {
        const a = k * Math.PI / 32, c = Math.cos(a), sn = Math.sin(a);
        let p0 = Infinity, p1 = -Infinity, q0 = Infinity, q1 = -Infinity;
        for (let t = 0; t < area; t++) {
          const qq = pix[t], x = qq % w, y = (qq / w) | 0, u = x * c + y * sn, v = y * c - x * sn;
          if (u < p0) p0 = u; if (u > p1) p1 = u; if (v < q0) q0 = v; if (v > q1) q1 = v;
        }
        const A = (p1 - p0 + 1) * (q1 - q0 + 1);
        if (A < best) { best = A; bA = (p1 - p0 + 1) / (q1 - q0 + 1); }
      }
      const side = Math.sqrt(best), fill = area / best;
      if (side < minS || side > maxS || bA < 0.6 || bA > 1.67 || fill < (side < 14 ? 0.8 : 0.86)) continue;   // สี่เหลี่ยมเล็กในภาพ ขอบหยักมาก ใช้เกณฑ์เดิม
      cands.push({ x: sx / area, y: sy / area, area, s: Math.sqrt(area), fill });
    }
    return cands;
  }
  /* ตรวจว่า 4 จุดเป็นมุมกระดาษจริงไหม คืนคะแนน (มาก = ดี) หรือ -1 */
  function quadScore(q, w, h) {
    const ar = q.map(c => c.area), mx = Math.max(...ar), mn = Math.min(...ar);
    if (mx / mn > 3.5) return -1;                                  // สี่เหลี่ยมทั้ง 4 ต้องขนาดใกล้กัน
    let A = 0;
    for (let i = 0; i < 4; i++) { const a = q[i], b = q[(i + 1) % 4]; A += a.x * b.y - b.x * a.y; }
    A /= 2;
    if (A < 0.025 * w * h) return -1;                               // กระดาษต้องไม่เล็กเกินไปในภาพ
    for (let i = 0; i < 4; i++) {                                   // ต้องเป็นรูปนูน
      const a = q[i], b = q[(i + 1) % 4], c = q[(i + 2) % 4];
      if ((b.x - a.x) * (c.y - b.y) - (b.y - a.y) * (c.x - b.x) <= 0) return -1;
    }
    const D = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
    const top = D(q[0], q[1]), right = D(q[1], q[2]), bot = D(q[2], q[3]), left = D(q[3], q[0]);
    if (Math.max(top, bot) / Math.min(top, bot) > 1.8 || Math.max(left, right) / Math.min(left, right) > 1.8) return -1;
    const s1 = (top + bot) / 2, s2 = (left + right) / 2, asp = Math.min(s1, s2) / Math.max(s1, s2);
    if (asp < 0.45 || asp > 0.95) return -1;                        // A4: 190/277 ≈ 0.69
    const size = q.reduce((s, c) => s + c.s, 0) / 4 / Math.max(s1, s2);   // 7 มม. / 277 มม. ≈ 0.025
    if (size < 0.01 || size > 0.05) return -1;
    return A * (1 - Math.abs(asp - 0.686)) * (mn / mx);
  }
  /** กรอบนำสายตาบนจอ (แบบ ZipGrade): จุดกึ่งกลางสี่เหลี่ยมดำทั้ง 4 ควรอยู่ใกล้มุมกรอบนี้
      กรอบแนวตั้งสัดส่วน 1.48 (ทุกขนาดกระดาษ — แบบ 2 แผ่น/หน้าให้วางกระดาษตามแนวตั้ง) */
  function guideFor(w, h) {
    const port = h >= w, A = 1.48;
    let gw = port ? Math.min(w * 0.8, h * 0.84 / A) : Math.min(w * 0.84, h * 0.8 * A), gh = port ? gw * A : gw / A;
    const cx = w / 2, cy = h / 2;
    const g = { pts: [[cx - gw / 2, cy - gh / 2], [cx + gw / 2, cy - gh / 2], [cx + gw / 2, cy + gh / 2], [cx - gw / 2, cy + gh / 2]], r: Math.min(gw, gh) * 0.3 };
    // กระดาษครึ่งหน้า (ข้อฝนครึ่งบน + ข้อเขียนครึ่งล่าง) ถ่ายทั้งแผ่นแนวตั้ง: มุมของส่วนข้อฝนอยู่ครึ่งบนของกรอบ
    if (port) {
      const X = u => cx - gw / 2 + u * gw, Y = v => cy - gh / 2 + v * gh;
      g.alt = { pts: [[X(-0.03), Y(-0.02)], [X(1.03), Y(-0.02)], [X(1.03), Y(0.464)], [X(-0.03), Y(0.464)]], r: Math.min(gw, gh * 0.48) * 0.3 };
    }
    return g;
  }
  /* แบบมีกรอบนำ: หาแต่ละมุมเฉพาะในวงรอบมุมกรอบนั้น เลือกจุดที่อยู่ "นอกสุด" ของแต่ละมุม */
  function pickGuided(cands, w, h, guide) {
    const cx = guide.pts.reduce((s, p) => s + p[0], 0) / 4, cy = guide.pts.reduce((s, p) => s + p[1], 0) / 4;
    const per = guide.pts.map(([gx, gy]) => {
      const dx = gx - cx, dy = gy - cy, dl = Math.hypot(dx, dy);
      return cands.filter(c => Math.hypot(c.x - gx, c.y - gy) <= guide.r)
        .sort((a, b) => ((b.x - cx) * dx + (b.y - cy) * dy) / dl - ((a.x - cx) * dx + (a.y - cy) * dy) / dl).slice(0, 4);
    });
    if (per.some(g => !g.length)) return [];
    const found = [];
    for (const a of per[0]) for (const b of per[1]) for (const c of per[2]) for (const d of per[3]) {
      const s = quadScore([a, b, c, d], w, h);
      if (s > 0) found.push({ s, q: [a, b, c, d] });
    }
    return found.sort((x, y) => y.s - x.s).slice(0, 8).map(f => f.q.map(c => [c.x, c.y]));
  }
  function pickCorners(cands, w, h, ok, guide) {
    cands = ok ? cands.filter(ok) : cands;
    if (cands.length < 4) return [];
    if (guide) return pickGuided(cands, w, h, guide);
    // ลองใช้ขนาดของสี่เหลี่ยมแต่ละอันเป็นเกณฑ์ เลือกเฉพาะอันที่ขนาดใกล้กัน แล้วหาจุดสุดขอบ 4 ทิศ
    // (กันกรณีมีของสีดำ/เงาอยู่นอกกระดาษ)
    const sizes = [...new Set(cands.map(c => Math.round(Math.log(c.area) * 4)))];
    const found = [];
    const K = 4;
    for (const sz of sizes) {
      const ref = Math.exp(sz / 4);
      const g = cands.filter(c => c.area > ref / 2.2 && c.area < ref * 2.2);
      if (g.length < 4) continue;
      const top = f => g.slice().sort((a, b) => f(b) - f(a)).slice(0, K);
      const TL = top(c => -(c.x + c.y)), TR = top(c => c.x - c.y), BR = top(c => c.x + c.y), BL = top(c => c.y - c.x);
      for (const a of TL) for (const b of TR) for (const c of BR) for (const d of BL) {
        if (a === b || a === c || a === d || b === c || b === d || c === d) continue;
        const s = quadScore([a, b, c, d], w, h);
        if (s > 0) found.push({ s, q: [a, b, c, d] });
      }
    }
    const seen = new Set();
    return found.sort((x, y) => y.s - x.s).filter(f => { const k = f.q.map(c => c.x | 0).join(","); if (seen.has(k)) return false; seen.add(k); return true; })
      .slice(0, 12).map(f => f.q.map(c => [c.x, c.y]));
  }
  /* ---------- 2) homography ---------- */
  function homography(src, dst) {
    const A = [];
    for (let i = 0; i < 4; i++) {
      const [x, y] = src[i], [u, v] = dst[i];
      A.push([x, y, 1, 0, 0, 0, -u * x, -u * y, u]);
      A.push([0, 0, 0, x, y, 1, -v * x, -v * y, v]);
    }
    for (let c = 0; c < 8; c++) {
      let p = c; for (let r = c + 1; r < 8; r++) if (Math.abs(A[r][c]) > Math.abs(A[p][c])) p = r;
      [A[c], A[p]] = [A[p], A[c]];
      if (Math.abs(A[c][c]) < 1e-12) return null;
      for (let r = 0; r < 8; r++) if (r !== c) { const f = A[r][c] / A[c][c]; for (let k = c; k < 9; k++) A[r][k] -= f * A[c][k]; }
    }
    const hh = A.map((row, i) => row[8] / row[i]);
    return [...hh, 1];
  }
  const map = (H, x, y) => { const d = H[6] * x + H[7] * y + H[8]; return [(H[0] * x + H[1] * y + H[2]) / d, (H[3] * x + H[4] * y + H[5]) / d]; };
  function sample(R, w, h, u, v) { // bilinear
    if (u < 0 || v < 0 || u >= w - 1 || v >= h - 1) return 255;
    const x = u | 0, y = v | 0, fx = u - x, fy = v - y, i = y * w + x;
    return (R[i] * (1 - fx) + R[i + 1] * fx) * (1 - fy) + (R[i + w] * (1 - fx) + R[i + w + 1] * fx) * fy;
  }
  /* ---------- 3) QR ---------- */
  // กรอบสี่เหลี่ยมดำแบบ "หน่วยเดียว" (0..1) ใช้หา QR ก่อนรู้ขนาดกระดาษ: QR ทุกแบบอยู่มุมขวาบนของกรอบ
  const UNIT = [[0, 0], [1, 0], [1, 1], [0, 1]];
  const QREG = { u0: 0.56, u1: 1.04, v0: -0.06, v1: 0.23 };
  /** อ่าน QR ในบริเวณ (x0,y0,rw,rh) ของพิกัดต้นทางของ H → { data, cx, cy } (cx,cy = จุดกลาง QR ในพิกัดต้นทาง) */
  function readQR(img, H, x0, y0, rw, rh, sizes, pxAsp) {   // pxAsp = สัดส่วนจริง สูง/กว้าง ต่อหน่วยพิกัด (พิกัดแบบหน่วยเดียวของกรอบ)
    if (!window.jsQR) return null;
    const d = img.data, w = img.width, h = img.height;
    // ตัดเฉพาะบริเวณ QR มาจัดให้ตรง แล้วยืดความต่างแสง (ช่วยตอนมีเงา) ลองหลายขนาด
    for (const S0 of sizes) {
      const SW = S0, SH = Math.max(40, Math.round(S0 * rh * (pxAsp || 1) / rw)), gray = new Float32Array(SW * SH);
      for (let j = 0; j < SH; j++) for (let i = 0; i < SW; i++) {
        const [u, v] = map(H, x0 + (i + 0.5) * rw / SW, y0 + (j + 0.5) * rh / SH);
        const x = Math.round(u), y = Math.round(v);
        let gv = 255;
        if (x >= 0 && y >= 0 && x < w && y < h) { const p = (y * w + x) * 4; gv = (d[p] + d[p + 1] + d[p + 2]) / 3; }
        gray[j * SW + i] = gv;
      }
      const srt = Array.from(gray).sort((a, b) => a - b);
      const lo = srt[Math.floor(srt.length * 0.03)], hi = srt[Math.floor(srt.length * 0.97)];
      const out = new Uint8ClampedArray(SW * SH * 4), k = 255 / Math.max(20, hi - lo);
      for (let i = 0; i < SW * SH; i++) { const v = (gray[i] - lo) * k; out[i * 4] = out[i * 4 + 1] = out[i * 4 + 2] = v; out[i * 4 + 3] = 255; }
      const r = jsQR(out, SW, SH, { inversionAttempts: "dontInvert" });
      if (r) {
        const L = r.location, px = (L.topLeftCorner.x + L.topRightCorner.x + L.bottomLeftCorner.x + L.bottomRightCorner.x) / 4, py = (L.topLeftCorner.y + L.topRightCorner.y + L.bottomLeftCorner.y + L.bottomRightCorner.y) / 4;
        return { data: r.data, cx: x0 + px * rw / SW, cy: y0 + py * rh / SH };
      }
    }
    return null;
  }
  // ตำแหน่ง QR ของกระดาษแต่ละขนาด (ใช้อ่านแบบละเอียด และตรวจว่ามุมที่จับได้ถูกต้อง)
  const GEOMS = [OMR.layout(10, 0, 5), ...[1, 4, 2].map(per => OMR.layout({ v: 2, per, nA: 10, nB: 0, D: 5 }))].map(L => ({ L, land: L.cell.w > L.cell.h, v: L.v, per: L.spec.per }));
  const qrNorm = L => { const f = L.fid, fw = f[1][0] - f[0][0], fh = f[3][1] - f[0][1]; return [(L.qr.x + L.qr.s / 2 - f[0][0]) / fw, (L.qr.y + L.qr.s / 2 - f[0][1]) / fh]; };
  // ความเข้มเฉลี่ยของพื้นที่ (ใช้เดาทิศของกระดาษเมื่ออ่าน QR ไม่ได้)
  function areaDark(R, w, h, H, x0, y0, s) {
    let t = 0, n = 0;
    for (let y = y0; y <= y0 + s; y += 1) for (let x = x0; x <= x0 + s; x += 1) { const [u, v] = map(H, x, y); t += 255 - sample(R, w, h, u, v); n++; }
    return t / n;
  }
  /* ---------- 4) วัดวงกลม ---------- */
  function fillAt(R, w, h, H, x, y, d) {
    const r = d * 0.3, st = r / 3; let s = 0, n = 0;
    for (let dy = -r; dy <= r + 1e-6; dy += st) for (let dx = -r; dx <= r + 1e-6; dx += st) {
      if (dx * dx + dy * dy > r * r + 1e-6) continue;
      const [u, v] = map(H, x + dx, y + dy); s += sample(R, w, h, u, v); n++;
    }
    const inner = s / n, ring = [];
    for (let k = 0; k < 8; k++) { const a = k * Math.PI / 4; const [u, v] = map(H, x + Math.cos(a) * d * 0.78, y + Math.sin(a) * d * 0.78); ring.push(sample(R, w, h, u, v)); }
    ring.sort((a, b) => a - b);
    const white = ring[5];
    return Math.max(0, Math.min(1, (white - inner) / Math.max(white, 60)));
  }
  function decide(f, thr) {
    const idx = f.map((v, i) => i).sort((a, b) => f[b] - f[a]);
    const f1 = f[idx[0]], f2 = f[idx[1]];
    if (f1 < thr) return 0;                         // ไม่ได้ระบาย
    if (f2 >= thr && f2 > f1 * 0.72) return -1;    // ระบายเกิน 1 วง
    return idx[0] + 1;
  }
  /**
   * img: ImageData (ภาพเต็ม)  →  { ok, msg, corners, H, qr, layout, A:[ค่า 1–4 | 0 ว่าง | -1 หลายวง], seat, fillsA }
   * getLayout(qrInfo|null) → spec ของกระดาษ {v,nA,nB,D,per,head,inst,seat} (อ่าน QR ได้ ส่ง qrInfo คืนได้เลย)
   */
  function scan(img, getLayout, quick, guide) {
    const w = img.width, h = img.height, R = redChannel(img);
    // หาสี่เหลี่ยมบนภาพย่อ (เร็วกว่า) แล้วขยายพิกัดกลับ
    // รอบสี่เหลี่ยมมุมต้องสว่างกว่าตัวสี่เหลี่ยมชัดเจน (กระดาษขาวล้อมรอบ)
    const ringOk = c => {
      const ctr = sample(R, w, h, c.x, c.y); let light = 0;
      for (let j = 0; j < 8; j++) { const a = j * Math.PI / 4, v = sample(R, w, h, c.x + Math.cos(a) * c.s * 1.15, c.y + Math.sin(a) * c.s * 1.15); if (v > ctr + 45) light++; }
      return light >= 6;
    };
    // ยืนยันว่าเป็นกระดาษคำตอบจริง: ตำแหน่ง QR ต้องมีลายขาวดำ (พื้นโต๊ะ/ของอื่นไม่มี)
    const qrTexture = qq => {
      let best = 0;
      for (let rot = 0; rot < 4; rot++) {
        const Hh = homography(UNIT, [0, 1, 2, 3].map(i => qq[(i + rot) % 4]));
        if (!Hh) continue;
        const v = [];   // บริเวณนี้อยู่ใน QR เสมอ ทุกขนาดกระดาษ
        for (let j = 0; j < 12; j++) for (let i = 0; i < 12; i++) { const [u, y] = map(Hh, 0.88 + i * 0.0059, 0.02 + j * 0.005); v.push(sample(R, w, h, u, y)); }
        const srt = v.slice().sort((a, b) => a - b), lo = srt[Math.floor(v.length * 0.2)], hi = srt[Math.floor(v.length * 0.8)];
        best = Math.max(best, hi - lo);
      }
      return best;
    };
    // หาที่ความละเอียด 1000 px ก่อน ถ้าไม่เจอ (เช่น กระดาษเล็กในภาพ) ลองที่ 1800 px
    let marks = [], q = null, found = null;
    // ลองทุกทิศ: กรอบแนวตั้ง (1 หรือ 4 แผ่น/หน้า) หรือแนวนอน (2 แผ่น/หน้า)
    const orients = qq => {
      const D2 = (a, b) => Math.hypot(qq[a][0] - qq[b][0], qq[a][1] - qq[b][1]);
      const port = D2(0, 1) + D2(2, 3) < D2(1, 2) + D2(3, 0);
      return [...(port ? [0, 2] : [1, 3]).map(rot => ({ rot, land: false })), ...(port ? [1, 3] : [0, 2]).map(rot => ({ rot, land: true }))];
    };
    // หา QR: (1) อ่านบริเวณมุมขวาบนของกรอบแบบกว้าง แล้วตรวจว่า QR อยู่ตรงตำแหน่งที่ควรเป็น (กันจับมุมผิด)
    //        (2) ถ้าไม่ได้ อ่านละเอียดตรงตำแหน่ง QR ของกระดาษแต่ละขนาด (ภาพเบลอ/ไกล)
    const findQR = qq => {
      const os = orients(qq);
      for (const o of os) {
        const dst = [0, 1, 2, 3].map(i => qq[(i + o.rot) % 4]), Hn = homography(UNIT, dst);
        if (!Hn) continue;
        const asp = o.land ? 0.68 : 1.48, r = readQR(img, Hn, 0.56, -0.06, 0.48, 0.29, [420, 600], asp);
        const qi = r && OMR.parse(r.data);
        if (!qi) continue;
        const [eu, ev] = qrNorm(OMR.layout(qi));
        if (Math.abs(r.cx - eu) < 0.035 && Math.abs(r.cy - ev) < 0.03 && (OMR.layout(qi).cell.w > OMR.layout(qi).cell.h) === o.land) return { rot: o.rot, dst, qr: r.data, qi, via: "coarse" };
      }
      for (const o of os) for (const g of GEOMS.filter(g => g.land === o.land)) {
        const dst = [0, 1, 2, 3].map(i => qq[(i + o.rot) % 4]), Hg = homography(g.L.fid, dst);
        if (!Hg) continue;
        const q = g.L.qr, r = readQR(img, Hg, q.x - 2.5, q.y - 2.5, q.s + 5, q.s + 5, [240, 320, 180]), qi = r && OMR.parse(r.data);
        if (qi && (qi.v === 1 ? g.v === 1 : g.v >= 2 && qi.v >= 2 && qi.per === g.per)) return { rot: o.rot, dst, qr: r.data, qi, via: "precise" };
      }
      return null;
    };
    for (const side of quick ? [1000] : [1000, 1800]) {
      const k = Math.min(1, side / Math.max(w, h));
      if (k < 1) {
        const sw = Math.round(w * k), sh = Math.round(h * k), Rs = new Uint8Array(sw * sh);
        for (let y = 0; y < sh; y++) for (let x = 0; x < sw; x++) Rs[y * sw + x] = R[Math.min(h - 1, Math.round(y / k)) * w + Math.min(w - 1, Math.round(x / k))];
        marks = findMarks(Rs, sw, sh).map(c => ({ ...c, x: c.x / k, y: c.y / k, area: c.area / k / k, s: c.s / k }));
      } else marks = findMarks(R, w, h);
      let list = pickCorners(marks, w, h, ringOk, guide);
      if (!list.length && guide && guide.alt) list = pickCorners(marks, w, h, ringOk, guide.alt);
      // อ่าน QR ได้ = ยืนยันแน่นอน, ไม่งั้นใช้ลายขาวดำตรงตำแหน่ง QR
      // กล้องสดมีกรอบนำ: มุมถูกจำกัดตำแหน่งแล้ว ใช้เกณฑ์ลาย QR ต่ำลง (ภาพจากวิดีโอมักนุ่ม) — อ่านจริงจะตรวจซ้ำอีกครั้ง
      q = quick ? (list.find(qq => qrTexture(qq) > (guide ? 30 : 60)) || null) : null;
      if (!quick) for (const qq of list.slice(0, 5)) { const f = findQR(qq); if (f) { q = qq; found = f; break; } }
      if (!quick && !q) q = list.find(qq => qrTexture(qq) > 60) || null;
      if (q || k === 1) break;
    }
    // มุมไหนของกรอบนำเจอสี่เหลี่ยมดำแล้วบ้าง (ให้กรอบมุมเปลี่ยนสีทีละมุม)
    const hits = guide ? guide.pts.map(([gx, gy]) => marks.some(c => Math.hypot(c.x - gx, c.y - gy) <= guide.r && ringOk(c))) : null;
    if (!q) return { ok: false, msg: "ไม่พบสี่เหลี่ยมดำครบ 4 มุม", marks, hits };
    if (quick) return { ok: true, corners: q, hits: [true, true, true, true] };
    let qr = null, qi = null, dst = null, lay;
    if (found || (found = findQR(q))) { qr = found.qr; qi = found.qi; dst = found.dst; }
    lay = getLayout(qi);
    if (!lay) return { ok: false, msg: qr ? "QR นี้ไม่ใช่ของระบบนี้" : "อ่าน QR ไม่ได้ และยังไม่ได้เลือกชุดข้อสอบ", qr };
    const L = OMR.layout(lay);
    let H;
    if (dst) H = homography(L.fid, dst);
    else {   // ไม่มี QR: ใช้รูปแบบกระดาษของชุดที่เลือก แล้วเดาทิศจากความเข้มตรงตำแหน่ง QR
      const land = L.cell.w > L.cell.h, best = { dark: -1 };
      for (const o of orients(q).filter(o => o.land === land)) {
        const d2 = [0, 1, 2, 3].map(i => q[(i + o.rot) % 4]), Hh = homography(L.fid, d2);
        if (!Hh) continue;
        const dark = areaDark(R, w, h, Hh, L.qr.x, L.qr.y, L.qr.s);
        if (dark > best.dark) Object.assign(best, { dark, H: Hh, rot: o.rot });
      }
      H = best.H;
    }
    if (!H) return { ok: false, msg: "คำนวณตำแหน่งกระดาษไม่ได้" };
    const fillsA = L.A.map(r => r.c.map(([x, y]) => fillAt(R, w, h, H, x, y, L.bd)));
    const fillsS = L.seat.map(col => col.map(([x, y]) => fillAt(R, w, h, H, x, y, L.sd)));
    const all = [...fillsA.flat(), ...fillsS.flat()].sort((a, b) => a - b);
    const bg = all.length ? all[Math.floor(all.length * 0.5)] : 0;
    const thr = Math.max(0.25, Math.min(0.5, bg + 0.2));
    const A = fillsA.map(f => decide(f, thr));
    const seat = fillsS.map(f => { const v = decide(f, thr); return v > 0 ? String(v - 1) : "?"; }).join("");
    // อ่าน QR ไม่ได้ + เลขประจำตัวว่างเกือบหมด + ไม่มีคำตอบ = น่าจะจับมุมผิดหรือภาพเล็ก/เบลอเกินไป
    const unk = (seat.match(/\?/g) || []).length, blank = A.filter(a => a === 0).length;
    if (!qr && (!L.seat.length || unk >= L.D / 2) && blank >= A.length * 0.8) return { ok: false, msg: "ภาพเล็กหรือไม่ชัดเกินไป ถ่ายให้ใกล้ขึ้นจนกระดาษเต็มจอ", marks };
    return { ok: true, corners: q, H, qr, qi, layout: L, A, seat, fillsA, thr, via: found ? found.via : "texture" };
  }
  return { scan, map, homography, findMarks, pickCorners, guideFor };
})();
/* =====================================================================
   SheetReview — ภาพกระดาษคำตอบที่สแกนแล้ว (ใช้ร่วมกันทั้งเว็บคลังข้อสอบและแอปสแกน)
   - rectify: ตัดเฉพาะกระดาษ ปรับให้ตรง เป็นภาพขาวดำ (~60–120 KB)
   - วงกลมสีวาดทับ "ตอนเปิดดู" ตามเฉลยปัจจุบัน (แก้เฉลยภายหลัง สีเปลี่ยนตามเอง)
   - ข้อที่ไม่แน่ใจ: ฝนจาง / มีรอยลบเหลือ
   - zip: รวมภาพเป็นไฟล์ ZIP ให้ดาวน์โหลด
   ===================================================================== */
const SheetReview = (function () {
  const PPM = 4.6;          // พิกเซลต่อ มม. ของภาพที่เก็บ (A4 เต็ม ≈ 966×1366)
  const COL = { ok: "#159947", bad: "#d93025", miss: "#f08c00", multi: "#8e3fd6", none: "#777", edit: "#1d5fbf", unc: "rgba(255,214,0,.38)" };

  function rectify(img, H, L) {
    const W = Math.round(L.cell.w * PPM), Hh = Math.round(L.cell.h * PPM), iw = img.width, ih = img.height, d = img.data;
    const lum = new Float32Array(W * Hh), hist = new Uint32Array(256);
    for (let j = 0; j < Hh; j++) for (let i = 0; i < W; i++) {
      const [u0, v0] = OMRScan.map(H, (i + 0.5) / PPM, (j + 0.5) / PPM);
      const u = Math.max(0, Math.min(iw - 1.001, u0 - 0.5)), v = Math.max(0, Math.min(ih - 1.001, v0 - 0.5));
      const x = u | 0, y = v | 0, fx = u - x, fy = v - y, p = (y * iw + x) * 4, q = p + iw * 4;
      const Y = k => d[k] * 0.3 + d[k + 1] * 0.55 + d[k + 2] * 0.15;
      const val = (Y(p) * (1 - fx) + Y(p + 4) * fx) * (1 - fy) + (Y(q) * (1 - fx) + Y(q + 4) * fx) * fy;
      lum[j * W + i] = val; hist[val | 0]++;
    }
    // ปรับระดับแสง: กระดาษ → ขาว, หมึก → ดำ (อ่านง่ายขึ้นและไฟล์เล็กลง)
    const pct = t => { let s = 0; const n = W * Hh * t; for (let k = 0; k < 256; k++) { s += hist[k]; if (s >= n) return k; } return 255; };
    const lo = pct(0.01), hi = Math.max(lo + 40, pct(0.6) - 4), sc = 255 / (hi - lo);
    const c = document.createElement("canvas"); c.width = W; c.height = Hh;
    const g = c.getContext("2d"), out = g.createImageData(W, Hh);
    for (let k = 0, o = 0; k < lum.length; k++, o += 4) { const v = Math.max(0, Math.min(255, (lum[k] - lo) * sc)); out.data[o] = out.data[o + 1] = out.data[o + 2] = v; out.data[o + 3] = 255; }
    g.putImageData(out, 0, 0);
    return c.toDataURL("image/jpeg", 0.55);
  }

  /* ค่าความเข้มของทุกวง เก็บเป็นตัวอักษร 0–z (36 ระดับ) ข้อละ 4 ตัว */
  const encFills = fillsA => fillsA.map(f => f.map(v => Math.round(Math.max(0, Math.min(1, v)) * 35).toString(36)).join("")).join("");
  const fillOf = (rec, i, c) => rec.fl ? parseInt(rec.fl[i * 4 + c] || "0", 36) / 35 : 0;
  /** ข้อที่ควรให้ครูดู: ฝนจางจนเกือบไม่นับ หรือมีรอยดินสอ/รอยลบในวงอื่นชัดพอสมควร */
  function uncertain(fillsA, thr, A) {
    const lo = Math.max(0.12, thr * 0.55), out = [];
    fillsA.forEach((f, i) => {
      const a = A[i]; if (a === -1) return;
      const s = f.slice().sort((x, y) => y - x);
      if (a === 0 ? s[0] >= lo : (s[1] >= lo || s[0] < thr + 0.08)) out.push(i);
    });
    return out;
  }
  /** สรุปข้อที่ต้องตรวจ (หลังครูแก้แล้ว ข้อที่แก้ไม่นับ) */
  function stats(rec) {
    const ans = rec.ans || [], ed = rec.ed || [];
    const blank = ans.filter(a => a === 0).length, multi = ans.filter(a => a === -1).length;
    const unc = (rec.unc || []).filter(i => !ed.includes(i) && ans[i] > 0).length;
    return { blank, multi, unc, need: blank + multi + unc > 0 };
  }
  const statText = s => [s.blank ? "ไม่ตอบ " + s.blank : "", s.multi ? "หลายตัวเลือก " + s.multi : "", s.unc ? "ไม่แน่ใจ " + s.unc : ""].filter(Boolean).join(" · ");

  /** วาดภาพ + วงกลมสี ลง canvas (กว้าง width px) — key = เฉลย [1–4|0] */
  function draw(cv, im, L, key, rec, width, band) {
    const W = width || im.naturalWidth || im.width, s = W / L.cell.w, top = band ? Math.round(W * 0.06) : 0;
    cv.width = W; cv.height = Math.round(L.cell.h * s) + top;
    const g = cv.getContext("2d");
    g.fillStyle = "#fff"; g.fillRect(0, 0, cv.width, cv.height);
    if (band) {
      g.fillStyle = "#222"; g.font = "bold " + Math.round(top * 0.5) + "px Sarabun, sans-serif"; g.textBaseline = "middle";
      g.fillText(band, top * 0.3, top / 2);
    }
    g.drawImage(im, 0, top, W, cv.height - top);
    const P = (x, y) => [x * s, y * s + top], R = L.bd / 2 * s + Math.max(2, s * 0.35);
    const ring = (x, y, col, wd, dash) => { const [u, v] = P(x, y); g.setLineDash(dash ? [s * 0.8, s * 0.6] : []); g.strokeStyle = col; g.lineWidth = wd * s * 0.22; g.beginPath(); g.arc(u, v, R, 0, 7); g.stroke(); g.setLineDash([]); };
    const ed = rec.ed || [], unc = rec.unc || [];
    L.A.forEach((row, i) => {
      if (i >= (rec.ans || []).length) return;
      const k = key[i], a = rec.ans[i], x0 = row.c[0][0] - L.bd * 0.8, x1 = row.c[3][0] + L.bd * 0.8;
      if (unc.includes(i) && !ed.includes(i) && a > 0) { const [u, v] = P(x0, row.y - L.bd * 0.75); g.fillStyle = COL.unc; g.fillRect(u, v, (x1 - x0) * s, L.bd * 1.5 * s); }
      if (a > 0) ring(row.c[a - 1][0], row.y, !k ? COL.none : a === k ? COL.ok : COL.bad, 3);
      if (a === -1) row.c.forEach(([x], c) => { if (fillOf(rec, i, c) >= (rec.thr || 0.35) || !rec.fl) ring(x, row.y, COL.multi, 2.6); });
      if (k && a !== k) ring(row.c[k - 1][0], row.y, a === 0 ? COL.miss : COL.ok, a === 0 ? 3 : 2, a !== 0);
      if (ed.includes(i)) { const [u, v] = P(row.nx - 7.3, row.y); g.fillStyle = COL.edit; g.beginPath(); g.arc(u, v, s * 0.9, 0, 7); g.fill(); }
    });
    return { s, top };
  }
  /** แตะบนภาพ → ข้อและตัวเลือกที่ใกล้ที่สุด (px, py เป็นพิกัดใน canvas) */
  function hit(L, geo, px, py) {
    const x = px / geo.s, y = (py - geo.top) / geo.s;
    let best = null;
    L.A.forEach((row, i) => row.c.forEach(([cx], c) => { const d = Math.hypot(cx - x, row.y - y); if (d < L.bd * 0.9 && (!best || d < best.d)) best = { q: i, c: c + 1, d }; }));
    return best;
  }
  const legend = '<span style="color:' + COL.ok + '">◯ ถูก</span> · <span style="color:' + COL.bad + '">◯ ผิด</span> (เส้นประเขียว = ข้อที่ถูก) · <span style="color:' + COL.miss + '">◯ ไม่ได้ตอบ</span> · <span style="color:' + COL.multi + '">◯ หลายตัวเลือก</span> · <span style="background:' + COL.unc + '">&nbsp;ไม่แน่ใจ&nbsp;</span> · <span style="color:' + COL.edit + '">● ครูแก้</span>';

  /* ---------- ZIP (เก็บแบบไม่บีบอัด — JPEG บีบอัดอยู่แล้ว) ---------- */
  let CRC;
  function crc32(b) {
    if (!CRC) { CRC = new Uint32Array(256); for (let n = 0; n < 256; n++) { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xEDB88320 ^ (c >>> 1) : c >>> 1; CRC[n] = c >>> 0; } }
    let c = 0xFFFFFFFF; for (let i = 0; i < b.length; i++) c = CRC[(c ^ b[i]) & 255] ^ (c >>> 8); return (c ^ 0xFFFFFFFF) >>> 0;
  }
  function zip(files) {
    const enc = new TextEncoder(), parts = [], cen = []; let off = 0;
    const u16 = v => [v & 255, (v >>> 8) & 255], u32 = v => [v & 255, (v >>> 8) & 255, (v >>> 16) & 255, (v >>> 24) & 255];
    files.forEach(f => {
      const nm = enc.encode(f.name), crc = crc32(f.bytes), n = f.bytes.length;
      const head = [0x50, 0x4b, 3, 4, ...u16(20), ...u16(0x0800), ...u16(0), ...u16(0), ...u16(0x21), ...u32(crc), ...u32(n), ...u32(n), ...u16(nm.length), ...u16(0)];
      parts.push(new Uint8Array(head), nm, f.bytes);
      cen.push(new Uint8Array([0x50, 0x4b, 1, 2, ...u16(20), ...u16(20), ...u16(0x0800), ...u16(0), ...u16(0), ...u16(0x21), ...u32(crc), ...u32(n), ...u32(n), ...u16(nm.length), ...u16(0), ...u16(0), ...u16(0), ...u16(0), ...u32(0), ...u32(off)]), nm);
      off += head.length + nm.length + n;
    });
    const csz = cen.reduce((t, a) => t + a.length, 0);
    return new Blob([...parts, ...cen, new Uint8Array([0x50, 0x4b, 5, 6, 0, 0, 0, 0, ...u16(files.length), ...u16(files.length), ...u32(csz), ...u32(off), 0, 0])], { type: "application/zip" });
  }
  const loadImg = src => new Promise((res, rej) => { const i = new Image(); i.onload = () => res(i); i.onerror = () => rej(new Error("เปิดภาพไม่ได้")); i.src = src; });
  const dataBytes = url => { const b = atob(url.split(",")[1]), a = new Uint8Array(b.length); for (let i = 0; i < b.length; i++) a[i] = b.charCodeAt(i); return a; };
  /**
   * ดาวน์โหลดภาพทั้งชุดเป็น ZIP (ภาพมีวงกลมสีและชื่อ/คะแนนบนหัว)
   * o = { recs, fetch(ids)→Promise<{id:dataUrl}>, layoutOf(rec), key, label(rec,i), fileName, progress(t) }
   */
  async function downloadZip(o) {
    const recs = o.recs.filter(r => r.img || r.localImg), files = [], cv = document.createElement("canvas");
    if (!recs.length) throw new Error("ไม่มีภาพกระดาษคำตอบให้ดาวน์โหลด");
    for (let i = 0; i < recs.length; i += 8) {
      const part = recs.slice(i, i + 8), need = part.filter(r => !r.localImg).map(r => r.id);
      o.progress && o.progress("กำลังโหลดภาพ " + Math.min(recs.length, i + 8) + " / " + recs.length + "…");
      const got = need.length ? await o.fetch(need) : {};
      for (const r of part) {
        const url = r.localImg || got[r.id]; if (!url) continue;
        const im = await loadImg(url), L = o.layoutOf(r);
        draw(cv, im, L, o.key, r, im.naturalWidth, o.label(r) + "   คะแนน " + (Math.round(r.score * 100) / 100) + " / " + r.max);
        const nm = String(files.length + 1).padStart(3, "0") + "_" + o.label(r).replace(/[\\/:*?"<>|]+/g, "-") + ".jpg";
        files.push({ name: nm, bytes: dataBytes(cv.toDataURL("image/jpeg", 0.8)) });
      }
    }
    const a = document.createElement("a"); a.href = URL.createObjectURL(zip(files)); a.download = o.fileName + ".zip";
    document.body.append(a); a.click(); setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 4000);
    return files.length;
  }
  const DAYS = 30;
  /** วันที่เหลือก่อนลบภาพของชุดนี้ (null = ไม่มีภาพ) */
  function daysLeft(recs) {
    const t = recs.filter(r => r.img).reduce((m, r) => Math.max(m, r.at || 0), 0);
    return t ? Math.max(0, Math.ceil((t + DAYS * 864e5 - Date.now()) / 864e5)) : null;
  }
  return { rectify, encFills, uncertain, stats, statText, draw, hit, legend, zip, crc32, downloadZip, loadImg, daysLeft, DAYS, COL };
})();
