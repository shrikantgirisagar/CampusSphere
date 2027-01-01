/* ============================================================================
   CampusSphere Service Worker
   - Real System-Level Web Push Notifications (Web Push API / Notifications API)
   - Versioned Safe Static Asset Caching (Never caches /api)
   ============================================================================ */

const CACHE_NAME = "campussphere-static-v45";
const STATIC_ASSETS = [
  "/",
  "/index.html",
  "/courses.html",
  "/about.html",
  "/style.css?v=20270101_stu4",
  "/script.js?v=20270101_stu4",
  "/js/home-stats.js?v=20261226_s6",
  "/js/icons.js?v=20270101_stu3",
  "/js/charts.js?v=20270101_stu3",
  "/bgcode.js?v=20260916_24",
  "/manifest.json",
  "/favicon.ico",
  "/CampusSpheree.png",
  "/CampusSphere.png",
  "/CampusSphere-logo.png?v=20261027_opt"
];

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) => cache.addAll(STATIC_ASSETS))
  );
  self.skipWaiting();
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches.keys().then((cacheNames) => {
      return Promise.all(
        cacheNames
          .filter((name) => name.startsWith("campussphere-static-") && name !== CACHE_NAME)
          .map((name) => caches.delete(name))
      );
    }).then(() => self.clients.claim())
  );
});

// Safe Fetch Handler: caches only static assets, never /api or non-GET requests
self.addEventListener("fetch", (event) => {
  const url = new URL(event.request.url);

  // Strictly skip non-GET, cross-origin, all API endpoints, and all Head Admin routes/assets
  if (
    event.request.method !== "GET" ||
    url.origin !== self.location.origin ||
    url.pathname.startsWith("/api/") ||
    url.pathname === "/head-admin" ||
    url.pathname.startsWith("/head-admin/") ||
    url.pathname === "/css/head-admin-login.css" ||
    url.pathname === "/js/head-admin-login.js"
  ) {
    return;
  }

  // Network-first strategy for navigation requests
  if (event.request.mode === "navigate") {
    event.respondWith(
      fetch(event.request)
        .then((response) => {
          if (response && response.status === 200) {
            const clone = response.clone();
            caches.open(CACHE_NAME).then((cache) => cache.put(event.request, clone)).catch(() => {});
          }
          return response;
        })
        .catch(() => caches.match(event.request).then((res) => res || caches.match("/index.html")))
    );
    return;
  }

  // Cache-first strategy with network fallback and background refresh for static assets
  event.respondWith(
    caches.match(event.request).then((cached) => {
      if (cached) {
        fetch(event.request).then((networkRes) => {
          if (networkRes && networkRes.status === 200) {
            caches.open(CACHE_NAME).then((cache) => cache.put(event.request, networkRes)).catch(() => {});
          }
        }).catch(() => {});
        return cached;
      }
      return fetch(event.request).then((networkRes) => {
        if (networkRes && networkRes.status === 200) {
          const clone = networkRes.clone();
          caches.open(CACHE_NAME).then((cache) => cache.put(event.request, clone)).catch(() => {});
        }
        return networkRes;
      });
    })
  );
});

self.addEventListener("push", (event) => {
  let data = {};
  if (event.data) {
    try {
      data = event.data.json();
    } catch (_) {
      try {
        data = { body: event.data.text() };
      } catch (__) {
        data = {};
      }
    }
  }

  const title = (data.title && typeof data.title === "string")
    ? data.title.trim().slice(0, 120)
    : "CampusSphere";

  const body = (data.body && typeof data.body === "string")
    ? data.body.trim().slice(0, 300)
    : "You have a new academic update.";

  const tag = (data.tag && typeof data.tag === "string")
    ? data.tag.trim().slice(0, 100)
    : (data.type ? `campussphere-${data.type}` : "campussphere-notification");

  // Enforce same-origin relative paths to prevent open-redirect vulnerabilities
  let targetUrl = "/";
  if (data.url && typeof data.url === "string") {
    const raw = data.url.trim();
    if (raw.startsWith("/") && !raw.startsWith("//") && !raw.includes("javascript:") && !raw.includes("data:")) {
      targetUrl = raw;
    }
  }

  const options = {
    body: body,
    icon: "/CampusSpheree.png",
    badge: "/CampusSpheree.png",
    tag: tag,
    renotify: true,
    requireInteraction: data.type === "faculty_approval",
    data: {
      url: targetUrl,
      type: data.type || "general",
      eventId: data.eventId || "",
      timestamp: Date.now()
    }
  };

  event.waitUntil(
    self.registration.showNotification(title, options)
  );
});

self.addEventListener("notificationclick", (event) => {
  event.notification.close();

  let targetUrl = "/";
  if (event.notification.data && event.notification.data.url) {
    const raw = event.notification.data.url;
    if (typeof raw === "string" && raw.startsWith("/") && !raw.startsWith("//") && !raw.includes("javascript:") && !raw.includes("data:")) {
      targetUrl = raw;
    }
  }

  event.waitUntil(
    self.clients.matchAll({ type: "window", includeUncontrolled: true }).then((clientList) => {
      // 1. If an existing CampusSphere window is open on this origin, navigate and focus it
      for (const client of clientList) {
        if ("focus" in client && client.url && client.url.startsWith(self.location.origin)) {
          if (targetUrl !== "/" && "navigate" in client) {
            return client.navigate(targetUrl).then((navClient) => (navClient || client).focus());
          }
          return client.focus();
        }
      }
      // 2. Otherwise open a new window
      if (self.clients.openWindow) {
        return self.clients.openWindow(targetUrl);
      }
    })
  );
});
