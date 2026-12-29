// Harune Native-Grade PWA Service Worker (App Shell + Fonts + Stale-While-Revalidate Artwork + Range 206 Safety)
// Does NOT force-reload users silently! Updates only activate when the user taps "Cập nhật ngay".
const APP_RELEASE_VERSION = "1.5.63";
const CACHE_NAME = `harune-release-${APP_RELEASE_VERSION}-r3`;
const FONTS_CACHE = "harune-fonts-v1";
const ARTWORK_CACHE = "harune-art-v4";
const MAX_ARTWORK_ENTRIES = 160;

const SHELL_ASSETS = [
  "./",
  "./index.html",
  "./manifest.webmanifest",
  "./icons/harune-logo.png?v=4",
  "./icons/apple-touch-icon-180.png?v=4",
  "./icons/icon-192.png?v=4",
  "./icons/icon-512.png?v=4",
];

async function trimCache(cacheName, maxItems) {
  try {
    const cache = await caches.open(cacheName);
    const keys = await cache.keys();
    if (keys.length > maxItems) {
      await Promise.all(keys.slice(0, keys.length - maxItems).map((k) => cache.delete(k)));
    }
  } catch {}
}

function isAlbumArtworkRequest(req, url) {
  return (
    url.origin === self.location.origin &&
    (req.destination === "image" || /\.(jpg|jpeg|png|webp|svg|ico)(\?|$)/i.test(url.pathname))
  );
}

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches
      .open(CACHE_NAME)
      .then(async (cache) => {
        await Promise.allSettled(SHELL_ASSETS.map((u) => cache.add(new Request(u, { cache: "reload" }))));
        try {
          const idxRes = await fetch("./index.html", { cache: "reload" });
          if (idxRes && idxRes.ok) {
            await cache.put("./index.html", idxRes.clone());
            const html = await idxRes.text();
            const matches = html.match(/(?:\.|\/harune)?\/assets\/[^"'\s>]+\.(?:js|css)/g) || [];
            const assetUrls = Array.from(
              new Set(matches.map((m) => (m.startsWith("/harune/") ? `.${m.slice(7)}` : m)))
            );
            if (assetUrls.length > 0) {
              await Promise.allSettled(assetUrls.map((u) => cache.add(new Request(u, { cache: "reload" }))));
            }
          }
        } catch {}
      })
      .catch(() => {})
  );
  // IMPORTANT: Intentionally NO self.skipWaiting() here!
  // A newly published release waits calmly until the user clicks "Cập nhật ngay" or idle Live OTA triggers.
});

self.addEventListener("message", (event) => {
  const type = event.data && event.data.type;
  if (type === "SKIP_WAITING") {
    self.skipWaiting();
  } else if (type === "GET_VERSION") {
    const msg = { type: "HARUNE_SW_VERSION", version: APP_RELEASE_VERSION };
    try {
      event.ports?.[0]?.postMessage(msg);
    } catch {}
    try {
      event.source?.postMessage?.(msg);
    } catch {}
  }
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(
          keys
            .filter(
              (k) =>
                (k.startsWith("harune-release-") || k.startsWith("harune-pwa-")) &&
                k !== CACHE_NAME
            )
            .map((k) => caches.delete(k))
        )
      )
      .then(() => self.clients.claim())
  );
});

self.addEventListener("fetch", (event) => {
  const req = event.request;
  if (req.method !== "GET") return;
  const url = new URL(req.url);

  // CRITICAL: NEVER intercept HTTP Range requests (206 Partial Content), audio/video streams, live JSON manifests, or Edge API!
  // Keeps audio seeking (scrubbing) 100% functional on Safari iOS & Chrome Android!
  if (
    req.headers.has("range") ||
    req.destination === "audio" ||
    req.destination === "video" ||
    url.pathname.includes("/yt-proxy") ||
    url.pathname.includes("/api/") ||
    url.pathname.includes("/stream/") ||
    url.pathname.includes("/ws") ||
    /\.(m3u8|ts|mp3|m4a|flac|opus|ogg|wav|webm|mp4)(\?|$)/i.test(url.pathname) ||
    url.pathname.endsWith("/release.json") ||
    url.pathname.endsWith("/update-manifest.json") ||
    url.pathname.endsWith("/server.json") ||
    url.pathname.endsWith("/sw.js")
  ) {
    return;
  }

  // 1. Google Fonts (Cache-First for instant offline/weak-network typography)
  if (url.hostname === "fonts.googleapis.com" || url.hostname === "fonts.gstatic.com") {
    event.respondWith(
      caches.open(FONTS_CACHE).then((cache) =>
        cache.match(req).then((cached) => {
          if (cached) return cached;
          return fetch(req).then((res) => {
            if (res && (res.status === 200 || res.type === "opaque")) {
              cache.put(req, res.clone()).catch(() => {});
            }
            return res;
          });
        })
      )
    );
    return;
  }

  // 2. Album Artwork (Stale-While-Revalidate across origins, bounded to 160 covers)
  if (isAlbumArtworkRequest(req, url)) {
    event.respondWith(
      caches.open(ARTWORK_CACHE).then((cache) =>
        cache.match(req).then((cached) => {
          const networkFetch = fetch(req)
            .then((res) => {
              if (res && (res.status === 200 || res.type === "opaque")) {
                cache.put(req, res.clone()).then(() => trimCache(ARTWORK_CACHE, MAX_ARTWORK_ENTRIES)).catch(() => {});
              }
              return res;
            })
            .catch(() => cached);
          return cached || networkFetch;
        })
      )
    );
    return;
  }

  // Ignore all other cross-origin requests
  if (url.origin !== self.location.origin) {
    return;
  }

  // 3. HTML navigation uses Fast Network-First (1.8s timeout fallback to cached shell) so iPhone PWA boots instantly on weak 5G/offline!
  if (req.mode === "navigate" || url.pathname.endsWith("/index.html")) {
    event.respondWith(
      (async () => {
        const cachedShell = await caches.match("./index.html");
        const networkPromise = fetch(new Request(req.url, { cache: "no-store" }))
          .then((res) => {
            if (res && res.status === 200) {
              const clone = res.clone();
              caches.open(CACHE_NAME).then((c) => c.put("./index.html", clone)).catch(() => {});
            }
            return res;
          })
          .catch(() => null);

        if (!cachedShell) {
          const net = await networkPromise;
          return net || new Response("Offline", { status: 503 });
        }

        const fastNet = await Promise.race([
          networkPromise,
          new Promise((resolve) => setTimeout(() => resolve(null), 1800)),
        ]);
        return fastNet || cachedShell;
      })()
    );
    return;
  }

  // 4. Cache-First for fingerprinted JS/CSS App Shell assets (strictly never cache dynamic API JSON or audio/video!)
  event.respondWith(
    caches.match(req).then((cached) => {
      if (cached) return cached;
      return fetch(req)
        .then((res) => {
          const ct = (res?.headers?.get("content-type") || "").toLowerCase();
          const isDynamicOrMedia =
            ct.startsWith("audio/") ||
            ct.startsWith("video/") ||
            ct.includes("application/json") ||
            ct.includes("text/event-stream");
          if (res && res.status === 200 && res.type === "basic" && !isDynamicOrMedia) {
            const clone = res.clone();
            caches.open(CACHE_NAME).then((c) => c.put(req, clone)).catch(() => {});
          }
          return res;
        })
        .catch(() => Response.error());
    })
  );
});
