// Segui's service worker (public/segui/index.html registers it with scope /segui; it is
// at the root because a worker cannot control a page above its own folder). Two jobs:
// the app opens from the phone's own copy, and the day's notification is shown.
const CACHE = "segui-v2";
const PAGE = "/segui";

async function refresh() {
  const response = await fetch(PAGE, { cache: "no-store" });
  if (response.ok && !response.redirected) await (await caches.open(CACHE)).put(PAGE, response.clone());
  return response;
}

self.addEventListener("install", (event) => event.waitUntil(refresh().then(() => self.skipWaiting())));
self.addEventListener("activate", (event) => event.waitUntil((async () => {
  for (const key of await caches.keys()) if (key.startsWith("segui-") && key !== CACHE) await caches.delete(key);
  await self.clients.claim();
})()));

// The page is one file with nothing private in it: the copy opens at once, and the newer
// one, fetched meanwhile, is there the next time. Everything else goes to the network.
self.addEventListener("fetch", (event) => {
  const url = new URL(event.request.url);
  if (event.request.mode !== "navigate" || url.origin !== self.location.origin || url.pathname !== PAGE) return;
  const copy = caches.match(PAGE);
  const old = copy.then((page) => page?.clone().text());
  const fresh = copy.then(refresh);
  event.waitUntil((async () => {
    const before = await old;
    const now = await (await fresh).clone().text();
    if (before === undefined || before === now) return;
    for (const client of await self.clients.matchAll({ type: "window" })) client.postMessage("new-page");
  })().catch(() => undefined));
  event.respondWith(copy.then((page) => page ?? fresh));
});

self.addEventListener("push", (event) => {
  let message = {};
  try { message = event.data.json(); } catch { /* shown with the words below */ }
  event.waitUntil((async () => {
    // Always shown: iOS withdraws the permission of an app that gets a push and is silent.
    await self.registration.showNotification(message.title || "Segui", {
      body: message.body || "C'è la lista di oggi.", tag: "segui", icon: "/segui/icon-192.png",
    });
    if (message.left) await self.navigator.setAppBadge?.(message.left)?.catch(() => undefined);
  })());
});

self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  event.waitUntil((async () => {
    const windows = await self.clients.matchAll({ type: "window", includeUncontrolled: true });
    const open = windows.find((client) => new URL(client.url).pathname === PAGE);
    return open ? open.focus() : self.clients.openWindow(PAGE);
  })());
});
