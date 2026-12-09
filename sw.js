/* 서비스 워커: 앱 파일을 캐시해 오프라인에서도 열리게 합니다.
 * stale-while-revalidate 방식 — 캐시를 먼저 보여주고 뒤에서 최신 파일로 갱신하므로
 * 파일을 수정해 배포하면 다음 실행부터 자동 반영됩니다. */
const CACHE = "sikdan-shell-v3";
const SHELL = [
  "./", "index.html", "styles.css", "app.js", "foods.js", "manifest.webmanifest",
  "icons/icon-192.png", "icons/icon-512.png", "icons/apple-touch-icon.png"
];

self.addEventListener("install", (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(SHELL)).then(() => self.skipWaiting()));
});

self.addEventListener("activate", (e) => {
  e.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener("fetch", (e) => {
  const req = e.request;
  if (req.method !== "GET" || new URL(req.url).origin !== location.origin) return;

  e.respondWith(
    caches.open(CACHE).then(async (cache) => {
      const cached = await cache.match(req, { ignoreSearch: true });
      const network = fetch(req)
        .then((res) => {
          if (res && res.ok) cache.put(req, res.clone());
          return res;
        })
        .catch(() => null);
      if (cached) return cached;
      const res = await network;
      if (res) return res;
      // 오프라인 + 캐시에 없음: 페이지 이동이면 앱 셸로 대체
      if (req.mode === "navigate") return cache.match("index.html");
      return new Response("", { status: 504 });
    })
  );
});
