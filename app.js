/* DocuMind app: theme, routing, event delegation, boot */
'use strict';
(function () {
  const { S, $, $$, esc, icon, V, C, W, Q } = DM;
  const NAV = [['dashboard', 'Dashboard', 'dash'], ['library', 'Document Library', 'lib'], ['chat', window.DM_LOCAL ? 'Tanya Dokumen' : 'AI Chat', 'chat'], ['collections', 'Collections', 'col'], ['history', 'History', 'hist'], ['setelan', 'Settings', 'set']];
  const SHORT = { dashboard: 'Beranda', library: 'Library', chat: 'Chat', collections: 'Koleksi', history: 'Riwayat', setelan: 'Setelan' };

  DM.applyTheme = () => {
    const t = S.settings.theme; const r = document.documentElement;
    if (t === 'light' || t === 'dark') r.dataset.theme = t; else if (S.hostTheme) r.dataset.theme = S.hostTheme; else delete r.dataset.theme;
    const dark = r.dataset.theme ? r.dataset.theme === 'dark' : matchMedia('(prefers-color-scheme: dark)').matches;
    $('#themeBtn').innerHTML = icon(dark ? 'sun' : 'moon') + (dark ? ' Mode terang' : ' Mode gelap');
  };
  S.hostTheme = document.documentElement.dataset.theme || null;

  function drawNav() {
    const r = S.route === 'baca' ? (S.view.viewer?.from || 'library') : S.route === 'cari' ? 'dashboard' : S.route;
    $('#nav').innerHTML = NAV.map(([h, l, i]) => `<a href="#${h}" class="${r === h ? 'on' : ''}">${icon(i)}<span>${l}</span>${h === 'library' ? `<span class="cnt">${S.docs.size}</span>` : ''}</a>`).join('');
    $('#bottom').innerHTML = NAV.map(([h, , i]) => `<a href="#${h}" class="${r === h ? 'on' : ''}">${icon(i)}<span>${SHORT[h]}</span></a>`).join('');
  }

  function route() {
    const h = (location.hash || '#dashboard').slice(1);
    S.route = ['dashboard', 'library', 'chat', 'collections', 'history', 'setelan', 'cari', 'baca'].includes(h) ? h : 'dashboard';
    if (S.route !== 'chat' && S.route !== 'library') V.closePanel();
    if (S.route === 'chat' && !$('#panel').hidden && !$('#panel').querySelector('[data-act=closePanel]')) V.closePanel();
    drawNav();
    if (!S.ready) return;
    ({ dashboard: V.dashboard, library: V.library, chat: C.render, collections: V.collections, history: V.history, setelan: V.settings, cari: V.search, baca: W.render })[S.route]();
    if (!['chat', 'baca'].includes(S.route)) window.scrollTo(0, 0);
  }
  addEventListener('hashchange', route);

  // re-render on data change without losing focus in inputs
  let rr = null;
  S.listeners.add(what => {
    drawNav();
    clearTimeout(rr);
    rr = setTimeout(() => {
      const focused = document.activeElement && /INPUT|TEXTAREA|SELECT/.test(document.activeElement.tagName) && document.activeElement.closest('#main');
      if (!$('#modal').hidden) return;
      if (S.route === 'library') { if (what === 'docs') V.drawTable(); return; }
      if (focused || S.route === 'chat' || S.route === 'baca' || S.route === 'cari') return;
      route();
    }, 150);
  });

  /* ---------- delegated actions ---------- */
  document.addEventListener('click', async e => {
    const b = e.target.closest('[data-act]'); if (!b) return;
    const a = b.dataset.act; const id = b.dataset.id;
    const act = {
      nav: () => { location.hash = b.dataset.to; },
      pick: () => $('#filePick').click(),
      open: () => W.open(id, +b.dataset.page || 1, { q: b.dataset.q || '' }),
      info: () => V.docPanel(id),
      closePanel: () => V.closePanel(),
      editDoc: () => V.editDoc(id),
      delDoc: () => V.delDocs([id]),
      ocr: () => V.runOcr(id),
      chatDoc: () => C.start({ mode: 'docs', ids: [id] }),
      chatSel: () => C.start({ mode: 'docs', ids: Array.from(V.libState.sel) }),
      chatCol: () => C.start({ mode: 'col', col: id }),
      toCol: () => V.addToCol(),
      moveSel: () => V.moveSel(),
      delSel: () => V.delDocs(Array.from(V.libState.sel)),
      clearSel: () => { V.libState.sel.clear(); V.drawTable(); },
      newFolder: () => V.newFolder(),
      newCol: () => V.editCol(null),
      editCol: () => V.editCol(id),
      delCol: async () => { if (await DM.confirmBox('Hapus koleksi?', 'Dokumen di dalamnya tidak ikut terhapus.')) DM.deleteCol(id); },
      filterCat: () => { Object.assign(V.libState, { cat: id, folder: '' }); location.hash = 'library'; },
      filterFolder: () => { Object.assign(V.libState, { folder: b.dataset.f, cat: '' }); location.hash = 'library'; },
      newChat: () => C.start({ mode: 'all' }),
      openChat: () => C.open(id),
      delChat: async () => { if (await DM.confirmBox('Hapus percakapan?', 'Percakapan ini akan dihapus permanen.')) DM.deleteChat(id); },
      clearSearches: async () => { S.activity.searches = []; await DM.dbSet(DM.BASE + '/meta/activity', S.activity); DM.emit('activity'); },
      rerun: () => { const q = b.dataset.q; const mo = b.dataset.mode; if (mo === 'chat') { S.view.prefill = q; C.start({ mode: 'all' }); } else { S.view.search = { q, mode: mo === 'semantic' ? 'semantic' : 'keyword' }; if (location.hash === '#cari') V.search(); else location.hash = 'cari'; } },
      semantic: () => { S.view.search = { q: $('#dashQ')?.value.trim() || '', mode: 'semantic' }; location.hash = 'cari'; },
      pickScope: () => C.pickScope(),
      refPanel: () => { if ($('#panel').hidden) C.refPanel(); else V.closePanel(); },
      sugg: () => C.sugg(b.dataset.q),
      retry: () => C.retry(+b.dataset.i),
      copyAns: () => C.copy(+b.dataset.i),
      srcPage: () => C.srcPage(+b.dataset.i, +b.dataset.s, +b.dataset.q),
      ctx: () => C.ctx(+b.dataset.i, +b.dataset.s, +b.dataset.q),
      vback: () => W.back(), vprev: () => W.step(-1), vnext: () => W.step(1), vzin: () => W.zoom(0.25), vzout: () => W.zoom(-0.25),
      vgo: () => W.go(+b.dataset.page), vhit: () => W.hit(+b.dataset.d), vmode: () => W.mode(b.dataset.m), vclearfind: () => W.clearFind(),
      backup: async () => {
        DM.toast('Menyiapkan backup…');
        const blob = await window.DMLocal.exportAll(); const a = document.createElement('a');
        a.href = URL.createObjectURL(blob); a.download = 'documind-backup-' + new Date().toLocaleDateString('sv-SE', { timeZone: 'Asia/Jakarta' }) + '.json';
        document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 5000);
      },
      restore: () => {
        const inp = $('#restoreFile'); inp.onchange = async () => {
          const f = inp.files[0]; inp.value = ''; if (!f) return;
          if (!await DM.confirmBox('Restore dari backup?', 'Semua data DocuMind di browser ini akan diganti dengan isi file backup "' + f.name + '".', 'Restore')) return;
          try { await window.DMLocal.importAll(f); DM.toast('Restore berhasil, memuat ulang…'); setTimeout(() => location.reload(), 800); }
          catch (e) { DM.toast('Restore gagal: ' + (e.message || e), 'err'); }
        }; inp.click();
      },
      renCat: () => V.renCat(id), delCat: () => V.delCat(id), renFolder: () => V.renFolder(b.dataset.f), delFolder: () => V.delFolder(b.dataset.f)
    }[a];
    if (act) { e.preventDefault(); try { await act(); } catch (err) { console.error(err); DM.toast('Gagal: ' + (err?.message || err?.code || err), 'err'); } }
  });
  $('#filePick').addEventListener('change', e => { const fs = Array.from(e.target.files || []); e.target.value = ''; if (S.route !== 'library') location.hash = 'library'; setTimeout(() => V.enqueue(fs), 50); });
  $('#filePick').accept = DM.X.accept;
  $('#themeBtn').addEventListener('click', async () => {
    const r = document.documentElement; const dark = r.dataset.theme ? r.dataset.theme === 'dark' : matchMedia('(prefers-color-scheme: dark)').matches;
    S.settings.theme = dark ? 'light' : 'dark'; DM.applyTheme(); if (S.db) DM.saveSettings().catch(() => { });
  });
  // allow dropping files anywhere
  addEventListener('dragover', e => { if (e.dataTransfer?.types?.includes('Files')) e.preventDefault(); });
  addEventListener('drop', e => { if (e.target.closest && e.target.closest('#drop')) return; if (e.dataTransfer?.files?.length) { e.preventDefault(); if (S.route !== 'library') location.hash = 'library'; setTimeout(() => V.enqueue(Array.from(e.dataTransfer.files)), 60); } });
  addEventListener('claude:export', e => e.detail?.setRows?.('#ltable', DM.docsArr().map(m => ({ Nama: m.name, Kategori: DM.catName(m.cat), Folder: m.folder || '', Tag: (m.tags || []).join(', '), Format: DM.extLabel(m.ext), Halaman: m.pages, Ukuran: DM.fmtBytes(m.size), Diupload: DM.fmtDate(m.uploadedAt) }))));

  /* ---------- boot ---------- */
  const note = t => { $('#syncNote').textContent = t; };
  async function boot() {
    DM.applyTheme(); drawNav();
    const cl = window.claude;
    const timer = setTimeout(() => { if (!S.ready) note('Penyimpanan belum bisa dijangkau…'); }, 10000);
    const [db, assets, sample] = cl ? await Promise.all(['db', 'assets', 'sample'].map(n => cl.use(n).catch(() => null))) : [null, null, null];
    S.db = db; S.assets = assets; S.sample = sample;
    if (!db) { clearTimeout(timer); S.ready = true; S.offline = true; note('Penyimpanan tidak tersedia di tampilan ini'); route(); DM.toast('Penyimpanan tidak tersedia: buka DocuMind dari akun Claude Anda agar data tersimpan.', 'err'); return; }
    try {
      const [docs, settings, act, chats, cols] = await Promise.all([
        db.collection(DM.BASE + '/docs').get(), db.doc(DM.BASE + '/meta/settings').get(), db.doc(DM.BASE + '/meta/activity').get(),
        db.collection(DM.BASE + '/chats').get(), db.collection(DM.BASE + '/cols').get()
      ]);
      clearTimeout(timer);
      docs.docs.forEach(d => { const m = { ...d.data() }; m.id = d.id; S.docs.set(d.id, m); });
      if (settings.exists) { S.settings = { ...S.settings, ...settings.data() }; S.settingsLoaded = true; }
      if (act.exists) S.activity = { searches: [...(act.data().searches || [])] };
      chats.docs.forEach(d => S.chats.set(d.id, JSON.parse(JSON.stringify(d.data()))));
      cols.docs.forEach(d => { const c = { ...d.data(), id: d.id }; c.ids = [...(c.ids || [])]; S.cols.set(d.id, c); });
      DM.applyTheme();
    } catch (e) { console.error(e); clearTimeout(timer); note('Gagal memuat data: ' + (e.code || e.message)); }
    S.ready = true; route();
    // load page text for search index
    const metas = DM.docsArr(); let done = 0;
    if (metas.length) note(`Mengindeks 0/${metas.length} dokumen`);
    for (let i = 0; i < metas.length; i += 4) {
      await Promise.all(metas.slice(i, i + 4).map(m => DM.loadText(m).catch(e => console.warn('text', m.id, e)).then(() => { done++; note(`Mengindeks ${done}/${metas.length} dokumen`); })));
    }
    Q.markDirty(); Q.ensure();
    note(metas.length ? `${S.docs.size} dokumen siap dicari` : 'Tersimpan di akun Anda');
    if (S.route === 'chat') C.render();
  }
  boot();
})();
