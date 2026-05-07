// ── UPLOAD ────────────────────────────────────────────
// ── UPLOAD ────────────────────────────────────────────
function bindEvents() {
  document.getElementById('navUploadBtn').addEventListener('click', () => {
    if (!currentUser) return openAuth();
    const p = document.getElementById('uploadPanel');
    p.classList.toggle('open');
    if (p.classList.contains('open')) p.scrollIntoView({ behavior:'smooth', block:'nearest' });
  });

  const fi = document.getElementById('fileInput');
  fi.addEventListener('change', e => { if (e.target.files[0]) selectFile(e.target.files[0]); });

  const dz = document.getElementById('dropZone');
  dz.addEventListener('dragover', e => { e.preventDefault(); dz.classList.add('drag'); });
  dz.addEventListener('dragleave', () => dz.classList.remove('drag'));
  dz.addEventListener('drop', e => {
    e.preventDefault(); dz.classList.remove('drag');
    const f = e.dataTransfer.files[0];
    if (f && f.type.startsWith('video/')) selectFile(f);
    else toast('Вибери відеофайл', 'error');
  });

  document.getElementById('publishBtn').addEventListener('click', publish);
  document.getElementById('searchInput').addEventListener('input', render);
  document.getElementById('filtersBar').addEventListener('click', e => {
    const chip = e.target.closest('.filter-chip');
    if (!chip) return;
    myVideosMode = false;
    setFilter(chip.dataset.tag);
  });
  document.getElementById('gridViewBtn').addEventListener('click', () => setView(false));
  document.getElementById('listViewBtn').addEventListener('click', () => setView(true));
}

function selectFile(file) {
  pendingFile = file;
  document.getElementById('fname').textContent = file.name;
  document.getElementById('fsize').textContent = fmtSize(file.size);
  document.getElementById('fTitle').value = file.name.replace(/\.[^.]+$/, '');
  document.getElementById('uploadMeta').classList.add('visible');
  document.getElementById('fTitle').focus();
}

function publish() {
  if (!currentUser) return openAuth();
  if (!pendingFile) { toast('Вибери файл!', 'error'); return; }
  const title = document.getElementById('fTitle').value.trim();
  if (!title) { document.getElementById('fTitle').focus(); toast('Введи назву', 'error'); return; }
  const customTag = document.getElementById('fCustomTag').value.trim();
  const tag = customTag || document.getElementById('fTag').value;
  const desc = document.getElementById('fDesc').value.trim();
  const fd = new FormData();
  fd.append('file', pendingFile);
  fd.append('title', title);
  fd.append('description', desc);
  fd.append('tag', tag);

  document.getElementById('progressRow').classList.add('show');
  document.getElementById('publishBtn').disabled = true;
  document.getElementById('publishBtn').textContent = 'Завантаження...';

  const xhr = new XMLHttpRequest();
  xhr.open('POST', `${API}/api/upload`);
  xhr.withCredentials = true;

  xhr.upload.addEventListener('progress', e => {
    if (e.lengthComputable) {
      const pct = Math.round(e.loaded / e.total * 100);
      document.getElementById('progressFill').style.width = pct + '%';
      document.getElementById('progressPct').textContent = pct + '%';
      document.getElementById('progressStatus').textContent = pct < 100 ? 'Завантаження...' : 'Обробка...';
    }
  });
  xhr.addEventListener('load', () => {
    if (xhr.status === 200) {
      const vid = JSON.parse(xhr.responseText);
      videos.unshift(vid);
      render(); updateSidebar();
      closeUpload();
      toast('✓ Відео опубліковано!', 'success');
    } else {
      const d = JSON.parse(xhr.responseText);
      toast(d.error || 'Помилка завантаження', 'error');
      resetUploadUI();
    }
  });
  xhr.addEventListener('error', () => { toast('Помилка зʼєднання', 'error'); resetUploadUI(); });
  xhr.send(fd);
}

function closeUpload() {
  document.getElementById('uploadPanel').classList.remove('open');
  resetUploadUI();
}
function resetUploadUI() {
  pendingFile = null;
  document.getElementById('uploadMeta').classList.remove('visible');
  document.getElementById('progressRow').classList.remove('show');
  document.getElementById('progressFill').style.width = '0%';
  document.getElementById('fTitle').value = '';
  document.getElementById('fDesc').value = '';
  document.getElementById('fCustomTag').value = '';
  document.getElementById('fileInput').value = '';
  document.getElementById('publishBtn').disabled = false;
  document.getElementById('publishBtn').textContent = '✦ Опублікувати';
}

async function deleteVideo(id, e) {
  e.stopPropagation();
  if (!confirm('Видалити це відео?')) return;
  try {
    const r = await fetch(`${API}/api/videos/${id}`, { method:'DELETE', credentials:'include' });
    if (!r.ok) { const d = await r.json(); return toast(d.error, 'error'); }
    videos = videos.filter(v => v.id !== id);
    render(); updateSidebar();
    toast('Відео видалено', 'info');
  } catch { toast('Помилка видалення', 'error'); }
}