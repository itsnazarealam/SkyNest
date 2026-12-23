/* SkyNest front end — talks to Drive-Service (port 8091) */
(() => {
  'use strict';

  // If this page is served by Drive-Service itself (static folder) use same origin.
  // Otherwise (file:// or another port) call Drive-Service directly (needs CORS, see README).
  const API = (location.protocol !== 'file:' && location.port === '8091') ? '' : 'http://localhost:8091';
  const MAX_BYTES = 10 * 1024 * 1024; // matches spring.servlet.multipart.max-file-size

  const $ = (s) => document.querySelector(s);
  const state = {
    stack: [{ id: null, name: 'SkyNest' }],   // breadcrumb path; last = current folder
    items: [],
    section: 'all',
    view: localStorage.getItem('sn.view') || 'grid',
    sort: 'name',
    q: '',
    loading: false,
    error: null,
  };

  /* ---------- Icons ---------- */
  const I = {
    all: '<svg viewBox="0 0 24 24" width="20" height="20"><path d="M4 5h7v7H4zM13 5h7v7h-7zM4 14h7v5H4zM13 14h7v5h-7z" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linejoin="round"/></svg>',
    folder: '<svg viewBox="0 0 24 24" width="20" height="20"><path d="M3 7a2 2 0 0 1 2-2h4l2 2h8a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V7Z" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linejoin="round"/></svg>',
    folderFill: '<svg viewBox="0 0 24 24"><path d="M3 7a2 2 0 0 1 2-2h4l2 2h8a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V7Z" fill="currentColor"/></svg>',
    image: '<svg viewBox="0 0 24 24" width="20" height="20"><rect x="3.5" y="4.5" width="17" height="15" rx="2.5" fill="none" stroke="currentColor" stroke-width="1.9"/><circle cx="9" cy="10" r="1.7" fill="currentColor"/><path d="m4 17 5-4.5 4 3 3-2.5 4 3.5" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linejoin="round"/></svg>',
    doc: '<svg viewBox="0 0 24 24" width="20" height="20"><path d="M7 3.5h7l4 4V20a.5.5 0 0 1-.5.5h-10.5a.5.5 0 0 1-.5-.5V4a.5.5 0 0 1 .5-.5Z M14 3.5V8h4M9 12h6M9 15.5h6" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linejoin="round" stroke-linecap="round"/></svg>',
    media: '<svg viewBox="0 0 24 24" width="20" height="20"><rect x="3.5" y="5" width="17" height="14" rx="2.5" fill="none" stroke="currentColor" stroke-width="1.9"/><path d="m10.5 9.5 4 2.5-4 2.5z" fill="currentColor"/></svg>',
    other: '<svg viewBox="0 0 24 24" width="20" height="20"><path d="M12 3.5 20 8v8l-8 4.5L4 16V8z M4 8l8 4.5L20 8M12 12.5v8" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linejoin="round"/></svg>',
    download: '<svg viewBox="0 0 24 24" width="17" height="17"><path d="M12 4v11m0 0-4-4m4 4 4-4M5 19h14" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/></svg>',
    trash: '<svg viewBox="0 0 24 24" width="17" height="17"><path d="M4.5 7h15M9.5 7V4.5h5V7M7 7l.8 12h8.4L17 7" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round"/></svg>',
    play: '<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="10" fill="currentColor"/><path d="m10 8.2 6 3.8-6 3.8z" fill="#fff"/></svg>',
    note: '<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="10" fill="currentColor"/><path d="M10.5 16V8.5l4-1v6.8" fill="none" stroke="#fff" stroke-width="1.6" stroke-linejoin="round"/><circle cx="9.4" cy="16" r="1.5" fill="#fff"/><circle cx="13.4" cy="14.5" r="1.5" fill="#fff"/></svg>',
    nest: '<svg viewBox="0 0 64 64"><path d="M8 38c0-14 10-24 24-24s24 10 24 24" fill="none" stroke="currentColor" stroke-width="5" stroke-linecap="round"/><path d="M14 42c6 10 30 10 36 0" fill="none" stroke="#14213D" stroke-width="5" stroke-linecap="round"/><circle cx="32" cy="34" r="5" fill="currentColor"/></svg>',
  };

  const SECTIONS = [
    { key: 'all',    label: 'All files', icon: I.all,    title: 'All files' },
    { key: 'folders',label: 'Folders',   icon: I.folder, title: 'Folders' },
    { key: 'images', label: 'Images',    icon: I.image,  title: 'Images' },
    { key: 'docs',   label: 'Documents', icon: I.doc,    title: 'Documents' },
    { key: 'media',  label: 'Audio & video', icon: I.media, title: 'Audio and video' },
    { key: 'other',  label: 'Other',     icon: I.other,  title: 'Other files' },
  ];

  /* ---------- File helpers ---------- */
  const ext = (n) => { const m = /\.([A-Za-z0-9]+)$/.exec(n || ''); return m ? m[1].toLowerCase() : ''; };
  function category(it) {
    if (it.kind === 'FOLDER') return 'folders';
    const t = (it.mediaType || '').toLowerCase(), e = ext(it.name);
    if (t.startsWith('image/') || ['png','jpg','jpeg','gif','webp','svg','bmp'].includes(e)) return 'images';
    if (t.startsWith('video/') || t.startsWith('audio/') || ['mp4','mov','mkv','mp3','wav','webm','m4a'].includes(e)) return 'media';
    if (t.startsWith('text/') || t.includes('pdf') || t.includes('word') || t.includes('sheet') || t.includes('presentation') ||
        ['pdf','doc','docx','txt','md','csv','xls','xlsx','ppt','pptx','rtf','odt'].includes(e)) return 'docs';
    return 'other';
  }
  const TONES = {
    images: ['#E3F3F1', '#2E7F7B'],
    docs:   ['#E6ECFA', '#3B5BB5'],
    media:  ['#F3E6F6', '#8B3FA0'],
    other:  ['#EAF0F6', '#51627A'],
  };
  function fmtSize(b) {
    if (!b) return '0 B';
    const u = ['B','KB','MB','GB']; let i = 0, n = b;
    while (n >= 1024 && i < u.length - 1) { n /= 1024; i++; }
    return (n >= 10 || i === 0 ? Math.round(n) : n.toFixed(1)) + ' ' + u[i];
  }
  function fmtDate(v) {
    const d = typeof v === 'number' ? new Date(v < 1e11 ? v * 1000 : v) : new Date(v);
    if (isNaN(d)) return '';
    return d.toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' });
  }
  function kindOf(it) {
    if (category(it) === 'images') return 'image';
    const t = (it.mediaType || '').toLowerCase(), e = ext(it.name);
    return (t.startsWith('video/') || ['mp4','mov','webm','mkv'].includes(e)) ? 'video' : 'audio';
  }
  const canPreview = (it) => it.kind === 'FILE' && (!it.status || it.status === 'READY') && ['images','media'].includes(category(it));
  const cur = () => state.stack[state.stack.length - 1];

  /* ---------- API ---------- */
  async function parseError(res) {
    try {
      const j = await res.json();
      return j.detail || j.title || j.message || `Request failed (${res.status})`;
    } catch { return `Request failed (${res.status})`; }
  }
  async function request(path, opts) {
    let res;
    try { res = await fetch(API + path, opts); }
    catch { throw new Error('Cannot reach Drive-Service on port 8091. Check that it is running.'); }
    if (!res.ok) throw new Error(await parseError(res));
    return res;
  }
  const listItems = async (pid) =>
    (await request('/api/items' + (pid ? `?parentId=${pid}` : ''))).json();
  const createFolder = (name, parentId) =>
    request('/api/folders', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ name, parentId }) });
  const deleteItem = (id) => request(`/api/items/${id}`, { method: 'DELETE' });

  function uploadFile(file, parentId, onProgress) {
    return new Promise((resolve, reject) => {
      const fd = new FormData();
      fd.append('file', file);
      const xhr = new XMLHttpRequest();
      xhr.open('POST', API + '/api/files' + (parentId ? `?parentId=${parentId}` : ''));
      xhr.upload.onprogress = (e) => e.lengthComputable && onProgress(e.loaded / e.total);
      xhr.onload = () => {
        if (xhr.status >= 200 && xhr.status < 300) return resolve();
        let msg = `Upload failed (${xhr.status})`;
        try { const j = JSON.parse(xhr.responseText); msg = j.detail || j.title || msg; } catch {}
        reject(new Error(msg));
      };
      xhr.onerror = () => reject(new Error('Cannot reach Drive-Service'));
      xhr.send(fd);
    });
  }

  /* ---------- Image loading (fetch as blob, so it works across ports) ---------- */
  const blobCache = new Map();   // id -> Promise<objectURL>
  function imageUrl(it) {
    if (!blobCache.has(it.id)) {
      const p = fetch(`${API}/api/files/${it.id}`)
        .then((r) => { if (!r.ok) throw new Error('bad'); return r.blob(); })
        .then((b) => URL.createObjectURL(new Blob([b], { type: it.mediaType || b.type || 'application/octet-stream' })));
      p.catch(() => blobCache.delete(it.id));
      blobCache.set(it.id, p);
    }
    return blobCache.get(it.id);
  }
  // load thumbnails only when they scroll into view
  const thumbObserver = ('IntersectionObserver' in window) ? new IntersectionObserver((entries) => {
    entries.forEach((en) => {
      if (!en.isIntersecting) return;
      thumbObserver.unobserve(en.target);
      const { it, thumb } = en.target._img;
      imageUrl(it).then((url) => {
        const img = el('img', { class: 'pic', alt: '', loading: 'lazy', src: url });
        thumb.classList.add('has-img'); thumb.replaceChildren(img);
      }).catch(() => {});
    });
  }, { rootMargin: '200px' }) : null;

  /* ---------- Loading + rendering ---------- */
  async function load() {
    state.loading = true; state.error = null; render();
    try { state.items = await listItems(cur().id); }
    catch (e) { state.error = e.message; state.items = []; }
    state.loading = false; render();
  }

  function visibleItems() {
    let list = state.items.filter((it) => {
      const c = category(it);
      if (state.section === 'all') return true;
      return c === state.section;
    });
    if (state.q) list = list.filter((it) => it.name.toLowerCase().includes(state.q));
    const by = {
      name: (a, b) => a.name.localeCompare(b.name, undefined, { numeric: true, sensitivity: 'base' }),
      new:  (a, b) => new Date(b.createdAt) - new Date(a.createdAt),
      size: (a, b) => b.size - a.size,
    }[state.sort];
    return list.sort((a, b) => (a.kind === b.kind ? by(a, b) : a.kind === 'FOLDER' ? -1 : 1));
  }

  function el(tag, attrs = {}, ...kids) {
    const n = document.createElement(tag);
    for (const [k, v] of Object.entries(attrs)) {
      if (k === 'class') n.className = v;
      else if (k === 'html') n.innerHTML = v;
      else if (k.startsWith('on')) n.addEventListener(k.slice(2), v);
      else if (v !== false && v != null) n.setAttribute(k, v === true ? '' : v);
    }
    kids.flat().forEach((c) => c != null && n.append(c.nodeType ? c : document.createTextNode(c)));
    return n;
  }

  function renderSections() {
    const counts = {};
    state.items.forEach((it) => { const c = category(it); counts[c] = (counts[c] || 0) + 1; });
    const nav = $('#sections'); nav.replaceChildren();
    SECTIONS.forEach((s) => {
      const n = s.key === 'all' ? state.items.length : (counts[s.key] || 0);
      nav.append(el('button', {
        class: 'sec', type: 'button', 'aria-current': state.section === s.key ? 'true' : 'false',
        onclick: () => { state.section = s.key; closeMenu(); render(); },
      }, el('span', { html: s.icon }), s.label, el('span', { class: 'n' }, String(n))));
    });
    const files = state.items.filter((i) => i.kind === 'FILE');
    const total = files.reduce((a, b) => a + (b.size || 0), 0);
    $('#sideFoot').replaceChildren(
      el('div', {}, el('b', {}, String(files.length)), files.length === 1 ? ' file here' : ' files here'),
      el('div', {}, fmtSize(total), ' in this folder'));
  }

  function renderCrumbs() {
    const c = $('#crumbs'); c.replaceChildren();
    state.stack.forEach((f, i) => {
      const last = i === state.stack.length - 1;
      if (i) c.append(el('i', { 'aria-hidden': 'true' }, '/'));
      c.append(el('button', {
        type: 'button', 'aria-current': last ? 'page' : false,
        onclick: () => { if (!last) { state.stack = state.stack.slice(0, i + 1); state.q = ''; $('#search').value = ''; load(); } },
      }, f.name));
    });
  }

  /* ---------- Image previews ---------- */
  const previewCache = new Map();   // id -> object URL
  const previewObserver = 'IntersectionObserver' in window
    ? new IntersectionObserver((entries) => {
        entries.forEach((en) => {
          if (!en.isIntersecting) return;
          previewObserver.unobserve(en.target);
          loadPreview(en.target);
        });
      }, { rootMargin: '200px' })
    : null;

  async function loadPreview(thumb) {
    const { id, type } = thumb.dataset;
    try {
      let url = previewCache.get(id);
      if (!url) {
        const res = await request(`/api/files/${id}`);
        const blob = await res.blob();
        // Drive-Service sends application/octet-stream, so give the blob its real image type.
        url = URL.createObjectURL(new Blob([blob], { type }));
        previewCache.set(id, url);
      }
      const img = el('img', { src: url, alt: '' });
      img.onload = () => { thumb.replaceChildren(img); };   // keep the PNG label until the picture is ready
    } catch { /* keep the file-type label */ }
  }

  function attachPreview(thumb, it) {
    if (it.status && it.status !== 'READY') return;
    const type = it.mediaType && it.mediaType.startsWith('image/') ? it.mediaType : `image/${ext(it.name) === 'jpg' ? 'jpeg' : ext(it.name) === 'svg' ? 'svg+xml' : ext(it.name)}`;
    thumb.dataset.id = it.id; thumb.dataset.type = type; thumb.classList.add('has-preview');
    if (previewObserver) previewObserver.observe(thumb); else loadPreview(thumb);
  }

  function card(it) {
    const isFolder = it.kind === 'FOLDER';
    const cat = category(it);
    const thumb = el('div', { class: 'thumb' });
    if (isFolder) thumb.innerHTML = I.folderFill;
    else {
      const [bg, fg] = TONES[cat];
      thumb.style.setProperty('--tint', bg); thumb.style.setProperty('--tone', fg);
      thumb.append(el('span', { class: 'ext' }, (ext(it.name) || 'file').slice(0, 4).toUpperCase()));
      if (cat === 'images') attachPreview(thumb, it);
    }
    const isImage = !isFolder && cat === 'images' && (!it.status || it.status === 'READY');
    if (isImage) { thumb._img = null; }
    const sub = isFolder ? `Folder · ${fmtDate(it.createdAt)}` : `${fmtSize(it.size)} · ${fmtDate(it.createdAt)}`;
    const acts = el('div', { class: 'acts' });
    if (!isFolder) acts.append(el('button', {
      type: 'button', title: 'Download', 'aria-label': `Download ${it.name}`, html: I.download,
      onclick: (e) => { e.stopPropagation(); download(it); },
    }));
    acts.append(el('button', {
      type: 'button', class: 'del', title: 'Delete', 'aria-label': `Delete ${it.name}`, html: I.trash,
      onclick: (e) => { e.stopPropagation(); confirmDelete(it); },
    }));

    const nameEl = el('span', { class: 'name', title: it.name }, it.name);
    const subEl = el('span', { class: 'sub' }, sub);
    if (it.status && it.status !== 'READY') subEl.append(el('span', { class: 'badge' }, it.status === 'PENDING' ? 'Uploading' : 'Deleting'));

    const c = el('article', {
      class: 'card' + (isFolder ? ' is-folder' : ''),
      tabindex: isFolder ? '0' : false,
      role: isFolder ? 'button' : false,
      'aria-label': isFolder ? `Open folder ${it.name}` : false,
    }, thumb, el('div', { class: 'meta' }, nameEl, subEl), acts);
    if (!isFolder && cat === 'media' && canPreview(it)) {
      const k = kindOf(it);
      thumb.classList.add('is-av'); thumb.prepend(el('span', { html: k === 'video' ? I.play : I.note }));
      c.classList.add('is-media'); c.tabIndex = 0; c.title = k === 'video' ? 'Double-click to play' : 'Double-click to listen';
      c.addEventListener('dblclick', () => openViewer(it));
      c.addEventListener('keydown', (e) => { if (e.target === c && e.key === 'Enter') openViewer(it); });
    }
    if (isImage) {
      c.classList.add('is-image'); c.tabIndex = 0; c.title = 'Double-click to preview';
      thumb._img = { it, thumb };
      if (thumbObserver) thumbObserver.observe(thumb); else imageUrl(it).then((u) => { thumb.classList.add('has-img'); thumb.replaceChildren(el('img', { class: 'pic', alt: '', src: u })); });
      c.addEventListener('dblclick', () => openViewer(it));
      c.addEventListener('keydown', (e) => { if (e.target === c && e.key === 'Enter') openViewer(it); });
    }
    if (isFolder) {
      const open = () => { state.stack.push({ id: it.id, name: it.name }); state.q = ''; $('#search').value = ''; load(); };
      c.addEventListener('click', open);
      c.addEventListener('keydown', (e) => { if (e.target === c && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); open(); } });
    }
    return c;
  }

  function render() {
    renderSections(); renderCrumbs();
    const sec = SECTIONS.find((s) => s.key === state.section);
    $('#title').textContent = state.section === 'all' ? (state.stack.length > 1 ? cur().name : 'All files') : sec.title;
    const wrap = $('#items');
    wrap.className = 'items ' + state.view;
    $('#gridBtn').setAttribute('aria-pressed', state.view === 'grid');
    $('#listBtn').setAttribute('aria-pressed', state.view === 'list');
    $('#dropWhere').textContent = `Into ${cur().name === 'SkyNest' ? 'your root folder' : cur().name}`;

    if (state.loading) {
      $('#subtitle').textContent = 'Loading…';
      wrap.replaceChildren(...Array.from({ length: 6 }, () => el('div', { class: 'skeleton' })));
      return;
    }
    if (state.error) {
      $('#subtitle').textContent = '';
      wrap.replaceChildren(el('div', { class: 'errbox' }, el('b', {}, "Couldn't load your files"), state.error,
        el('div', {}, el('button', { type: 'button', onclick: load }, 'Try again'))));
      return;
    }
    const list = visibleItems();
    $('#subtitle').textContent = `${list.length} ${list.length === 1 ? 'item' : 'items'}` + (state.q ? ` matching “${state.q}”` : '');
    if (!list.length) { wrap.replaceChildren(emptyState()); return; }
    wrap.replaceChildren(...list.map(card));
  }

  function emptyState() {
    const filtering = state.q || state.section !== 'all';
    const box = el('div', { class: 'empty' }, el('div', { html: I.nest }));
    if (filtering) {
      box.append(el('h2', {}, 'Nothing here'),
        el('p', {}, state.q ? 'No names match your search in this folder.' : 'This folder has nothing in this section yet.'));
    } else {
      box.append(el('h2', {}, 'This folder is empty'),
        el('p', {}, 'Drop files anywhere on this page, or choose them from your device.'),
        el('button', { class: 'btn', type: 'button', onclick: () => $('#fileInput').click() }, 'Upload files'));
    }
    return box;
  }

  /* ---------- Actions ---------- */
  function download(it) {
    const a = el('a', { href: `${API}/api/files/${it.id}`, download: it.name });
    document.body.append(a); a.click(); a.remove();
    toast(`Downloading ${it.name}`);
  }

  function confirmDelete(it) {
    const dlg = $('#deleteDlg');
    $('#delTitle').textContent = `Delete ${it.kind === 'FOLDER' ? 'folder' : 'file'}?`;
    $('#delText').textContent = it.kind === 'FOLDER'
      ? `“${it.name}” will be deleted. This can't be undone.`
      : `“${it.name}” will be deleted permanently.`;
    dlg.returnValue = '';
    dlg.onclose = async () => {
      if (dlg.returnValue !== 'ok') return;
      previewCache.delete(it.id);
      try { await deleteItem(it.id); toast(`Deleted ${it.name}`); }
      catch (e) { toast(e.message, true); }
      load();
    };
    dlg.showModal();
  }

  function newFolder() {
    const dlg = $('#folderDlg'), input = $('#folderName');
    input.value = ''; dlg.returnValue = '';
    dlg.onclose = async () => {
      const name = input.value.trim();
      if (dlg.returnValue !== 'ok' || !name) return;
      try { await createFolder(name, cur().id); toast(`Created folder ${name}`); }
      catch (e) { toast(e.message, true); }
      load();
    };
    dlg.showModal(); input.focus();
  }

  async function uploadMany(files) {
    files = [...files];
    if (!files.length) return;
    const parent = cur().id;
    const tray = $('#tray'); tray.hidden = false; tray.replaceChildren(el('h3', {}, 'Uploads'));
    let ok = 0;
    for (const f of files) {
      const bar = el('i'), status = el('span', {}, 'Waiting');
      const row = el('div', { class: 'up' }, el('div', { class: 'row' }, el('span', { title: f.name }, f.name), status), el('div', { class: 'bar' }, bar));
      tray.append(row);
      if (f.size > MAX_BYTES) { row.classList.add('fail'); status.textContent = 'Over 10 MB'; bar.style.width = '100%'; continue; }
      try {
        status.textContent = '0%';
        await uploadFile(f, parent, (p) => { bar.style.width = p * 100 + '%'; status.textContent = Math.round(p * 100) + '%'; });
        bar.style.width = '100%'; status.textContent = 'Done'; row.classList.add('done'); ok++;
      } catch (e) { row.classList.add('fail'); status.textContent = 'Failed'; row.title = e.message; toast(`${f.name}: ${e.message}`, true); }
    }
    if (ok) toast(`Uploaded ${ok} ${ok === 1 ? 'file' : 'files'}`);
    load();
    setTimeout(() => { tray.hidden = true; }, 4000);
  }

  /* ---------- Preview viewer (images, video, audio) ---------- */
  let viewList = [], viewIdx = 0;
  function stopMedia() {
    for (const id of ['#viewVideo', '#viewAudio']) {
      const m = $(id); m.pause(); m.removeAttribute('src'); m.load();
    }
    $('#viewImg').removeAttribute('src');
  }
  function openViewer(it) {
    viewList = visibleItems().filter(canPreview);
    viewIdx = Math.max(0, viewList.findIndex((i) => i.id === it.id));
    showViewer();
    const dlg = $('#viewer'); if (!dlg.open) dlg.showModal();
  }
  async function showViewer() {
    const it = viewList[viewIdx], my = viewIdx, kind = kindOf(it);
    const img = $('#viewImg'), vid = $('#viewVideo'), aud = $('#viewAudio');
    stopMedia();
    img.hidden = kind !== 'image'; vid.hidden = kind !== 'video'; $('#viewAudioBox').hidden = kind !== 'audio';
    img.alt = it.name; $('#viewScroll').scrollTop = 0;
    $('#viewName').textContent = it.name;
    $('#viewMeta').textContent = `${fmtSize(it.size)} · ${fmtDate(it.createdAt)}` + (viewList.length > 1 ? ` · ${viewIdx + 1} of ${viewList.length}` : '');
    $('#viewPrev').hidden = $('#viewNext').hidden = viewList.length < 2;
    try {
      const url = await imageUrl(it);
      if (my !== viewIdx) return;
      if (kind === 'image') img.src = url;
      else { const m = kind === 'video' ? vid : aud; m.src = url; m.play().catch(() => {}); }
    } catch { toast("Couldn't open this file", true); }
  }
  for (const id of ['#viewVideo', '#viewAudio'])
    $(id).addEventListener('error', (e) => {
      if (e.target.getAttribute('src')) toast("This browser can't play this format. Use Download instead.", true);
    });
  const stepViewer = (d) => { viewIdx = (viewIdx + d + viewList.length) % viewList.length; showViewer(); };
  $('#viewClose').onclick = () => $('#viewer').close();
  $('#viewer').addEventListener('close', stopMedia);
  $('#viewPrev').onclick = () => stepViewer(-1);
  $('#viewNext').onclick = () => stepViewer(1);
  $('#viewDl').onclick = () => download(viewList[viewIdx]);
  $('#viewer').addEventListener('click', (e) => { if (e.target === $('#viewer')) $('#viewer').close(); });
  $('#viewer').addEventListener('keydown', (e) => {
    if (viewList.length < 2 || e.target.matches('video,audio')) return;
    if (e.key === 'ArrowLeft') stepViewer(-1); else if (e.key === 'ArrowRight') stepViewer(1);
  });

  let toastTimer;
  function toast(msg, isErr) {
    const t = el('div', { class: 'toast' + (isErr ? ' err' : '') }, msg);
    $('#toasts').append(t);
    setTimeout(() => t.remove(), isErr ? 5000 : 2600);
  }

  /* ---------- Wiring ---------- */
  const openMenu = () => { $('#side').classList.add('open'); $('#scrim').classList.add('on'); };
  const closeMenu = () => { $('#side').classList.remove('open'); $('#scrim').classList.remove('on'); };

  $('#menuBtn').onclick = openMenu;
  $('#scrim').onclick = closeMenu;
  $('#uploadBtn').onclick = () => { closeMenu(); $('#fileInput').click(); };
  $('#newFolderBtn').onclick = () => { closeMenu(); newFolder(); };
  $('#fileInput').onchange = (e) => { uploadMany(e.target.files); e.target.value = ''; };
  $('#search').oninput = (e) => { state.q = e.target.value.trim().toLowerCase(); render(); };
  $('#sort').onchange = (e) => { state.sort = e.target.value; render(); };
  $('#gridBtn').onclick = () => { state.view = 'grid'; localStorage.setItem('sn.view', 'grid'); render(); };
  $('#listBtn').onclick = () => { state.view = 'list'; localStorage.setItem('sn.view', 'list'); render(); };

  // drag & drop upload
  let depth = 0;
  const hasFiles = (e) => e.dataTransfer && [...e.dataTransfer.types].includes('Files');
  window.addEventListener('dragenter', (e) => { if (hasFiles(e)) { depth++; $('#dropveil').classList.add('on'); } });
  window.addEventListener('dragleave', (e) => { if (hasFiles(e) && --depth <= 0) { depth = 0; $('#dropveil').classList.remove('on'); } });
  window.addEventListener('dragover', (e) => { if (hasFiles(e)) e.preventDefault(); });
  window.addEventListener('drop', (e) => {
    if (!hasFiles(e)) return;
    e.preventDefault(); depth = 0; $('#dropveil').classList.remove('on');
    uploadMany(e.dataTransfer.files);
  });

  load();
})();