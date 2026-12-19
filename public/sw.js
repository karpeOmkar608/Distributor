const offlinePage = `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <meta name="theme-color" content="#faf9ff">
  <title>Supplyline · Offline</title>
  <style>
    body{margin:0;padding:24px;min-height:calc(100vh - 48px);display:grid;place-items:center;background:#faf9ff;color:#211738;font:16px system-ui,sans-serif}
    main{width:min(100%,24rem)}
    h1{font-size:1.8rem;margin:8px 0}
    p{color:#655a76;line-height:1.5}
    a{display:inline-flex;align-items:center;min-height:44px;margin-top:8px;padding:0 16px;border-radius:12px;background:#5c37ce;color:white;font-weight:650;text-decoration:none}
  </style>
</head>
<body><main><strong>Supplyline</strong><h1>You’re offline</h1>
  <p>Connect to the internet to open your account and place orders.</p><a href="/">Try again</a>
</main></body>
</html>`;

self.addEventListener('install', event=>{
  event.waitUntil(self.skipWaiting());
});

self.addEventListener('activate', event=>{
  event.waitUntil(self.clients.claim());
});

self.addEventListener('fetch', event=>{
  const { request } = event;
  if(request.method!=='GET' || request.mode!=='navigate' || new URL(request.url).origin!==self.location.origin) return;

  // Only supply the generic reconnect page on network failure. Keep account pages and mutations online.
  event.respondWith(fetch(request).catch(()=>new Response(offlinePage,{
    status:503,
    headers:{'Content-Type':'text/html; charset=utf-8','Cache-Control':'no-store'},
  })));
});
