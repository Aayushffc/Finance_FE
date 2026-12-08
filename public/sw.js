// Self-unregister any stale service worker previously registered on this local origin.
self.addEventListener("install", () => {
  self.skipWaiting();
});

self.addEventListener("activate", () => {
  void self.registration.unregister();
});
