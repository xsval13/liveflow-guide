// LiveFlow Remote: phone remote for LiveFlow TV.
// GET /    the phone page (remote/index.html from the liveflow-guide repo at commit PAGE_REV).
// GET /ws  WebSocket into one Durable Object "room". TVs and phones authenticate with the same
//          token as LiveFlow Manager (sha256 of "LiveFlow auth " + private key); this Worker only
//          keeps its SHA-256 (AUTH_DIGEST). Messages are relayed, nothing is stored.

const HEADERS = {
  'Content-Type': 'text/html; charset=utf-8',
  'Cache-Control': 'no-store',
  'X-Content-Type-Options': 'nosniff',
  'Referrer-Policy': 'no-referrer',
  'X-Frame-Options': 'DENY',
  'Content-Security-Policy': "default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; img-src https: data:; connect-src 'self'; manifest-src 'self'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'"
};
const MANIFEST = JSON.stringify({ name: 'LiveFlow Remote', short_name: 'LiveFlow', start_url: '/', display: 'standalone', background_color: '#f4f6fa', theme_color: '#f4f6fa', icons: [{ src: 'data:image/svg+xml,' + encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 96 96"><rect width="96" height="96" rx="22" fill="#1b6fe0"/><path d="M36 28v40l32-20z" fill="#fff"/></svg>'), sizes: '96x96', type: 'image/svg+xml' }] });

export default {
  async fetch(req, env) {
    const url = new URL(req.url);
    if (url.pathname === '/ws') {
      if (req.headers.get('Upgrade') !== 'websocket') return new Response('Expected WebSocket', { status: 426 });
      const room = env.ROOM.get(env.ROOM.idFromName('home'));
      return room.fetch(req);
    }
    if (req.method !== 'GET' && req.method !== 'HEAD') return new Response(null, { status: 405 });
    if (url.pathname === '/' || url.pathname === '/index.html') {
      if (!/^[a-f0-9]{40}$/.test(env.PAGE_REV || '')) return new Response('Not configured', { status: 503 });
      const r = await fetch('https://raw.githubusercontent.com/xsval13/liveflow-guide/' + env.PAGE_REV + '/remote/index.html', { cf: { cacheEverything: true, cacheTtlByStatus: { '200-299': 86400, '400-599': 0 } } });
      if (!r.ok) return new Response('Page unavailable', { status: 502 });
      return new Response(req.method === 'HEAD' ? null : r.body, { headers: HEADERS });
    }
    if (url.pathname === '/manifest.json') return new Response(MANIFEST, { headers: { 'Content-Type': 'application/manifest+json', 'Cache-Control': 'max-age=3600' } });
    return new Response('Not found', { status: 404 });
  }
};

async function sha(text) {
  const d = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text));
  return Array.from(new Uint8Array(d), b => b.toString(16).padStart(2, '0')).join('');
}
const clean = (s, n) => String(s || '').replace(/[^\w .,:()+\-·]/g, '').slice(0, n || 40);
const MAX = 900000;

export class Room {
  constructor(ctx, env) {
    this.ctx = ctx; this.env = env;
    this.states = new Map();
    ctx.setWebSocketAutoResponse(new WebSocketRequestResponsePair('{"t":"ping"}', '{"t":"pong"}'));
  }
  async fetch(req) {
    const pair = new WebSocketPair();
    this.ctx.acceptWebSocket(pair[1]);
    pair[1].serializeAttachment({ ok: false, at: Date.now() });
    return new Response(null, { status: 101, webSocket: pair[0] });
  }
  sockets(role) {
    return this.ctx.getWebSockets().filter(w => { if (w.readyState !== 1) return false; const a = w.deserializeAttachment(); return a && a.ok && (!role || a.role === role); });
  }
  send(ws, obj) { try { ws.send(typeof obj === 'string' ? obj : JSON.stringify(obj)); } catch (e) {} }
  tvList() {
    return this.sockets('tv').map(w => { const a = w.deserializeAttachment(); return { id: a.id, name: a.name, state: this.states.get(a.id) || null }; });
  }
  announce() { const msg = JSON.stringify({ t: 'tvs', list: this.tvList() }); this.sockets('remote').forEach(w => this.send(w, msg)); }

  async webSocketMessage(ws, data) {
    if (typeof data !== 'string' || data.length > MAX) return ws.close(1009, 'too big');
    let m; try { m = JSON.parse(data); } catch (e) { return ws.close(1003, 'bad message'); }
    let a = ws.deserializeAttachment() || {};
    if (!a.ok) {
      if (m.t !== 'auth' || typeof m.token !== 'string' || !/^[a-f0-9]{64}$/.test(m.token) || !this.env.AUTH_DIGEST || await sha(m.token) !== this.env.AUTH_DIGEST) return ws.close(4001, 'not paired');
      const tv = m.role === 'tv';
      a = { ok: true, role: tv ? 'tv' : 'remote', id: tv ? clean(m.id, 24) || 'tv' : crypto.randomUUID().slice(0, 8), name: clean(m.name, 40) || (tv ? 'TV' : 'Phone') };
      if (tv) this.sockets('tv').forEach(w => { if (w !== ws && w.deserializeAttachment().id === a.id) try { w.close(4002, 'replaced'); } catch (e) {} });
      ws.serializeAttachment(a);
      this.send(ws, { t: 'ok', id: a.id, role: a.role });
      if (tv) this.announce();
      else {
        this.send(ws, { t: 'tvs', list: this.tvList() });
        this.sockets('tv').forEach(w => this.send(w, { t: 'cmd', from: a.id, msg: { c: 'state' } }));
      }
      return;
    }
    if (a.role === 'tv') {
      if (m.t === 'state' && m.state && typeof m.state === 'object') {
        this.states.set(a.id, m.state);
        const msg = JSON.stringify({ t: 'state', from: a.id, state: m.state });
        this.sockets('remote').forEach(w => this.send(w, msg));
      } else if (m.t === 'reply' && typeof m.to === 'string') {
        const msg = JSON.stringify({ t: 'reply', from: a.id, msg: m.msg });
        this.sockets('remote').forEach(w => { if (w.deserializeAttachment().id === m.to) this.send(w, msg); });
      }
    } else if (m.t === 'to' && m.msg && typeof m.msg === 'object') {
      const msg = JSON.stringify({ t: 'cmd', from: a.id, msg: m.msg });
      this.sockets('tv').forEach(w => { if (!m.id || w.deserializeAttachment().id === m.id) this.send(w, msg); });
    }
  }
  async webSocketClose(ws) {
    const a = ws.deserializeAttachment();
    try { ws.close(); } catch (e) {}
    if (a && a.ok && a.role === 'tv') { if (!this.sockets('tv').some(w => w !== ws && w.deserializeAttachment().id === a.id)) this.states.delete(a.id); this.announce(); }
  }
  async webSocketError(ws) { return this.webSocketClose(ws); }
}
