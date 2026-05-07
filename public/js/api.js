// ── GLOBALS ───────────────────────────────────────────
const API = 'http://localhost:3000';
let videos = [], currentUser = null;
let currentFilter = 'all', currentSidebar = 'all', myVideosMode = false;
let listView = false, pendingFile = null;

// ── INIT ──────────────────────────────────────────────
document.addEventListener('DOMContentLoaded', async () => {
  await checkAuth();
  await loadVideos();
  bindEvents();
});

// ── INIT ──────────────────────────────────────────────
// ── AUTH CHECK ────────────────────────────────────────
async function checkAuth() {
  try {
    const r = await fetch(`${API}/api/auth/me`, { credentials: 'include' });
    const d = await r.json();
    if (d.user) setUser(d.user);
  } catch {}
}

function setUser(user) {
  currentUser = user;
  // Nav
  document.getElementById('navGuest').style.display = 'none';
  document.getElementById('navUser').style.display = 'flex';
  document.getElementById('navUploadBtn').style.display = 'flex';
  document.getElementById('sbMyBtn').style.display = 'flex';
  const _adminBadge = user.isAdmin ? ' <span class="admin-badge">ADMIN</span>' : '';
  document.getElementById('navUsername').innerHTML = String(user.displayName).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;') + _adminBadge;
  renderNavAvatar(user);
}

function clearUser() {
  currentUser = null;
  document.getElementById('navGuest').style.display = 'flex';
  document.getElementById('navUser').style.display = 'none';
  document.getElementById('sbMyBtn').style.display = 'none';
  myVideosMode = false;
}

function renderNavAvatar(user) {
  const el = document.getElementById('navAvatar');
  if (user.avatar) {
    el.innerHTML = `<img src="${API}${user.avatar}" alt="">`;
  } else {
    el.textContent = (user.displayName || user.username)[0].toUpperCase();
  }
}

// ── AUTH CHECK ────────────────────────────────────────
// ── AUTH MODAL ────────────────────────────────────────
function openAuth(tab = 'login') {
  switchAuthTab(tab);
  document.getElementById('authError').classList.remove('show');
  document.getElementById('authOverlay').classList.add('open');
  document.body.style.overflow = 'hidden';
}
function closeAuth() {
  document.getElementById('authOverlay').classList.remove('open');
  document.body.style.overflow = '';
}
function switchAuthTab(tab) {
  document.getElementById('loginForm').style.display = tab === 'login' ? 'flex' : 'none';
  document.getElementById('registerForm').style.display = tab === 'register' ? 'flex' : 'none';
  document.getElementById('tabLogin').classList.toggle('active', tab === 'login');
  document.getElementById('tabRegister').classList.toggle('active', tab === 'register');
  document.getElementById('authSub').textContent = tab === 'login' ? 'Раді бачити тебе знову!' : 'Створи акаунт безкоштовно';
  document.getElementById('authError').classList.remove('show');
}

async function doLogin() {
  const username = document.getElementById('loginUsername').value.trim();
  const password = document.getElementById('loginPassword').value;
  if (!username || !password) return showAuthError('Заповни всі поля');
  try {
    const r = await fetch(`${API}/api/auth/login`, {
      method: 'POST', credentials: 'include',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ username, password })
    });
    const d = await r.json();
    if (!r.ok) return showAuthError(d.error);
    setUser(d.user);
    closeAuth();
    render();
    toast(`Ласкаво просимо, ${d.user.displayName}! 👋`, 'success');
  } catch { showAuthError('Помилка зʼєднання'); }
}

async function doRegister() {
  const displayName = document.getElementById('regDisplayName').value.trim();
  const username = document.getElementById('regUsername').value.trim();
  const password = document.getElementById('regPassword').value;
  if (!username || !password) return showAuthError('Заповни всі поля');
  try {
    const r = await fetch(`${API}/api/auth/register`, {
      method: 'POST', credentials: 'include',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ username, password, displayName })
    });
    const d = await r.json();
    if (!r.ok) return showAuthError(d.error);
    setUser(d.user);
    closeAuth();
    render();
    toast(`Акаунт створено! Ласкаво просимо 🎬`, 'success');
  } catch { showAuthError('Помилка зʼєднання'); }
}

async function logout() {
  closeDropdown();
  await fetch(`${API}/api/auth/logout`, { method: 'POST', credentials: 'include' });
  clearUser();
  render();
  toast('Ти вийшов з акаунту', 'info');
}

function showAuthError(msg) {
  const el = document.getElementById('authError');
  el.textContent = msg;
  el.classList.add('show');
}

// Enter key for auth
document.addEventListener('keydown', e => {
  if (e.key === 'Enter') {
    if (document.getElementById('loginForm').style.display !== 'none' &&
        document.getElementById('authOverlay').classList.contains('open')) doLogin();
    if (document.getElementById('registerForm').style.display !== 'none' &&
        document.getElementById('authOverlay').classList.contains('open')) doRegister();
  }
  if (e.key === 'Escape') {
    closeModal(); closeAuth(); closeProfile();
  }
});

// ── PROFILE MODAL ─────────────────────────────────────
// ── PROFILE MODAL ─────────────────────────────────────
function openProfile() {
  closeDropdown();
  if (!currentUser) return openAuth();
  const u = currentUser;
  // avatar
  const av = document.getElementById('profileAvatar');
  if (u.avatar) av.innerHTML = `<img src="${API}${u.avatar}" alt="">`;
  else av.textContent = (u.displayName || u.username)[0].toUpperCase();
  document.getElementById('profileName').textContent = u.displayName;
  document.getElementById('profileUsername').textContent = '@' + u.username;
  document.getElementById('profileDisplayName').value = u.displayName || '';
  document.getElementById('profileBio').value = u.bio || '';
  // stats
  const myVids = videos.filter(v => v.userId === u.id);
  document.getElementById('pstatVideos').textContent = myVids.length;
  document.getElementById('pstatViews').textContent = myVids.reduce((s, v) => s + (v.views || 0), 0);
  const days = Math.floor((Date.now() - new Date(u.createdAt)) / 86400000);
  document.getElementById('pstatDays').textContent = days;
  document.getElementById('profileOverlay').classList.add('open');
  document.body.style.overflow = 'hidden';
}
function closeProfile() {
  document.getElementById('profileOverlay').classList.remove('open');
  document.body.style.overflow = '';
}

async function saveProfile() {
  const displayName = document.getElementById('profileDisplayName').value.trim();
  const bio = document.getElementById('profileBio').value.trim();
  try {
    const r = await fetch(`${API}/api/auth/profile`, {
      method: 'PUT', credentials: 'include',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ displayName, bio })
    });
    const d = await r.json();
    if (!r.ok) return toast(d.error, 'error');
    currentUser = d.user;
    renderNavAvatar(d.user);
    document.getElementById('navUsername').textContent = d.user.displayName;
    document.getElementById('profileName').textContent = d.user.displayName;
    toast('Профіль збережено ✓', 'success');
  } catch { toast('Помилка', 'error'); }
}

// Avatar upload
document.getElementById('avatarInput').addEventListener('change', async e => {
  const file = e.target.files[0];
  if (!file) return;
  const fd = new FormData();
  fd.append('avatar', file);
  try {
    const r = await fetch(`${API}/api/auth/avatar`, { method: 'POST', credentials: 'include', body: fd });
    const d = await r.json();
    if (!r.ok) return toast(d.error, 'error');
    currentUser.avatar = d.avatar;
    const av = document.getElementById('profileAvatar');
    av.innerHTML = `<img src="${API}${d.avatar}?t=${Date.now()}" alt="">`;
    renderNavAvatar(currentUser);
    toast('Аватар оновлено ✓', 'success');
  } catch { toast('Помилка завантаження', 'error'); }
});

// ── DROPDOWN ──────────────────────────────────────────
// ── DROPDOWN ──────────────────────────────────────────
document.getElementById('navUserBtn').addEventListener('click', e => {
  e.stopPropagation();
  document.getElementById('userDropdown').classList.toggle('open');
});
document.addEventListener('click', () => closeDropdown());
function closeDropdown() { document.getElementById('userDropdown').classList.remove('open'); }