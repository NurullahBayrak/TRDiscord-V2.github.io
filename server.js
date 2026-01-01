const express = require('express');
const http = require('http');
const { Server } = require('socket.io');
const cors = require('cors');
const { exec } = require('child_process');

const app = express();
app.use(cors({ origin: "http://localhost:3000", credentials: true }));
app.use(express.json());
app.use(express.static('public'));

const server = http.createServer(app);
const io = new Server(server, { cors: { origin: "*" } });

let users = {};
let friendRequests = {};
let servers = {};
let messages = {};

// ---------------- Kayıt ----------------
app.post('/register', (req, res) => {
  const { username, password } = req.body || {};
  if (!username || !password) {
    return res.status(400).json({ success: false, error: "Eksik alan" });
  }
  if (users[username]) {
    return res.status(409).json({ success: false, error: "Kullanıcı var" });
  }
  users[username] = { password, friends: [] };
  return res.status(200).json({ success: true, user: username });
});

// ---------------- Giriş ----------------
app.post('/login', (req, res) => {
  const { username, password } = req.body || {};
  if (!username || !password) {
    return res.status(400).json({ success: false, error: "Eksik alan" });
  }

  const user = users[username];
  if (!user) {
    return res.status(401).json({ success: false, error: "Kullanıcı bulunamadı" });
  }

  if (user.password !== password) {
    return res.status(401).json({ success: false, error: "Şifre hatalı" });
  }

  return res.status(200).json({ success: true, user: username });
});

// ---------------- Çıkış ----------------
app.post('/logout', (req, res) => {
  res.json({ success: true });
});

// ---------------- Arkadaş isteği ----------------
app.post('/friends/add', (req, res) => {
  const { from, to } = req.body;
  if (!users[to]) {
    return res.status(404).json({ success: false, error: "Kullanıcı bulunamadı" });
  }
  const id = 'req_' + Math.random().toString(36).slice(2, 10);
  friendRequests[id] = { id, from, to, status: 'pending' };
  res.json({ success: true });
});

// ---------------- Arkadaş listesi ----------------
app.get('/friends/:user', (req, res) => {
  const user = req.params.user;
  const requests = Object.values(friendRequests).filter(r => r.to === user && r.status === 'pending');
  const sent = Object.values(friendRequests).filter(r => r.from === user && r.status === 'pending');
  const friends = users[user]?.friends || [];
  res.json({ requests, sent, friends });
});

// ---------------- Sunucu oluşturma ----------------
app.post('/servers/create', (req, res) => {
  const { name, owner } = req.body;
  if (!name || !owner) return res.status(400).json({ success: false, error: "Eksik alan" });

  const id = 'srv_' + Math.random().toString(36).slice(2, 10);
  servers[id] = { id, name, owner, members: [owner], channels: ['genel'] };
  messages[id] = { genel: [] };
  res.json({ success: true, server: servers[id] });
});

// ---------------- Sunucu listesi ----------------
app.get('/servers', (req, res) => {
  res.json(Object.values(servers));
});

// ---------------- Kanal ekleme ----------------
app.post('/servers/:id/channels/create', (req, res) => {
  const { id } = req.params;
  const { name } = req.body;
  if (!servers[id]) return res.status(404).json({ success: false, error: "Sunucu yok" });
  if (servers[id].channels.includes(name)) {
    return res.status(409).json({ success: false, error: "Kanal zaten var" });
  }
  servers[id].channels.push(name);
  if (!messages[id]) messages[id] = {};
  messages[id][name] = [];
  res.json({ success: true, channels: servers[id].channels });
});

// ---------------- Socket.io ----------------
io.on('connection', (socket) => {
  console.log('Bir kullanıcı bağlandı');

  socket.on('joinServer', ({ serverId, username }) => {
    socket.join(serverId);
    console.log(`${username} sunucuya katıldı: ${serverId}`);
  });

  socket.on('message', ({ server, channel, user, text }) => {
    const msg = { user, text, time: Date.now() };
    if (!messages[server]) messages[server] = {};
    if (!messages[server][channel]) messages[server][channel] = [];
    messages[server][channel].push(msg);
    io.to(server).emit('message', msg);
  });

  socket.on('disconnect', () => {
    console.log('Bir kullanıcı ayrıldı');
  });
});

server.listen(3000, () => {
  console.log('Backend çalışıyor: http://localhost:3000');
  exec('start http://localhost:3000');
});
