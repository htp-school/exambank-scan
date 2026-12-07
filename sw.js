/* เก็บไฟล์แอปไว้ในเครื่อง: เปิดได้เร็วและเปิดได้แม้ไม่มีเน็ต (ผลสแกนจะรอส่งเมื่อเน็ตกลับมา)
   แก้ไฟล์แอปแล้วให้เปลี่ยนเลขเวอร์ชันด้านล่าง */
const V = "exs-v3";
const FILES = ["./", "index.html", "app.js", "omr.js", "jsQR.js", "config.js", "manifest.webmanifest", "icon-192.png", "icon-512.png"];
self.addEventListener("install", e => { e.waitUntil(caches.open(V).then(c => c.addAll(FILES)).then(() => self.skipWaiting())); });
self.addEventListener("activate", e => { e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k !== V).map(k => caches.delete(k)))).then(() => self.clients.claim())); });
self.addEventListener("fetch", e => {
  const u = new URL(e.request.url);
  if (e.request.method !== "GET" || u.origin !== location.origin) return;   // ไม่ยุ่งกับการเรียกเซิร์ฟเวอร์
  // เครือข่ายก่อน (ได้ไฟล์ใหม่เสมอ) ถ้าไม่มีเน็ตใช้ของในเครื่อง
  e.respondWith(fetch(e.request).then(r => { const c = r.clone(); caches.open(V).then(ca => ca.put(e.request, c)); return r; }).catch(() => caches.match(e.request, { ignoreSearch: true })));
});
