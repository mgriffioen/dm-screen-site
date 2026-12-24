/*
 * Service worker for the whole DM Screen site: the table of contents at the root and
 * every adventure under it (the-last-resort/, reach-for-the-stars/, …).
 *
 * - Everything needed at the table is cached on install, so the screen works offline
 *   once it has been opened once.
 * - Pages, campaign files, maps and portraits are network-first: when online you always
 *   get the latest version, and the cached copy is the fallback. Requests skip the
 *   browser's HTTP cache (GitHub Pages lets it keep images for hours), so a replaced
 *   picture shows up on the next load.
 * - An encrypted adventure lists its files in <adventure>/enc/files.json; they're cached
 *   from that list, so a rebuild needs no change here.
 * - Encrypted files are asked for with ?v=<build stamp> to get past the CDN's cache, but
 *   kept here without it, so there is one offline copy of each: the newest.
 * - Fonts and the markdown library (other sites) are served from cache and refreshed in
 *   the background.
 * - The archived Wild Sheep Chase site under /archive/ is left alone.
 *
 * Every adventure is encrypted. Bump VERSION when adding an adventure.
 */
const VERSION = "dm-screen-v4";

// ---------- Encrypted adventures ----------
const ENCRYPTED = ["the-last-resort/", "reach-for-the-stars/"];

const SHELL = [
  "./", "index.html", "manifest.webmanifest", "enc.js", "keywrap.json",
  "icons/icon-192.png", "icons/icon-512.png", "icons/icon-maskable-192.png", "icons/icon-maskable-512.png",
  "the-last-resort/cover.jpg", // the launcher card (the Shangri-La player handout, not a secret)
  ...ENCRYPTED.flatMap(a => [a, a + "index.html", a + "enc/files.json"]),
];

async function precache() {
  const cache = await caches.open(VERSION);
  // One missing file (keywrap.json before the password is set, say) mustn't stop the rest.
  const add = u => cache.add(new Request(u, { cache: "reload" })).catch(() => {});
  await Promise.all(SHELL.map(add));
  for (const a of ENCRYPTED) {
    try {
      const list = await (await fetch(a + "enc/files.json", { cache: "reload" })).json();
      await Promise.all(list.files.map(async f => {
        const res = await fetch(a + "enc/" + f + "?v=" + list.v, { cache: "reload" }).catch(() => null);
        if (res && res.ok) await cache.put(a + "enc/" + f, res);
      }));
    } catch (e) { /* not built yet */ }
  }
}

self.addEventListener("install", event => {
  event.waitUntil(precache().then(() => self.skipWaiting()));
});

self.addEventListener("activate", event => {
  event.waitUntil(
    caches.keys()
      .then(keys => Promise.all(keys.filter(k => k !== VERSION).map(k => caches.delete(k))))
      .then(() => self.clients.claim()),
  );
});

async function networkFirst(request) {
  const cache = await caches.open(VERSION);
  // Encrypted files are kept without their ?v= build stamp.
  const key = /\/enc\/[0-9a-f]+\.bin$/.test(new URL(request.url).pathname) ? request.url.split("?")[0] : request;
  try {
    // "no-cache" revalidates with the server (a cheap 304 when nothing changed) instead of trusting the HTTP cache.
    const response = await fetch(request, { cache: "no-cache" });
    if (response.ok) {
      cache.put(key, response.clone());
      // A new list of encrypted files: fetch any we don't have yet, so the next offline session has them.
      const m = new URL(request.url).pathname.match(/^(.*\/)enc\/files\.json$/);
      if (m) response.clone().json().then(list => Promise.all(list.files.map(async f => {
        const u = m[1] + "enc/" + f;
        if (!(await cache.match(u))) { const r = await fetch(u + "?v=" + list.v).catch(() => null); if (r && r.ok) await cache.put(u, r); }
      }))).catch(() => {});
    }
    return response;
  } catch {
    const cached = await cache.match(key, { ignoreSearch: true });
    if (cached) return cached;
    if (request.mode === "navigate") {
      const path = new URL(request.url).pathname;
      const page = path.endsWith("/") ? path + "index.html" : path;
      return (await cache.match(page)) || (await cache.match("index.html")) || Response.error();
    }
    return Response.error();
  }
}

async function staleWhileRevalidate(request) {
  const cache = await caches.open(VERSION);
  const cached = await cache.match(request);
  const fresh = fetch(request)
    .then(response => {
      if (response.ok || response.type === "opaque") cache.put(request, response.clone());
      return response;
    })
    .catch(() => cached);
  return cached || fresh;
}

self.addEventListener("fetch", event => {
  const { request } = event;
  if (request.method !== "GET") return;
  const url = new URL(request.url);
  if (url.origin === self.location.origin) {
    if (url.pathname.includes("/archive/")) return; // the old site manages itself
    event.respondWith(networkFirst(request));
    return;
  }
  if (/(^|\.)fonts\.(googleapis|gstatic)\.com$|^cdnjs\.cloudflare\.com$/.test(url.hostname)) {
    event.respondWith(staleWhileRevalidate(request));
  }
});
