// Attendre la fin de l’ancien service worker pour éviter qu’il ne recrée le cache.
self.addEventListener("activate", (event) => {
  event.waitUntil(caches.delete("supabase-api-cache"));
});
