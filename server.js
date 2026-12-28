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
const MAX_PER_ROOM = 15;

// if a room is full, the next players go to a copy of it
function findRoom(name) {
  const count = r => [...wss.clients].filter(c => c.room === r).length;
  let room = name, i = 2;
  while (count(room) >= MAX_PER_ROOM) room = name + '#' + i++;
  return room;
}

// keep only the fields the game uses
function clean(d) {
  const num = v => (Number.isFinite(v) ? v : 0);
  const out = { on: d.on === true, n: typeof d.n === 'string' ? d.n.slice(0, 16) : '' };
  for (const k of ['x', 'z', 'r', 'a', 'h', 'k', 's', 'c']) out[k] = num(d[k]);
  return out;
}

wss.on('connection', (ws, req) => {
  ws.room = findRoom((new URL(req.url, 'http://x').searchParams.get('room') || 'main').slice(0, 40));
  ws.id = String(nextId++);
  ws.presence = null;
  ws.on('message', data => {
    try {
      const d = JSON.parse(data);
      if (d && typeof d === 'object') ws.presence = clean(d);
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
