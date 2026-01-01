// Backend URL (Render)
const API_BASE = "https://trdiscord-v2-github-io-3.onrende.cm";
const socket = io(API_BASE, { transports: ["websocket"] });

let session = { currentUser: null };
let ui = { currentServer: null, currentTextChannel: null };

async function parseJsonSafe(r) { try { return await r.json(); } catch { return {}; } }

// ---------------- Auth ----------------
async function register() {
  const u = document.getElementById("username").value.trim();
  const p = document.getElementById("password").value.trim();
  const res = document.getElementById("authResult");
  if (!u || !p) { res.textContent = "⚠️ Kullanıcı adı ve şifre boş olamaz"; return; }

  try {
    const r = await fetch(`${API_BASE}/register`, {
      method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ username: u, password: p })
    });
    const data = await parseJsonSafe(r);
    if (r.status === 200 && data.success) {
      session.currentUser = data.user;
      res.textContent = "✅ Kayıt başarılı!";
      openApp(data.user);
    } else {
      res.textContent = "⚠️ " + (data.error || "Kayıt başarısız");
    }
  } catch (e) { res.textContent = "⚠️ " + e.message; }
}

async function login() {
  const u = document.getElementById("username").value.trim();
  const p = document.getElementById("password").value.trim();
  const res = document.getElementById("authResult");
  if (!u || !p) { res.textContent = "⚠️ Kullanıcı adı ve şifre boş olamaz"; return; }

  try {
    const r = await fetch(`${API_BASE}/login`, {
      method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ username: u, password: p })
    });
    const data = await parseJsonSafe(r);

    if (r.status === 200 && data.success) {
      session.currentUser = data.user;
      res.textContent = "✅ Giriş başarılı!";
      openApp(data.user);
    } else {
      res.textContent = "⚠️ " + (data.error || "Hatalı giriş");
    }
  } catch (e) { res.textContent = "⚠️ " + e.message; }
}

async function logout() {
  try {
    const r = await fetch(`${API_BASE}/logout`, { method: "POST" });
    const data = await parseJsonSafe(r);
    if (data.success) {
      session.currentUser = null;
      document.getElementById("authSection").classList.remove("hidden");
      document.getElementById("app").classList.add("hidden");
      document.getElementById("authResult").innerText = "Çıkış yapıldı!";
      closeSettings();
    }
  } catch (e) { document.getElementById("authResult").innerText = "⚠️ " + e.message; }
}

// ---------------- Arkadaşlar ----------------
async function loadFriends(user) {
  try {
    const r = await fetch(`${API_BASE}/friends/${user}`);
    const data = await parseJsonSafe(r);
    const list = document.getElementById("friendsList");
    if (!list) return;
    list.innerHTML = "";

    (data.friends || []).forEach(f => {
      const li = document.createElement("li");
      li.textContent = f;
      list.appendChild(li);
    });

    (data.requests || []).forEach(req => {
      const li = document.createElement("li");
      li.textContent = `İstek: ${req.from} → sana`;
      list.appendChild(li);
    });

    (data.sent || []).forEach(req => {
      const li = document.createElement("li");
      li.textContent = `Sen → ${req.to} (beklemede)`;
      list.appendChild(li);
    });

  } catch (e) { console.error("Arkadaşlar yüklenemedi:", e); }
}

async function addFriend() {
  const friendName = document.getElementById("newFriend")?.value.trim();
  if (!friendName) return;
  try {
    const r = await fetch(`${API_BASE}/friends/add`, {
      method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ from: session.currentUser, to: friendName })
    });
    const data = await parseJsonSafe(r);
    if (data.success) { alert("✅ Arkadaş isteği gönderildi!"); loadFriends(session.currentUser); }
    else { alert("⚠️ " + (data.error || "Arkadaş eklenemedi")); }
  } catch (e) { console.error("Arkadaş ekleme hatası:", e); }
}

// ---------------- Sunucular ----------------
async function loadServers() {
  try {
    const r = await fetch(`${API_BASE}/servers`);
    const data = await parseJsonSafe(r);
    const list = document.getElementById("serversList");
    if (!list) return;
    list.innerHTML = "";
    (data || []).forEach(srv => {
      const li = document.createElement("li");
      li.textContent = `${srv.name} (Owner: ${srv.owner})`;
      li.onclick = () => openServer(srv);
      list.appendChild(li);
    });
  } catch (e) { console.error("Sunucular yüklenemedi:", e); }
}

async function createServer() {
  const serverName = document.getElementById("newServer").value.trim();
  if (!serverName) return;
  try {
    const r = await fetch(`${API_BASE}/servers/create`, {
      method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ name: serverName, owner: session.currentUser })
    });
    const data = await parseJsonSafe(r);
    if (data.success) {
      alert("✅ Sunucu oluşturuldu!");
      loadServers();
      document.getElementById("channelsSection").classList.remove("hidden");
      if (data.server) {
        ui.currentServer = data.server;
        document.getElementById("currentServerLabel").textContent = `Sunucu: ${data.server.name}`;
      }
    } else { alert("⚠️ " + (data.error || "Sunucu oluşturulamadı")); }
  } catch (e) { console.error("Sunucu oluşturma hatası:", e); }
}

// ---------------- Kanallar ----------------
async function loadChannels(server) {
  try {
    const r = await fetch(`${API_BASE}/servers/${server.id}/channels`);
    const data = await parseJsonSafe(r);
    const list = document.getElementById("channelsList");
    if (!list) return;
    list.innerHTML = "";
    (data || []).forEach(ch => {
      const li = document.createElement("li");
      li.textContent = ch;
      li.onclick = () => openChannel({ name: ch });
      list.appendChild(li);
    });
    document.getElementById("channelsSection").classList.remove("hidden");
    document.getElementById("currentServerLabel").textContent = `Sunucu: ${server.name}`;
  } catch (e) { console.error("Kanallar yüklenemedi:", e); }
}

async function createChannel() {
  const channelName = document.getElementById("newChannel").value.trim();
  if (!channelName || !ui.currentServer) return;
  try {
    const r = await fetch(`${API_BASE}/servers/${ui.currentServer.id}/channels/create`, {
      method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ name: channelName })
    });
    const data = await parseJsonSafe(r);
    if (data.success) {
      alert("✅ Kanal oluşturuldu!");
      loadChannels(ui.currentServer);
      document.getElementById("chatSection").classList.remove("hidden");
      document.getElementById("currentChannelLabel").textContent = `Kanal: ${channelName}`;
    } else { alert("⚠️ " + (data.error || "Kanal oluşturulamadı")); }
  } catch (e) { console.error("Kanal oluşturma hatası:", e); }
}

function openChannel(channel) {
  ui.currentTextChannel = channel;
  document.getElementById("chatSection").classList.remove("hidden");
  document.getElementById("currentChannelLabel").textContent = `Kanal: ${channel.name}`;
  const msgBox = document.getElementById("messages");
  if (msgBox) msgBox.innerHTML = "";
}

// ---------------- App açılışı ----------------
function openApp(user) {
  document.getElementById("authSection").classList.add("hidden");
  document.getElementById("app").classList.remove("hidden");
  document.getElementById("profileNick").textContent = user;
  document.getElementById("settingsStatus").value = document.getElementById("statusSelect").value;
  loadFriends(user);
  loadServers();
}

// ---------------- Sunucu açma ----------------
// ---------------- Sunucu açma ----------------
function openServer(server) {
  ui.currentServer = server;
  loadChannels(server);

  socket.emit("joinServer", {
    serverId: server.id,
    username: session.currentUser
  });

  console.log(`${session.currentUser} sunucuya katıldı: ${server.name}`);
}

// ---------------- Sohbet ----------------
function sendMessage() {
  const input = document.getElementById("messageInput");
  const content = input.value.trim();
  if (!content || !session.currentUser) return;

  socket.emit("message", {
    user: session.currentUser,
    text: content,
    server: ui.currentServer ? ui.currentServer.id : null,
    channel: ui.currentTextChannel ? ui.currentTextChannel.name : null
  });

  // Mesajı ekranda göster
  const messagesDiv = document.getElementById("messages");
  if (messagesDiv) {
    const p = document.createElement("p");
    p.textContent = `${session.currentUser}: ${content}`;
    messagesDiv.appendChild(p);
    messagesDiv.scrollTop = messagesDiv.scrollHeight;
  }

  input.value = "";
}

// Sunucudan gelen mesajları dinle
socket.on("message", (data) => {
  const messagesDiv = document.getElementById("messages");
  if (messagesDiv) {
    const p = document.createElement("p");
    p.textContent = `${data.user}: ${data.text}`;
    messagesDiv.appendChild(p);
    messagesDiv.scrollTop = messagesDiv.scrollHeight;
  }
});

// ---------------- Ayarlar ----------------
function openSettings() {
  document.getElementById("settingsSection").classList.remove("hidden");
  document.getElementById("settingsStatus").value = document.getElementById("statusSelect").value;
}

function closeSettings() {
  document.getElementById("settingsSection").classList.add("hidden");
}

function changeStatus() {
  const status = document.getElementById("statusSelect").value;
  // sadece UI güncelleniyor
}

function applySettingsStatus() {
  const status = document.getElementById("settingsStatus").value;
  document.getElementById("statusSelect").value = status;
  closeSettings();
}
