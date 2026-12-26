// Shows the notifications of the price alerts. The browser keeps this file
// and starts it when one arrives, with the site open or closed. The messages
// come from src/server/push.ts, and their shape is Message in src/lib/alerts.ts.

self.addEventListener("push", (event) => {
  const { title, body, tag, url } = event.data.json();
  event.waitUntil(
    self.registration.showNotification(title, {
      body,
      tag,
      lang: "es-AR",
      icon: "/icon-192.png",
      badge: "/badge.png",
      data: { url },
    }),
  );
});

self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  event.waitUntil(show(event.notification.data.url));
});

/** Goes to the page if it is already open, or opens it. */
async function show(path) {
  const pages = await self.clients.matchAll({ type: "window", includeUncontrolled: true });
  const page = pages.find(({ url }) => new URL(url).pathname.replace(/\/$/, "") === path);
  return page ? page.focus() : self.clients.openWindow(path);
}
