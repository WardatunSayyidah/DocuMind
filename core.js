/* DocuMind core: utilities, state, persistence (claude db + IndexedDB cache), UI primitives */
'use strict';
var DM = window.DM = {};
(function () {
  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => Array.from(r.querySelectorAll(s));
  const esc = v => String(v ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const uid = (p = '') => p + Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
  const TZ = 'Asia/Jakarta';
  const fmtDate = (ts, withTime) => {
    if (!ts) return '–';
    const o = { timeZone: TZ, day: 'numeric', month: 'short', year: 'numeric' };
    if (withTime) Object.assign(o, { hour: '2-digit', minute: '2-digit' });
    return new Intl.DateTimeFormat('id-ID', o).format(new Date(ts)) + (withTime ? ' WIB' : '');
  };
  const fmtRel = ts => {
    if (!ts) return '–';
    const d = (Date.now() - ts) / 1000;
    if (d < 60) return 'baru saja';
    if (d < 3600) return Math.floor(d / 60) + ' menit lalu';
    if (d < 86400) return Math.floor(d / 3600) + ' jam lalu';
    if (d < 86400 * 7) return Math.floor(d / 86400) + ' hari lalu';
    return fmtDate(ts);
  };
  const fmtNum = n => new Intl.NumberFormat('id-ID').format(n || 0);
  const fmtBytes = b => {
    if (!b && b !== 0) return '–';
    const u = ['B', 'KB', 'MB', 'GB']; let i = 0; let v = b;
    while (v >= 1024 && i < u.length - 1) { v /= 1024; i++; }
    return (i ? v.toFixed(v < 10 ? 1 : 0).replace('.', ',') : v) + ' ' + u[i];
  };
  const sleep = ms => new Promise(r => setTimeout(r, ms));

  /* ---------- icons (simple stroke icons) ---------- */
  const IP = {
    dash: '<rect x="3" y="3" width="7" height="9" rx="1.5"/><rect x="14" y="3" width="7" height="5" rx="1.5"/><rect x="14" y="12" width="7" height="9" rx="1.5"/><rect x="3" y="16" width="7" height="5" rx="1.5"/>',
    lib: '<path d="M4 4h5l2 2h9v13a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1z"/>',
    chat: '<path d="M4 5h16v11H9l-5 4z"/><path d="M8 9h8M8 12h5"/>',
    col: '<rect x="3" y="4" width="18" height="5" rx="1"/><path d="M5 9v10h14V9M10 13h4"/>',
    hist: '<circle cx="12" cy="12" r="8.5"/><path d="M12 7v5l3 2"/>',
    set: '<circle cx="12" cy="12" r="3"/><path d="M12 2v3M12 19v3M2 12h3M19 12h3M4.9 4.9l2.1 2.1M17 17l2.1 2.1M4.9 19.1 7 17M17 7l2.1-2.1"/>',
    up: '<path d="M12 16V4M7 9l5-5 5 5"/><path d="M4 16v3a1 1 0 0 0 1 1h14a1 1 0 0 0 1-1v-3"/>',
    search: '<circle cx="11" cy="11" r="7"/><path d="m20 20-4-4"/>',
    file: '<path d="M6 3h8l5 5v13H6z"/><path d="M14 3v5h5"/>',
    trash: '<path d="M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13"/>',
    edit: '<path d="M4 20h4L19 9l-4-4L4 16z"/>',
    x: '<path d="M6 6l12 12M18 6 6 18"/>',
    sun: '<circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M2 12h2M20 12h2M5 5l1.5 1.5M17.5 17.5 19 19M5 19l1.5-1.5M17.5 6.5 19 5"/>',
    moon: '<path d="M20 14.5A8 8 0 0 1 9.5 4 8 8 0 1 0 20 14.5z"/>',
    send: '<path d="M4 12 20 4l-6 16-3-7z"/>',
    copy: '<rect x="8" y="8" width="12" height="12" rx="2"/><path d="M16 8V5a1 1 0 0 0-1-1H5a1 1 0 0 0-1 1v10a1 1 0 0 0 1 1h3"/>',
    eye: '<path d="M2 12s4-7 10-7 10 7 10 7-4 7-10 7S2 12 2 12z"/><circle cx="12" cy="12" r="3"/>',
    open: '<path d="M14 4h6v6M20 4l-9 9"/><path d="M18 14v5a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V7a1 1 0 0 1 1-1h5"/>',
    expand: '<path d="M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5"/>',
    left: '<path d="m15 5-7 7 7 7"/>', right: '<path d="m9 5 7 7-7 7"/>',
    plus: '<path d="M12 5v14M5 12h14"/>', minus: '<path d="M5 12h14"/>',
    tag: '<path d="M3 12V4h8l10 10-8 8z"/><circle cx="7.5" cy="8.5" r="1.3"/>',
    folder: '<path d="M3 6h6l2 2h10v11H3z"/>',
    spark: '<path d="M12 3l2 6 6 2-6 2-2 6-2-6-6-2 6-2z"/>',
    info: '<circle cx="12" cy="12" r="9"/><path d="M12 11v6M12 7.5v.5"/>',
    stop: '<rect x="6" y="6" width="12" height="12" rx="2"/>',
    back: '<path d="M10 6 4 12l6 6M4 12h16"/>',
    more: '<circle cx="5" cy="12" r="1.4"/><circle cx="12" cy="12" r="1.4"/><circle cx="19" cy="12" r="1.4"/>',
    check: '<path d="m5 12 5 5 9-10"/>',
    scan: '<path d="M4 8V4h4M16 4h4v4M20 16v4h-4M8 20H4v-4M7 12h10"/>',
    panel: '<rect x="3" y="4" width="18" height="16" rx="2"/><path d="M15 4v16"/>'
  };
  const icon = (n, cls = '') => `<svg class="ic ${cls}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${IP[n] || ''}</svg>`;

  /* ---------- lazy libraries (shipped as own files) ---------- */
  const libs = {};
  const loadScript = src => libs[src] || (libs[src] = new Promise((res, rej) => {
    const s = document.createElement('script'); s.src = src; s.onload = res;
    s.onerror = () => { delete libs[src]; rej(new Error('Gagal memuat ' + src)); };
    document.head.appendChild(s);
  }));
  const pdfLib = async () => {
    await loadScript('pdf.min.js');
    const p = window.pdfjsLib;
    if (!p.GlobalWorkerOptions.workerSrc) p.GlobalWorkerOptions.workerSrc = new URL('pdf.worker.min.js', location.href).href;
    return p;
  };
  const splitLib = async () => { await loadScript('pdf-lib.min.js'); return window.PDFLib; };
  const zipLib = async () => { await loadScript('jszip.min.js'); return window.JSZip; };
  const xlsxLib = async () => { await loadScript('xlsx.core.min.js'); return window.XLSX; };

  /* ---------- state ---------- */
  const DEFAULT_CATS = ['Pekerjaan', 'Pendidikan', 'Penelitian', 'Keuangan', 'Regulasi & Kebijakan', 'Referensi', 'Personal', 'Lainnya'];
  const S = {
    db: null, assets: null, sample: null, ready: false, offline: false,
    docs: new Map(),      // id -> meta
    text: new Map(),      // id -> [{n,label,text,ocr}]
    settings: { cats: DEFAULT_CATS.map((n, i) => ({ id: 'c' + (i + 1), name: n })), folders: [], ocrAuto: true, theme: 'auto' },
    settingsLoaded: false,
    activity: { searches: [] },
    chats: new Map(), cols: new Map(),
    route: 'dashboard', view: {},
    listeners: new Set()
  };
  const BASE = 'dm/main';
  const emit = what => S.listeners.forEach(f => { try { f(what); } catch (e) { console.error(e); } });

  /* ---------- IndexedDB text cache (speed only; db is source of truth) ---------- */
  let idbP = null;
  const idb = () => idbP || (idbP = new Promise(res => {
    try {
      const r = indexedDB.open('documind-cache', 1);
      r.onupgradeneeded = () => r.result.createObjectStore('text');
      r.onsuccess = () => res(r.result); r.onerror = () => res(null);
    } catch (e) { res(null); }
  }));
  const cacheGet = async k => { if (window.DM_LOCAL) return null; const d = await idb(); if (!d) return null; return new Promise(r => { try { const q = d.transaction('text').objectStore('text').get(k); q.onsuccess = () => r(q.result || null); q.onerror = () => r(null); } catch (e) { r(null); } }); };
  const cachePut = async (k, v) => { if (window.DM_LOCAL) return; const d = await idb(); if (!d) return; try { d.transaction('text', 'readwrite').objectStore('text').put(v, k); } catch (e) { } };
  const cacheDel = async k => { const d = await idb(); if (!d) return; try { d.transaction('text', 'readwrite').objectStore('text').delete(k); } catch (e) { } };

  /* ---------- db helpers ---------- */
  const plain = o => JSON.parse(JSON.stringify(o));
  async function dbSet(path, data) {
    if (!S.db) throw new Error('Penyimpanan belum tersedia');
    try { await S.db.doc(path).set(plain(data)); }
    catch (e) {
      if (e && e.code === 'unavailable') { await sleep(600 + Math.random() * 800); return S.db.doc(path).set(plain(data)); }
      if (e && e.code === 'quota_exceeded') toast('Penyimpanan penuh: hapus beberapa dokumen terlebih dahulu.', 'err');
      throw e;
    }
  }
  async function dbDel(path) { if (S.db) await S.db.doc(path).delete(); }

  // chunk pages into docs <= ~180KB
  function chunkPages(pages) {
    const out = []; let cur = []; let size = 0;
    for (const p of pages) {
      const sz = (p.text || '').length * 1.15 + 60;
      if (cur.length && size + sz > 180000) { out.push(cur); cur = []; size = 0; }
      cur.push(p); size += sz;
    }
    if (cur.length) out.push(cur);
    return out;
  }
  async function saveText(id, pages) {
    const meta = S.docs.get(id);
    const chunks = chunkPages(pages);
    for (let i = 0; i < chunks.length; i++) {
      await dbSet(`${BASE}/docs/${id}/chunks/c${String(i).padStart(3, '0')}`, { i, pages: chunks[i] });
    }
    // remove leftover chunks from an older, longer version
    const old = meta?.chunks || 0;
    for (let i = chunks.length; i < old; i++) await dbDel(`${BASE}/docs/${id}/chunks/c${String(i).padStart(3, '0')}`);
    S.text.set(id, pages);
    return chunks.length;
  }
  async function loadText(meta) {
    const key = meta.id + ':' + (meta.rev || 0);
    const c = await cacheGet(key);
    if (c && Array.isArray(c)) { S.text.set(meta.id, c); return c; }
    const snap = await S.db.collection(`${BASE}/docs/${meta.id}/chunks`).get();
    const pages = [];
    snap.docs.map(d => d.data()).sort((a, b) => a.i - b.i).forEach(d => pages.push(...(d.pages || [])));
    S.text.set(meta.id, pages);
    cachePut(key, pages);
    return pages;
  }
  async function saveMeta(meta) {
    S.docs.set(meta.id, meta);
    await dbSet(`${BASE}/docs/${meta.id}`, meta);
    emit('docs');
  }
  async function deleteDoc(id) {
    const m = S.docs.get(id); if (!m) return;
    for (let i = 0; i < (m.chunks || 0); i++) await dbDel(`${BASE}/docs/${id}/chunks/c${String(i).padStart(3, '0')}`);
    if (m.assetId && S.assets) { try { await S.assets.delete(m.assetId); } catch (e) { console.warn(e); } }
    for (const p of m.assetParts || []) if (p.id !== m.assetId && S.assets) { try { await S.assets.delete(p.id); } catch (e) { console.warn(e); } }
    await dbDel(`${BASE}/docs/${id}`);
    cacheDel(id + ':' + (m.rev || 0));
    S.docs.delete(id); S.text.delete(id);
    for (const c of S.cols.values()) if (c.ids.includes(id)) { c.ids = c.ids.filter(x => x !== id); await dbSet(`${BASE}/cols/${c.id}`, c); }
    emit('docs');
  }
  async function saveSettings() { await dbSet(`${BASE}/meta/settings`, S.settings); emit('settings'); }
  let actTimer = null;
  function logSearch(q, mode, hits) {
    const a = S.activity.searches || (S.activity.searches = []);
    a.unshift({ q: String(q).slice(0, 200), mode, hits, at: Date.now() });
    S.activity.searches = a.slice(0, 40);
    emit('activity');
    clearTimeout(actTimer);
    actTimer = setTimeout(() => dbSet(`${BASE}/meta/activity`, S.activity).catch(console.warn), 1200);
  }
  async function touchOpened(id) {
    const m = S.docs.get(id); if (!m) return;
    m.openedAt = Date.now();
    try { await S.db.doc(`${BASE}/docs/${id}`).update({ openedAt: m.openedAt }); } catch (e) { }
    emit('docs');
  }
  async function saveChat(c) { c.updatedAt = Date.now(); S.chats.set(c.id, c); await dbSet(`${BASE}/chats/${c.id}`, c); emit('chats'); }
  async function deleteChat(id) { S.chats.delete(id); await dbDel(`${BASE}/chats/${id}`); emit('chats'); }
  async function saveCol(c) { S.cols.set(c.id, c); await dbSet(`${BASE}/cols/${c.id}`, c); emit('cols'); }
  async function deleteCol(id) { S.cols.delete(id); await dbDel(`${BASE}/cols/${id}`); emit('cols'); }

  const assetUrl = async m => S.assets && S.assets.urlFor ? S.assets.urlFor(m.assetId) : (m.assetUrl || '/_blob/' + m.assetId);
  const catName = id => (S.settings.cats.find(c => c.id === id) || {}).name || 'Lainnya';
  const docsArr = () => Array.from(S.docs.values());
  const extLabel = e => String(e || '').toUpperCase();
  const unitWord = m => ({ slide: 'slide', sheet: 'sheet', section: 'bagian', image: 'gambar' }[m?.basis] || 'halaman');
  const pageWord = (m, n) => {
    const w = unitWord(m);
    return w.charAt(0).toUpperCase() + w.slice(1) + ' ' + n;
  };

  /* ---------- toasts & modal ---------- */
  function toast(msg, kind = '') {
    const t = document.createElement('div'); t.className = 'toast ' + kind; t.textContent = msg;
    $('#toasts').appendChild(t);
    setTimeout(() => { t.classList.add('out'); setTimeout(() => t.remove(), 400); }, kind === 'err' ? 6000 : 3200);
  }
  let modalResolve = null;
  function modal({ title, body, ok = 'Simpan', cancel = 'Batal', danger = false, wide = false, onOpen }) {
    const m = $('#modal');
    m.innerHTML = `<div class="mbg" data-x></div><form class="mbox ${wide ? 'wide' : ''}" novalidate>
      <header><h3>${esc(title)}</h3><button type="button" class="icon-btn" data-x aria-label="Tutup">${icon('x')}</button></header>
      <div class="mbody">${body}</div>
      <footer>${cancel ? `<button type="button" class="ghost" data-x>${esc(cancel)}</button>` : ''}${ok ? `<button type="submit" class="${danger ? 'danger' : 'primary'}">${esc(ok)}</button>` : ''}</footer></form>`;
    m.hidden = false;
    return new Promise(res => {
      modalResolve = res;
      const f = $('form', m);
      const close = v => { m.hidden = true; m.innerHTML = ''; modalResolve = null; res(v); };
      $$('[data-x]', m).forEach(b => b.addEventListener('click', () => close(null)));
      f.addEventListener('submit', e => { e.preventDefault(); close(new FormData(f)); });
      m.onkeydown = e => { if (e.key === 'Escape') close(null); };
      const first = $('input,select,textarea', f); if (first) setTimeout(() => first.focus(), 30);
      onOpen && onOpen(f);
    });
  }
  const confirmBox = (title, text, ok = 'Hapus') => modal({ title, body: `<p>${esc(text)}</p>`, ok, danger: true }).then(v => !!v);

  async function copyText(t) {
    try { await navigator.clipboard.writeText(t); toast('Disalin ke clipboard'); }
    catch (e) {
      const ta = document.createElement('textarea'); ta.value = t; document.body.appendChild(ta); ta.select();
      let ok = false; try { ok = document.execCommand('copy'); } catch (x) { }
      ta.remove(); toast(ok ? 'Disalin ke clipboard' : 'Browser menolak menyalin. Pilih teks lalu salin manual.', ok ? '' : 'err');
    }
  }

  Object.defineProperty(DM, 'ASK', { get: () => S.sample ? 'Tanya AI' : 'Tanya dokumen' });
  Object.assign(DM, {
    $, $$, esc, uid, fmtDate, fmtRel, fmtNum, fmtBytes, sleep, icon, S, BASE, emit, loadScript, pdfLib, splitLib, zipLib, xlsxLib,
    dbSet, dbDel, saveText, loadText, saveMeta, deleteDoc, saveSettings, logSearch, touchOpened, saveChat, deleteChat, saveCol, deleteCol,
    catName, assetUrl, docsArr, extLabel, unitWord, pageWord, toast, modal, confirmBox, copyText, DEFAULT_CATS, cachePut
  });
})();
