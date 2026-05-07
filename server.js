const http = require('http');
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

const PORT = 3000;
const UPLOAD_DIR = path.join(__dirname, 'uploads');
const AVATARS_DIR = path.join(__dirname, 'avatars');
const VIDEOS_FILE = path.join(__dirname, 'videos.json');
const USERS_FILE = path.join(__dirname, 'users.json');
const SESSIONS_FILE = path.join(__dirname, 'sessions.json');
const COMMENTS_FILE = path.join(__dirname, 'comments.json');

// Admin username
const ADMIN_USERNAME = 'TaTaRaTaTas';

// Init dirs/files
[UPLOAD_DIR, AVATARS_DIR].forEach(d => { if (!fs.existsSync(d)) fs.mkdirSync(d, { recursive: true }); });
if (!fs.existsSync(VIDEOS_FILE)) fs.writeFileSync(VIDEOS_FILE, '[]');
if (!fs.existsSync(USERS_FILE)) fs.writeFileSync(USERS_FILE, '[]');
if (!fs.existsSync(SESSIONS_FILE)) fs.writeFileSync(SESSIONS_FILE, '{}');
if (!fs.existsSync(COMMENTS_FILE)) fs.writeFileSync(COMMENTS_FILE, '[]');

// ── DB helpers ──────────────────────────────────────────────
function readVideos() { try { return JSON.parse(fs.readFileSync(VIDEOS_FILE, 'utf8')); } catch { return []; } }
function writeVideos(d) { fs.writeFileSync(VIDEOS_FILE, JSON.stringify(d, null, 2)); }
function readUsers() { try { return JSON.parse(fs.readFileSync(USERS_FILE, 'utf8')); } catch { return []; } }
function writeUsers(d) { fs.writeFileSync(USERS_FILE, JSON.stringify(d, null, 2)); }
function readComments() { try { return JSON.parse(fs.readFileSync(COMMENTS_FILE, 'utf8')); } catch { return []; } }
function writeComments(d) { fs.writeFileSync(COMMENTS_FILE, JSON.stringify(d, null, 2)); }

// ── Crypto ──────────────────────────────────────────────────
function hashPassword(password) {
  return crypto.createHash('sha256').update(password + 'vibe_salt_2024').digest('hex');
}
function genToken() { return crypto.randomBytes(32).toString('hex'); }

// ── Sessions (file-persisted) ───────────────────────────────
function readSessions() { try { return JSON.parse(fs.readFileSync(SESSIONS_FILE, 'utf8')); } catch { return {}; } }
function writeSessions(d) { fs.writeFileSync(SESSIONS_FILE, JSON.stringify(d, null, 2)); }

function createSession(userId) {
  const token = genToken();
  const sessions = readSessions();
  sessions[token] = { userId, createdAt: Date.now() };
  writeSessions(sessions);
  return token;
}
function getSession(token) {
  if (!token) return null;
  const sessions = readSessions();
  if (!sessions[token]) return null;
  if (Date.now() - sessions[token].createdAt > 7 * 24 * 60 * 60 * 1000) {
    delete sessions[token];
    writeSessions(sessions);
    return null;
  }
  return sessions[token];
}
function getTokenFromReq(req) {
  const cookie = req.headers.cookie || '';
  const m = cookie.match(/session=([a-f0-9]+)/);
  return m ? m[1] : null;
}
function getUserFromReq(req) {
  const token = getTokenFromReq(req);
  const session = getSession(token);
  if (!session) return null;
  return readUsers().find(u => u.id === session.userId) || null;
}
function isAdmin(user) {
  return user && user.username.toLowerCase() === ADMIN_USERNAME.toLowerCase();
}

// ── Multipart parser ────────────────────────────────────────
function parseMultipart(body, boundary) {
  const parts = [];
  const boundaryBuf = Buffer.from('--' + boundary);
  let start = 0;
  while (start < body.length) {
    const boundaryIdx = body.indexOf(boundaryBuf, start);
    if (boundaryIdx === -1) break;
    const headerStart = boundaryIdx + boundaryBuf.length + 2;
    const headerEnd = body.indexOf(Buffer.from('\r\n\r\n'), headerStart);
    if (headerEnd === -1) break;
    const headers = body.slice(headerStart, headerEnd).toString();
    const dataStart = headerEnd + 4;
    const nextBoundary = body.indexOf(boundaryBuf, dataStart);
    const dataEnd = nextBoundary === -1 ? body.length : nextBoundary - 2;
    parts.push({ headers, data: body.slice(dataStart, dataEnd) });
    start = nextBoundary === -1 ? body.length : nextBoundary;
  }
  return parts;
}
function getFieldName(h) { const m = h.match(/name="([^"]+)"/); return m ? m[1] : null; }
function getFilename(h) { const m = h.match(/filename="([^"]+)"/); return m ? m[1] : null; }
function collectBody(req) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    req.on('data', c => chunks.push(c));
    req.on('end', () => resolve(Buffer.concat(chunks)));
    req.on('error', reject);
  });
}
function json(res, data, status = 200) {
  res.writeHead(status, { 'Content-Type': 'application/json' });
  res.end(JSON.stringify(data));
}
function safeUser(u) {
  return {
    id: u.id,
    username: u.username,
    displayName: u.displayName,
    avatar: u.avatar,
    bio: u.bio,
    createdAt: u.createdAt,
    isAdmin: isAdmin(u)
  };
}

// ── Server ──────────────────────────────────────────────────
const server = http.createServer(async (req, res) => {
  const url = new URL(req.url, `http://localhost:${PORT}`);
  const pathname = url.pathname;

  const origin = req.headers.origin || 'http://localhost:5500';
  res.setHeader('Access-Control-Allow-Origin', origin);
  res.setHeader('Access-Control-Allow-Credentials', 'true');
  res.setHeader('Access-Control-Allow-Methods', 'GET, POST, PUT, DELETE, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type');
  if (req.method === 'OPTIONS') { res.writeHead(204); return res.end(); }

  // ── Frontend ──
  if (pathname === '/' || pathname === '/index.html') {
    const html = fs.readFileSync(path.join(__dirname, 'public', 'index.html'));
    res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
    return res.end(html);
  }

  // ── Static files (css/, js/, images/) ──
  if (pathname.startsWith('/css/') || pathname.startsWith('/js/') || pathname.startsWith('/images/')) {
    const filePath = path.join(__dirname, 'public', pathname);
    if (!fs.existsSync(filePath)) { res.writeHead(404); return res.end('Not found'); }
    const ext = path.extname(filePath);
    const mimeMap = { '.css':'text/css', '.js':'application/javascript', '.svg':'image/svg+xml', '.png':'image/png', '.jpg':'image/jpeg', '.jpeg':'image/jpeg', '.gif':'image/gif', '.webp':'image/webp', '.ico':'image/x-icon' };
    const mime = mimeMap[ext] || 'application/octet-stream';
    res.writeHead(200, { 'Content-Type': mime + '; charset=utf-8' });
    return res.end(fs.readFileSync(filePath));
  }

  // ── Video stream ──
  if (pathname.startsWith('/uploads/')) {
    const filename = decodeURIComponent(pathname.slice('/uploads/'.length));
    const filePath = path.join(UPLOAD_DIR, filename);
    if (!fs.existsSync(filePath)) { res.writeHead(404); return res.end('Not found'); }
    const stat = fs.statSync(filePath);
    const total = stat.size;
    const ext = path.extname(filename).toLowerCase();
    const mimeMap = { '.mp4': 'video/mp4', '.webm': 'video/webm', '.mov': 'video/quicktime', '.mkv': 'video/x-matroska', '.avi': 'video/x-msvideo' };
    const mime = mimeMap[ext] || 'video/mp4';
    const range = req.headers.range;
    if (range) {
      const [s, e] = range.replace(/bytes=/, '').split('-');
      const start = parseInt(s, 10);
      const end = e ? parseInt(e, 10) : Math.min(start + 1024 * 1024, total - 1);
      res.writeHead(206, { 'Content-Range': `bytes ${start}-${end}/${total}`, 'Accept-Ranges': 'bytes', 'Content-Length': end - start + 1, 'Content-Type': mime });
      return fs.createReadStream(filePath, { start, end }).pipe(res);
    }
    res.writeHead(200, { 'Content-Length': total, 'Content-Type': mime, 'Accept-Ranges': 'bytes' });
    return fs.createReadStream(filePath).pipe(res);
  }

  // ── Avatars ──
  if (pathname.startsWith('/avatars/')) {
    const filename = decodeURIComponent(pathname.slice('/avatars/'.length));
    const filePath = path.join(AVATARS_DIR, filename);
    if (!fs.existsSync(filePath)) { res.writeHead(404); return res.end(); }
    const ext = path.extname(filename).toLowerCase();
    const mime = ext === '.png' ? 'image/png' : ext === '.gif' ? 'image/gif' : 'image/jpeg';
    res.writeHead(200, { 'Content-Type': mime });
    return fs.createReadStream(filePath).pipe(res);
  }

  // ══════════════════════════════════════════
  // AUTH
  // ══════════════════════════════════════════

  // POST /api/auth/register
  if (pathname === '/api/auth/register' && req.method === 'POST') {
    const body = await collectBody(req);
    const { username, password, displayName } = JSON.parse(body.toString());
    if (!username || !password) return json(res, { error: 'Заповни всі поля' }, 400);
    if (username.length < 3) return json(res, { error: 'Логін мінімум 3 символи' }, 400);
    if (username.includes(' ')) return json(res, { error: 'Логін не може містити пробіли' }, 400);
    if (password.length < 6) return json(res, { error: 'Пароль мінімум 6 символів' }, 400);
    const users = readUsers();
    if (users.find(u => u.username.toLowerCase() === username.toLowerCase()))
      return json(res, { error: 'Такий користувач вже існує' }, 400);
    const nextId = (users.length + 1).toString();
    const user = {
      id: nextId,
      username: username.trim(),
      displayName: (displayName || username).trim(),
      passwordHash: hashPassword(password),
      avatar: null, bio: '',
      createdAt: new Date().toISOString(),
    };
    users.push(user);
    writeUsers(users);
    const token = createSession(user.id);
    res.setHeader('Set-Cookie', `session=${token}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${7 * 24 * 3600}`);
    return json(res, { ok: true, user: safeUser(user) });
  }

  // POST /api/auth/login
  if (pathname === '/api/auth/login' && req.method === 'POST') {
    const body = await collectBody(req);
    const { username, password } = JSON.parse(body.toString());
    const users = readUsers();
    const user = users.find(u => u.username.toLowerCase() === username.toLowerCase());
    if (!user || user.passwordHash !== hashPassword(password))
      return json(res, { error: 'Невірний логін або пароль' }, 401);
    const token = createSession(user.id);
    res.setHeader('Set-Cookie', `session=${token}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${7 * 24 * 3600}`);
    return json(res, { ok: true, user: safeUser(user) });
  }

  // POST /api/auth/logout
  if (pathname === '/api/auth/logout' && req.method === 'POST') {
    const token = getTokenFromReq(req);
    if (token) {
      const sessions = readSessions();
      delete sessions[token];
      writeSessions(sessions);
    }
    res.setHeader('Set-Cookie', 'session=; Path=/; Max-Age=0');
    return json(res, { ok: true });
  }

  // GET /api/auth/me
  if (pathname === '/api/auth/me' && req.method === 'GET') {
    const user = getUserFromReq(req);
    return json(res, { user: user ? safeUser(user) : null });
  }

  // PUT /api/auth/profile
  if (pathname === '/api/auth/profile' && req.method === 'PUT') {
    const user = getUserFromReq(req);
    if (!user) return json(res, { error: 'Не авторизований' }, 401);
    const body = await collectBody(req);
    const { displayName, bio } = JSON.parse(body.toString());
    const users = readUsers();
    const u = users.find(x => x.id === user.id);
    if (displayName !== undefined) u.displayName = displayName.trim().slice(0, 50);
    if (bio !== undefined) u.bio = bio.trim().slice(0, 300);
    writeUsers(users);
    return json(res, { ok: true, user: safeUser(u) });
  }

  // POST /api/auth/avatar
  if (pathname === '/api/auth/avatar' && req.method === 'POST') {
    const user = getUserFromReq(req);
    if (!user) return json(res, { error: 'Не авторизований' }, 401);
    const ct = req.headers['content-type'] || '';
    const bm = ct.match(/boundary=(.+)/);
    if (!bm) return json(res, { error: 'Bad request' }, 400);
    const body = await collectBody(req);
    const parts = parseMultipart(body, bm[1]);
    let imgData = null, imgExt = '.jpg';
    for (const part of parts) {
      const fn = getFilename(part.headers);
      if (fn) { imgData = part.data; imgExt = path.extname(fn) || '.jpg'; }
    }
    if (!imgData) return json(res, { error: 'Немає файлу' }, 400);
    const avatarFilename = user.id + imgExt;
    fs.writeFileSync(path.join(AVATARS_DIR, avatarFilename), imgData);
    const users = readUsers();
    const u = users.find(x => x.id === user.id);
    u.avatar = '/avatars/' + avatarFilename;
    writeUsers(users);
    return json(res, { ok: true, avatar: u.avatar });
  }

  // ══════════════════════════════════════════
  // VIDEOS
  // ══════════════════════════════════════════

  // GET /api/videos
  if (pathname === '/api/videos' && req.method === 'GET') {
    const videos = readVideos();
    const users = readUsers();
    const userId = url.searchParams.get('userId');
    let list = userId ? videos.filter(v => v.userId === userId) : videos;
    list = list.map(v => {
      const author = users.find(u => u.id === v.userId);
      return { ...v, author: author ? { id: author.id, displayName: author.displayName, avatar: author.avatar, isAdmin: isAdmin(author) } : null };
    });
    return json(res, list);
  }

  // POST /api/upload
  if (pathname === '/api/upload' && req.method === 'POST') {
    const user = getUserFromReq(req);
    if (!user) return json(res, { error: 'Увійди в акаунт, щоб завантажувати відео' }, 401);
    const ct = req.headers['content-type'] || '';
    const bm = ct.match(/boundary=(.+)/);
    if (!bm) return json(res, { error: 'No boundary' }, 400);
    const body = await collectBody(req);
    const parts = parseMultipart(body, bm[1]);
    let title = '', description = '', tag = '', fileData = null, originalFilename = '';
    for (const part of parts) {
      const name = getFieldName(part.headers);
      const filename = getFilename(part.headers);
      if (filename) { fileData = part.data; originalFilename = filename; }
      else if (name === 'title') title = part.data.toString().trim();
      else if (name === 'description') description = part.data.toString().trim();
      else if (name === 'tag') tag = part.data.toString().trim();
    }
    if (!fileData || !title) return json(res, { error: 'Missing file or title' }, 400);
    const ext = path.extname(originalFilename) || '.mp4';
    const id = Date.now().toString();
    const savedFilename = id + ext;
    fs.writeFileSync(path.join(UPLOAD_DIR, savedFilename), fileData);
    const stat = fs.statSync(path.join(UPLOAD_DIR, savedFilename));
    const video = { id, title, description, tag: tag || 'інше', filename: savedFilename, originalName: originalFilename, size: stat.size, date: new Date().toISOString(), views: 0, userId: user.id };
    const videos = readVideos();
    videos.unshift(video);
    writeVideos(videos);
    return json(res, { ...video, author: { id: user.id, displayName: user.displayName, avatar: user.avatar, isAdmin: isAdmin(user) } });
  }

  // DELETE /api/videos/:id
  if (pathname.startsWith('/api/videos/') && req.method === 'DELETE' && !pathname.includes('/view')) {
    const user = getUserFromReq(req);
    if (!user) return json(res, { error: 'Не авторизований' }, 401);
    const id = pathname.split('/').pop();
    const videos = readVideos();
    const idx = videos.findIndex(v => v.id === id);
    if (idx === -1) return json(res, { error: 'Not found' }, 404);
    // Allow delete if owner OR admin
    if (videos[idx].userId !== user.id && !isAdmin(user)) return json(res, { error: 'Немає доступу' }, 403);
    const filePath = path.join(UPLOAD_DIR, videos[idx].filename);
    if (fs.existsSync(filePath)) fs.unlinkSync(filePath);
    videos.splice(idx, 1);
    writeVideos(videos);
    return json(res, { ok: true });
  }

  // POST /api/videos/:id/view
  if (pathname.match(/^\/api\/videos\/\w+\/view$/) && req.method === 'POST') {
    const id = pathname.split('/')[3];
    const videos = readVideos();
    const video = videos.find(v => v.id === id);
    if (video) { video.views = (video.views || 0) + 1; writeVideos(videos); }
    return json(res, { ok: true });
  }

  // GET /api/videos/:id/likes
  if (pathname.match(/^\/api\/videos\/[\w]+\/likes$/) && req.method === 'GET') {
    const user = getUserFromReq(req);
    const id = pathname.split('/')[3];
    const videos = readVideos();
    const video = videos.find(v => v.id === id);
    if (!video) return json(res, { error: 'Not found' }, 404);
    const likes = video.likes ? video.likes.length : 0;
    const dislikes = video.dislikes ? video.dislikes.length : 0;
    const userLiked = !!(user && video.likes && video.likes.includes(user.id));
    const userDisliked = !!(user && video.dislikes && video.dislikes.includes(user.id));
    return json(res, { likes, dislikes, userLiked, userDisliked });
  }

  // POST /api/videos/:id/like
  if (pathname.match(/^\/api\/videos\/[\w]+\/like$/) && req.method === 'POST') {
    const user = getUserFromReq(req);
    if (!user) return json(res, { error: 'Не авторизований' }, 401);
    const id = pathname.split('/')[3];
    const videos = readVideos();
    const video = videos.find(v => v.id === id);
    if (!video) return json(res, { error: 'Not found' }, 404);
    if (!video.likes) video.likes = [];
    if (!video.dislikes) video.dislikes = [];
    const likedIdx = video.likes.indexOf(user.id);
    if (likedIdx !== -1) {
      video.likes.splice(likedIdx, 1);
    } else {
      video.likes.push(user.id);
      video.dislikes = video.dislikes.filter(id => id !== user.id);
    }
    writeVideos(videos);
    return json(res, { likes: video.likes.length, dislikes: video.dislikes.length, userLiked: video.likes.includes(user.id), userDisliked: video.dislikes.includes(user.id) });
  }

  // POST /api/videos/:id/dislike
  if (pathname.match(/^\/api\/videos\/[\w]+\/dislike$/) && req.method === 'POST') {
    const user = getUserFromReq(req);
    if (!user) return json(res, { error: 'Не авторизований' }, 401);
    const id = pathname.split('/')[3];
    const videos = readVideos();
    const video = videos.find(v => v.id === id);
    if (!video) return json(res, { error: 'Not found' }, 404);
    if (!video.likes) video.likes = [];
    if (!video.dislikes) video.dislikes = [];
    const dislikedIdx = video.dislikes.indexOf(user.id);
    if (dislikedIdx !== -1) {
      video.dislikes.splice(dislikedIdx, 1);
    } else {
      video.dislikes.push(user.id);
      video.likes = video.likes.filter(id => id !== user.id);
    }
    writeVideos(videos);
    return json(res, { likes: video.likes.length, dislikes: video.dislikes.length, userLiked: video.likes.includes(user.id), userDisliked: video.dislikes.includes(user.id) });
  }

  // GET /api/videos/:id/comments
  if (pathname.match(/^\/api\/videos\/[\w]+\/comments$/) && req.method === 'GET') {
    const id = pathname.split('/')[3];
    const comments = readComments().filter(c => c.videoId === id);
    const users = readUsers();
    const enriched = comments.map(c => {
      const author = users.find(u => u.id === c.userId);
      return { ...c, author: author ? { id: author.id, displayName: author.displayName, avatar: author.avatar, isAdmin: isAdmin(author) } : null };
    });
    return json(res, enriched);
  }

  // POST /api/videos/:id/comments
  if (pathname.match(/^\/api\/videos\/[\w]+\/comments$/) && req.method === 'POST') {
    const user = getUserFromReq(req);
    if (!user) return json(res, { error: 'Не авторизований' }, 401);
    const id = pathname.split('/')[3];
    const body = await collectBody(req);
    const { text } = JSON.parse(body.toString());
    if (!text || !text.trim()) return json(res, { error: 'Порожній коментар' }, 400);
    const comment = {
      id: Date.now().toString(),
      videoId: id,
      userId: user.id,
      text: text.trim().slice(0, 1000),
      date: new Date().toISOString()
    };
    const comments = readComments();
    comments.push(comment);
    writeComments(comments);
    return json(res, { ...comment, author: { id: user.id, displayName: user.displayName, avatar: user.avatar, isAdmin: isAdmin(user) } });
  }

  // DELETE /api/comments/:id
  if (pathname.match(/^\/api\/comments\/[\w]+$/) && req.method === 'DELETE') {
    const user = getUserFromReq(req);
    if (!user) return json(res, { error: 'Не авторизований' }, 401);
    const id = pathname.split('/').pop();
    const comments = readComments();
    const idx = comments.findIndex(c => c.id === id);
    if (idx === -1) return json(res, { error: 'Not found' }, 404);
    // Allow delete if owner OR admin
    if (comments[idx].userId !== user.id && !isAdmin(user)) return json(res, { error: 'Немає доступу' }, 403);
    comments.splice(idx, 1);
    writeComments(comments);
    return json(res, { ok: true });
  }

  // GET /api/users/:id
  if (pathname.startsWith('/api/users/') && req.method === 'GET') {
    const id = pathname.split('/').pop();
    const user = readUsers().find(u => u.id === id);
    if (!user) return json(res, { error: 'Not found' }, 404);
    return json(res, safeUser(user));
  }

  res.writeHead(404);
  res.end('Not found');
});

server.listen(PORT, () => {
  console.log(`\n🎬 Ґалина — Відеоплатформа запущена!`);
  console.log(`👉 Відкрий: http://localhost:${PORT}\n`);
});
