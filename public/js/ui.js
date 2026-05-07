// ── FILTERS & SIDEBAR ─────────────────────────────────
// ── FILTERS & SIDEBAR ─────────────────────────────────
function setFilter(tag) {
  currentFilter = tag;
  currentSidebar = 'all';
  myVideosMode = false;
  document.querySelectorAll('.filter-chip').forEach(c => c.classList.toggle('on', c.dataset.tag === tag));
  document.querySelectorAll('.sidebar-btn').forEach(b => b.classList.remove('active'));
  document.getElementById('sectionTitle').textContent = tag === 'all' ? 'Всі відео' : `#${tag}`;
  render();
}

function sidebarFilter(btn, key) {
  currentSidebar = key; currentFilter = 'all'; myVideosMode = false;
  document.querySelectorAll('.sidebar-btn').forEach(b => b.classList.remove('active'));
  btn.classList.add('active');
  document.querySelectorAll('.filter-chip').forEach(c => c.classList.toggle('on', c.dataset.tag === 'all'));
  document.getElementById('sectionTitle').textContent = key === 'recent' ? 'Останні відео' : 'Всі відео';
  render();
}

function showMyVideos() {
  closeDropdown();
  myVideosMode = true; currentFilter = 'all'; currentSidebar = 'all';
  document.querySelectorAll('.sidebar-btn').forEach(b => b.classList.remove('active'));
  document.getElementById('sbMyBtn').classList.add('active');
  document.querySelectorAll('.filter-chip').forEach(c => c.classList.toggle('on', c.dataset.tag === 'all'));
  document.getElementById('sectionTitle').textContent = 'Мої відео';
  render();
}

function updateSidebar() {
  document.getElementById('sbAll').textContent = videos.length;
  const tags = [...new Set(videos.map(v => v.tag))].filter(Boolean);
  const filtersBar = document.getElementById('filtersBar');
  const viewToggle = filtersBar.querySelector('.view-toggle');
  filtersBar.querySelectorAll('.filter-chip:not([data-tag="all"])').forEach(c => c.remove());
  tags.forEach(tag => {
    const btn = document.createElement('button');
    btn.className = 'filter-chip'; btn.dataset.tag = tag; btn.textContent = '#' + tag;
    filtersBar.insertBefore(btn, viewToggle);
  });
  document.getElementById('sidebarTags').innerHTML = tags.map(tag => {
    const cnt = videos.filter(v => v.tag === tag).length;
    return `<button class="sidebar-btn" onclick="sidebarTagFilter(this,'${tag}')">
      <svg viewBox="0 0 24 24" width="16" height="16" stroke="currentColor" fill="none" stroke-width="2"><path d="M20.59 13.41l-7.17 7.17a2 2 0 0 1-2.83 0L2 12V2h10l8.59 8.59a2 2 0 0 1 0 2.82z"/><line x1="7" y1="7" x2="7.01" y2="7"/></svg>
      ${tag}<span class="sidebar-count">${cnt}</span>
    </button>`;
  }).join('');
}

function sidebarTagFilter(btn, tag) {
  currentFilter = tag; currentSidebar = 'all'; myVideosMode = false;
  document.querySelectorAll('.sidebar-btn').forEach(b => b.classList.remove('active'));
  btn.classList.add('active');
  document.querySelectorAll('.filter-chip').forEach(c => c.classList.toggle('on', c.dataset.tag === tag));
  document.getElementById('sectionTitle').textContent = `#${tag}`;
  render();
}

function setView(isList) {
  listView = isList;
  document.getElementById('videoGrid').classList.toggle('list-view', isList);
  document.getElementById('gridViewBtn').classList.toggle('on', !isList);
  document.getElementById('listViewBtn').classList.toggle('on', isList);
}

// ── HELPERS ───────────────────────────────────────────
function fmtDuration(s) {
  s = Math.floor(s);
  const m = Math.floor(s / 60), sec = s % 60;
  if (m >= 60) { const h = Math.floor(m/60); return `${h}:${String(m%60).padStart(2,'0')}:${String(sec).padStart(2,'0')}`; }
  return `${m}:${String(sec).padStart(2,'0')}`;
}
function fmtSize(bytes) {
  if (!bytes) return '';
  if (bytes < 1024*1024) return (bytes/1024).toFixed(0)+' KB';
  if (bytes < 1024**3) return (bytes/1024**2).toFixed(1)+' MB';
  return (bytes/1024**3).toFixed(2)+' GB';
}
function esc(s) { return String(s).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;'); }

let toastTimer;
function toast(msg, type='info') {
  const t = document.getElementById('toast');
  t.textContent = msg; t.className = `toast ${type} show`;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => t.classList.remove('show'), 3200);
}
// ── THEME ─────────────────────────────────────────────
function toggleTheme() {
  const isLight = document.documentElement.classList.toggle('light');
  localStorage.setItem('theme', isLight ? 'light' : 'dark');
  updateThemeBtn(isLight);
  closeDropdown();
}
function updateThemeBtn(isLight) {
  const label = document.getElementById('themeLabel');
  const icon = document.getElementById('themeIcon');
  if (!label) return;
  if (isLight) {
    label.textContent = 'Темна тема';
    icon.innerHTML = '<path d="M21 12.79A9 9 0 1 1 11.21 3 7 7 0 0 0 21 12.79z"/>';
  } else {
    label.textContent = 'Світла тема';
    icon.innerHTML = '<circle cx="12" cy="12" r="5"/><line x1="12" y1="1" x2="12" y2="3"/><line x1="12" y1="21" x2="12" y2="23"/><line x1="4.22" y1="4.22" x2="5.64" y2="5.64"/><line x1="18.36" y1="18.36" x2="19.78" y2="19.78"/><line x1="1" y1="12" x2="3" y2="12"/><line x1="21" y1="12" x2="23" y2="12"/><line x1="4.22" y1="19.78" x2="5.64" y2="18.36"/><line x1="18.36" y1="5.64" x2="19.78" y2="4.22"/>';
  }
}
// Apply saved theme on load
(function() {
  const saved = localStorage.getItem('theme');
  if (saved === 'light') {
    document.documentElement.classList.add('light');
    // update btn after DOM ready
    document.addEventListener('DOMContentLoaded', () => updateThemeBtn(true));
  }
})();