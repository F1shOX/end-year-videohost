// ── COMMENTS ──────────────────────────────────────────
// ── COMMENTS ──────────────────────────────────────────
let commentsCache = [];

async function loadComments(videoId) {
  renderCommentForm();
  try {
    const r = await fetch(`${API}/api/videos/${videoId}/comments`, { credentials:'include' });
    commentsCache = await r.json();
    renderComments();
  } catch { document.getElementById('commentList').innerHTML = '<div class="comments-empty">Не вдалось завантажити коментарі</div>'; }
}

function renderCommentForm() {
  const wrap = document.getElementById('commentFormWrap');
  if (!currentUser) {
    wrap.innerHTML = `<div class="comment-login-hint">Щоб залишити коментар, <a onclick="closeModal();openAuth()">увійди в акаунт</a></div>`;
    return;
  }
  const av = currentUser.avatar
    ? `<img src="${API}${currentUser.avatar}" alt="">`
    : `<span>${currentUser.displayName[0].toUpperCase()}</span>`;
  wrap.innerHTML = `
    <div class="comment-form">
      <div class="comment-av">${av}</div>
      <div class="comment-input-wrap">
        <textarea class="comment-input" id="commentInput" placeholder="Напиши коментар..." rows="1"
          oninput="this.style.height='auto';this.style.height=this.scrollHeight+'px';document.getElementById('commentSubmit').disabled=!this.value.trim()"></textarea>
        <div class="comment-actions" id="commentActions">
          <button class="comment-cancel btn" onclick="clearCommentInput()">Скасувати</button>
          <button class="comment-submit btn" id="commentSubmit" onclick="submitComment()" disabled>Надіслати</button>
        </div>
      </div>
    </div>`;
}

function clearCommentInput() {
  const inp = document.getElementById('commentInput');
  if (inp) { inp.value = ''; inp.style.height = 'auto'; document.getElementById('commentSubmit').disabled = true; }
}

async function submitComment() {
  const inp = document.getElementById('commentInput');
  const text = inp?.value.trim();
  if (!text) return;
  document.getElementById('commentSubmit').disabled = true;
  try {
    const r = await fetch(`${API}/api/videos/${currentVideoId}/comments`, {
      method:'POST', credentials:'include',
      headers:{'Content-Type':'application/json'},
      body: JSON.stringify({ text })
    });
    const d = await r.json();
    if (!r.ok) { toast(d.error, 'error'); document.getElementById('commentSubmit').disabled = false; return; }
    commentsCache.push(d);
    renderComments();
    clearCommentInput();
  } catch { toast('Помилка', 'error'); document.getElementById('commentSubmit').disabled = false; }
}

async function deleteComment(commentId) {
  if (!confirm('Видалити коментар?')) return;
  try {
    const r = await fetch(`${API}/api/comments/${commentId}`, { method:'DELETE', credentials:'include' });
    if (!r.ok) { const d = await r.json(); return toast(d.error, 'error'); }
    commentsCache = commentsCache.filter(c => c.id !== commentId);
    renderComments();
    toast('Коментар видалено', 'info');
  } catch { toast('Помилка', 'error'); }
}

function renderComments() {
  const list = document.getElementById('commentList');
  document.getElementById('commentsCount').textContent = commentsCache.length ? `(${commentsCache.length})` : '';
  if (!commentsCache.length) {
    list.innerHTML = '<div class="comments-empty">Поки немає коментарів. Будь першим!</div>';
    return;
  }
  // sort newest first
  const sorted = [...commentsCache].sort((a,b) => new Date(b.date) - new Date(a.date));
  list.innerHTML = sorted.map(c => {
    const av = c.author?.avatar
      ? `<img src="${API}${c.author.avatar}" alt="">`
      : `<span>${(c.author?.displayName||'?')[0].toUpperCase()}</span>`;
    const date = new Date(c.date).toLocaleDateString('uk-UA', { day:'numeric', month:'short', year:'numeric' });
    const canDel = currentUser && (c.userId === currentUser.id || currentUser.isAdmin);
    return `<div class="comment-item">
      <div class="comment-av">${av}</div>
      <div class="comment-body">
        <div class="comment-meta">
          <span class="comment-name">${esc(c.author?.displayName||'Анонім')}${c.author?.isAdmin ? ' <span class="admin-badge">ADMIN</span>' : ''}</span>
          <span class="comment-date">${date}</span>
          ${canDel ? `<button class="comment-del" onclick="deleteComment('${c.id}')">✕ видалити</button>` : ''}
        </div>
        <div class="comment-text">${esc(c.text)}</div>
      </div>
    </div>`;
  }).join('');
}
document.getElementById('playerOverlay').addEventListener('click', e => { if (e.target === document.getElementById('playerOverlay')) closeModal(); });
document.getElementById('authOverlay').addEventListener('click', e => { if (e.target === document.getElementById('authOverlay')) closeAuth(); });
document.getElementById('profileOverlay').addEventListener('click', e => { if (e.target === document.getElementById('profileOverlay')) closeProfile(); });