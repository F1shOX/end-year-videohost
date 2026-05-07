// ── VIDEOS ────────────────────────────────────────────
// ── VIDEOS ────────────────────────────────────────────
async function loadVideos() {
  try {
    const r = await fetch(`${API}/api/videos`, { credentials: 'include' });
    videos = await r.json();
    render();
    updateSidebar();
  } catch { toast('Не вдалось завантажити відео', 'error'); }
}

// ── RENDER ────────────────────────────────────────────
function render() {
  const q = document.getElementById('searchInput').value.toLowerCase();
  let list = [...videos];
  if (myVideosMode && currentUser) list = list.filter(v => v.userId === currentUser.id);
  else if (currentFilter !== 'all') list = list.filter(v => v.tag === currentFilter);
  if (currentSidebar === 'recent') list = list.slice(0, 12);
  if (q) list = list.filter(v => v.title.toLowerCase().includes(q) || (v.description||'').toLowerCase().includes(q) || v.tag.toLowerCase().includes(q));

  document.getElementById('sectionCount').textContent = list.length ? `${list.length} відео` : '';
  const grid = document.getElementById('videoGrid');

  if (!list.length) {
    grid.innerHTML = `<div class="empty"><div class="empty-icon">${myVideosMode ? '🎬' : '📽️'}</div><h3>${q ? 'Нічого не знайдено' : myVideosMode ? 'У тебе поки немає відео' : 'Поки немає відео'}</h3><p>${q ? 'Спробуй інший запит' : myVideosMode ? 'Завантаж своє перше відео!' : 'Будь першим!'}</p></div>`;
    return;
  }
  grid.innerHTML = list.map(v => cardHTML(v)).join('');
  grid.querySelectorAll('video[data-src]').forEach(vid => {
    vid.src = vid.dataset.src;
    vid.addEventListener('loadedmetadata', () => {
      vid.currentTime = Math.min(2, vid.duration * 0.1);
      const d = vid.duration;
      const el = vid.closest('.thumb').querySelector('.duration');
      if (el && !isNaN(d)) el.textContent = fmtDuration(d);
    });
  });
}

function cardHTML(v) {
  const date = new Date(v.date).toLocaleDateString('uk-UA', { day:'numeric', month:'short', year:'numeric' });
  const canDelete = currentUser && (currentUser.id === v.userId || currentUser.isAdmin);
  const authorAv = v.author?.avatar
    ? `<img src="${API}${v.author.avatar}" alt="">`
    : `<span>${(v.author?.displayName||'?')[0].toUpperCase()}</span>`;
  return `
  <div class="card" onclick="openModal('${v.id}')">
    <div class="thumb">
      <video data-src="${API}/uploads/${encodeURIComponent(v.filename)}" muted preload="metadata" playsinline></video>
      <div class="thumb-overlay"><div class="play-circle"><svg viewBox="0 0 24 24"><polygon points="5 3 19 12 5 21 5 3"/></svg></div></div>
      <span class="duration">--:--</span>
      ${canDelete ? `<button class="del-btn" onclick="deleteVideo('${v.id}',event)" title="Видалити"><svg viewBox="0 0 24 24"><polyline points="3 6 5 6 21 6"/><path d="M19 6l-1 14H6L5 6"/><path d="M10 11v6M14 11v6"/><path d="M9 6V4h6v2"/></svg></button>` : ''}
    </div>
    <div class="card-body">
      <div class="card-title">${esc(v.title)}</div>
      ${v.author ? `<div class="card-author"><div class="author-av">${authorAv}</div><span class="author-name">${esc(v.author.displayName)}</span></div>` : ''}
      <div class="card-desc">${esc(v.description||'')}</div>
      <div class="card-footer">
        <span class="tag-badge">#${esc(v.tag)}</span>
        <div class="card-meta">
          <span><svg viewBox="0 0 24 24"><path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z"/><circle cx="12" cy="12" r="3"/></svg>${v.views||0}</span>
          <span>${date}</span>
        </div>
      </div>
    </div>
  </div>`;
}

// ── MODAL PLAYER ──────────────────────────────────────
let currentVideoId = null;

function openModal(id) {
  const v = videos.find(x => x.id === id);
  if (!v) return;
  currentVideoId = id;
  document.getElementById('playerVideo').src = `${API}/uploads/${encodeURIComponent(v.filename)}`;
  document.getElementById('modalHeaderTitle').textContent = v.title;
  document.getElementById('modalTitle').textContent = v.title;

  const authorAv = v.author?.avatar
    ? `<img src="${API}${v.author.avatar}" alt="">`
    : `<span>${(v.author?.displayName||'?')[0].toUpperCase()}</span>`;
  document.getElementById('modalAuthor').innerHTML = v.author ? `
    <div class="modal-author-av">${authorAv}</div>
    <div><div class="modal-author-name">${esc(v.author.displayName)}</div><div class="modal-author-sub">@${esc(v.author?.username||v.userId||'')}${v.author?.isAdmin ? ' <span class="admin-badge">ADMIN</span>' : ''}</div></div>
  ` : '';

  document.getElementById('modalTags').innerHTML = `<span class="tag-badge">#${esc(v.tag)}</span>`;
  const date = new Date(v.date).toLocaleDateString('uk-UA', { day:'numeric', month:'long', year:'numeric' });
  document.getElementById('modalStats').innerHTML = `
    <span><svg viewBox="0 0 24 24"><path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z"/><circle cx="12" cy="12" r="3"/></svg>${(v.views||0)+1} переглядів</span>
    <span><svg viewBox="0 0 24 24"><rect x="3" y="4" width="18" height="18" rx="2"/><line x1="16" y1="2" x2="16" y2="6"/><line x1="8" y1="2" x2="8" y2="6"/><line x1="3" y1="10" x2="21" y2="10"/></svg>${date}</span>
    <span><svg viewBox="0 0 24 24"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="17 8 12 3 7 8"/><line x1="12" y1="3" x2="12" y2="15"/></svg>${fmtSize(v.size)}</span>
  `;
  document.getElementById('modalDesc').textContent = v.description || '';

  // likes state
  const likes = v.likes ? v.likes.length : 0;
  const dislikes = v.dislikes ? v.dislikes.length : 0;
  const userLiked = currentUser && v.likes && v.likes.includes(currentUser.id);
  const userDisliked = currentUser && v.dislikes && v.dislikes.includes(currentUser.id);
  document.getElementById('likeCount').textContent = likes;
  document.getElementById('dislikeCount').textContent = dislikes;
  document.getElementById('likeBtn').classList.toggle('active', !!userLiked);
  document.getElementById('dislikeBtn').classList.toggle('active', !!userDisliked);

  document.getElementById('playerOverlay').classList.add('open');
  document.body.style.overflow = 'hidden';
  document.getElementById('playerVideo').play().catch(() => {});
  fetch(`${API}/api/videos/${id}/view`, { method:'POST', credentials:'include' }).catch(()=>{});
  const vid = videos.find(x => x.id === id);
  if (vid) vid.views = (vid.views || 0) + 1;

  loadComments(id);
  loadLikes(id);
}

function closeModal() {
  document.getElementById('playerOverlay').classList.remove('open');
  document.getElementById('playerVideo').pause();
  document.getElementById('playerVideo').src = '';
  document.body.style.overflow = '';
  currentVideoId = null;
}

// ── LIKES ─────────────────────────────────────────────
// ── LIKES ─────────────────────────────────────────────
function applyLikesUI(d) {
  document.getElementById('likeCount').textContent = d.likes;
  document.getElementById('dislikeCount').textContent = d.dislikes;
  document.getElementById('likeBtn').classList.toggle('active', !!d.userLiked);
  document.getElementById('dislikeBtn').classList.toggle('active', !!d.userDisliked);
  // sync local array so re-open shows correct state
  const v = videos.find(x => x.id === currentVideoId);
  if (v) {
    v.likes = d.userLiked
      ? [...(v.likes||[]).filter(id => id !== currentUser?.id), currentUser?.id].filter(Boolean)
      : (v.likes||[]).filter(id => id !== currentUser?.id);
    v.dislikes = d.userDisliked
      ? [...(v.dislikes||[]).filter(id => id !== currentUser?.id), currentUser?.id].filter(Boolean)
      : (v.dislikes||[]).filter(id => id !== currentUser?.id);
    // store counts for users without auth
    v._likesCount = d.likes;
    v._dislikesCount = d.dislikes;
  }
}

async function loadLikes(videoId) {
  try {
    const r = await fetch(`${API}/api/videos/${videoId}/likes`, { credentials:'include' });
    if (!r.ok) return;
    const d = await r.json();
    applyLikesUI(d);
  } catch {}
}

async function toggleLike() {
  if (!currentUser) return openAuth();
  try {
    const r = await fetch(`${API}/api/videos/${currentVideoId}/like`, { method:'POST', credentials:'include' });
    const d = await r.json();
    if (!r.ok) return toast(d.error, 'error');
    applyLikesUI(d);
  } catch { toast('Помилка', 'error'); }
}

async function toggleDislike() {
  if (!currentUser) return openAuth();
  try {
    const r = await fetch(`${API}/api/videos/${currentVideoId}/dislike`, { method:'POST', credentials:'include' });
    const d = await r.json();
    if (!r.ok) return toast(d.error, 'error');
    applyLikesUI(d);
  } catch { toast('Помилка', 'error'); }
}