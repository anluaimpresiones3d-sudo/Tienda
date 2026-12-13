// Permite instalar el panel como app en el celular. No guarda datos: siempre va a internet.
self.addEventListener('install', function () { self.skipWaiting(); });
self.addEventListener('activate', function (e) { e.waitUntil(self.clients.claim()); });
self.addEventListener('fetch', function () { /* la red responde normalmente */ });
