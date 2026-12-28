const http = require('http');
const fs = require('fs');
const path = require('path');
const { WebSocketServer } = require('ws');

const page = path.join(__dirname, 'index.html');
const server = http.createServer((req, res) => {
  const url = req.url.split('?')[0];
  if (url !== '/' && url !== '/index.html') { res.writeHead(404); return res.end('Not found'); }
  res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
  fs.createReadStream(page).pipe(res);
});

const wss = new WebSocketServer({ server, maxPayload: 1024 });
let nextId = 1;

wss.on('connection', (ws, req) => {
  ws.room = (new URL(req.url, 'http://x').searchParams.get('room') || 'main').slice(0, 40);
  ws.id = String(nextId++);
  ws.presence = null;
  ws.on('message', data => {
    try {
      const d = JSON.parse(data);
      if (d && typeof d === 'object') ws.presence = d;
    } catch {}
  });
  ws.on('error', () => {});
});

// every 100ms send each player the others in the same room
setInterval(() => {
  const rooms = new Map();
  for (const c of wss.clients) {
    if (!rooms.has(c.room)) rooms.set(c.room, []);
    rooms.get(c.room).push(c);
  }
  for (const players of rooms.values()) {
    for (const me of players) {
      if (me.readyState !== 1) continue;
      me.send(JSON.stringify(players
        .filter(p => p !== me && p.presence)
        .map(p => ({ peer: p.id, presence: p.presence }))));
    }
  }
}, 100);

server.listen(process.env.PORT || 3000, () => console.log('Server running'));
