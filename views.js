/* DocuMind views: dashboard, search, library (+upload), collections, history, settings, side panel */
'use strict';
(function () {
  const { S, $, $$, esc, icon, fmtDate, fmtRel, fmtNum, fmtBytes, Q, X } = DM;
  const V = DM.V = {};
  const main = () => $('#main');
  const kindBadge = m => `<span class="fbadge" data-k="${esc(m.kind)}">${esc(DM.extLabel(m.ext).slice(0, 4))}</span>`;
  const pagesLabel = m => `${fmtNum(m.pages)} ${DM.unitWord(m)}`;
  const go = h => { location.hash = h; };
  V.kindBadge = kindBadge;

  /* ---------------- side panel ---------------- */
  V.panel = html => { const p = $('#panel'); p.innerHTML = html; p.hidden = false; $('#app').classList.add('with-panel'); };
  V.closePanel = () => { const p = $('#panel'); p.hidden = true; p.innerHTML = ''; $('#app').classList.remove('with-panel'); };
  V.docPanel = id => {
    const m = S.docs.get(id); if (!m) return;
    const cols = Array.from(S.cols.values()).filter(c => c.ids.includes(id)).map(c => c.name);
    V.panel(`<div class="panelhead"><h3 class="sp">Informasi dokumen</h3><button class="icon-btn" data-act="closePanel" aria-label="Tutup">${icon('x')}</button></div>
      <div class="row" style="margin-bottom:12px">${kindBadge(m)}<b style="overflow-wrap:anywhere">${esc(m.name)}</b></div>
      <div class="kv"><span>Kategori</span><span>${esc(DM.catName(m.cat))}</span><span>Folder</span><span>${esc(m.folder || '–')}</span>
      <span>Format</span><span>${esc(DM.extLabel(m.ext))}</span><span>Ukuran</span><span>${fmtBytes(m.size)}</span>
      <span>Jumlah</span><span>${pagesLabel(m)}</span><span>Diupload</span><span>${fmtDate(m.uploadedAt, true)}</span>
      <span>Dibuka</span><span>${m.openedAt ? fmtRel(m.openedAt) : 'belum pernah'}</span><span>Teks</span><span>${fmtNum(m.chars)} karakter</span>
      ${m.ocrPages?.length ? `<span>OCR</span><span>${m.ocrPages.length} halaman dibaca dengan OCR</span>` : ''}
      ${cols.length ? `<span>Koleksi</span><span>${esc(cols.join(', '))}</span>` : ''}</div>
      ${m.tags?.length ? `<div class="tags" style="margin-bottom:12px">${m.tags.map(t => `<span class="chip">${esc(t)}</span>`).join('')}</div>` : ''}
      ${V.docNotes(m)}
      <div class="grid" style="gap:8px;margin-top:14px">
        <button class="primary" data-act="open" data-id="${esc(id)}">${icon('eye')} Buka dokumen</button>
        <button class="ghost" data-act="chatDoc" data-id="${esc(id)}">${icon('chat')} ${DM.ASK} tentang dokumen ini</button>
        <button class="ghost" data-act="editDoc" data-id="${esc(id)}">${icon('edit')} Ubah nama, kategori, tag</button>
        ${m.lowPages?.length && m.kind === 'pdf' && S.sample ? `<button class="ghost" data-act="ocr" data-id="${esc(id)}">${icon('scan')} Jalankan OCR (${m.lowPages.length} halaman)</button>` : ''}
        <button class="ghost" data-act="delDoc" data-id="${esc(id)}">${icon('trash')} Hapus</button>
      </div>`);
  };
  V.docNotes = m => {
    const n = [];
    if (m.basis === 'section') n.push('Format ini tidak punya halaman tetap, jadi teks dibagi per bagian (±3.000 karakter). Nomor yang ditampilkan adalah nomor bagian.');
    if (m.kind === 'docx' && m.basis === 'page') n.push(m.pageSource === 'Word layout' ? `Nomor halaman diambil dari tata letak terakhir yang disimpan Word${m.declaredPages ? ` (Word mencatat ${m.declaredPages} halaman)` : ''}.` : 'Nomor halaman berdasarkan page break di dokumen.');
    if (m.basis === 'sheet') n.push('Setiap sheet dihitung sebagai satu bagian; sheet besar dipecah per kelompok baris.');
    if (m.assetParts?.length > 1) n.push(`File asli disimpan dalam ${m.assetParts.length} bagian karena lebih dari 50 MB. Nomor halaman tetap sesuai dokumen asli.`);
    if (m.assetNote) n.push(m.assetNote);
    else if (!m.assetId && !window.DM_LOCAL) n.push('File asli tidak bisa disimpan untuk format ini, jadi viewer menampilkan teks hasil ekstraksi per halaman.');
    if (m.lowPages?.length) n.push(S.sample ? `${m.lowPages.length} halaman belum punya teks (kemungkinan hasil scan). Jalankan OCR agar bisa dicari.` : `${m.lowPages.length} halaman tidak punya teks (kemungkinan hasil scan), jadi tidak bisa dicari. Gunakan PDF yang sudah di-OCR.`);
    return n.length ? `<div class="note plain small">${n.map(esc).join('<br>')}</div>` : '';
  };

  /* ---------------- dashboard ---------------- */
  V.dashboard = () => {
    const docs = DM.docsArr();
    const pages = docs.reduce((a, m) => a + (m.pages || 0), 0);
    const cats = new Set(docs.map(m => m.cat));
    const opened = docs.filter(m => m.openedAt).sort((a, b) => b.openedAt - a.openedAt).slice(0, 5);
    const uploaded = docs.slice().sort((a, b) => b.uploadedAt - a.uploadedAt).slice(0, 5);
    const searches = (S.activity.searches || []).slice(0, 8);
    const row = (m, sub) => `<button class="li" data-act="open" data-id="${esc(m.id)}">${kindBadge(m)}<div class="sp"><div class="t">${esc(m.name)}</div><div class="m">${sub}</div></div>${icon('right')}</button>`;
    const byCat = S.settings.cats.map(c => ({ c, n: docs.filter(m => m.cat === c.id).length })).filter(x => x.n).sort((a, b) => b.n - a.n);
    const maxC = Math.max(1, ...byCat.map(x => x.n));
    main().className = '';
    main().innerHTML = `
      <section class="hero">
        <div>
          <h1>Perpustakaan pengetahuan pribadi Anda</h1>
          <p>${S.sample ? 'Cari nama, kategori, atau isi dokumen. Untuk pertanyaan, AI menjawab hanya dari dokumen Anda lengkap dengan halaman dan kutipan.' : 'Cari nama, kategori, atau isi dokumen. Ajukan pertanyaan untuk menemukan halaman dan kutipan aslinya. Semua data tersimpan di browser ini.'}</p>
          <form class="sbox" id="dashSearch"><input id="dashQ" name="q" placeholder="Cari dokumen atau isi…" autocomplete="off" aria-label="Cari"><button class="acc" type="submit">${icon('search')} Cari</button></form>
        </div>
        <div class="stack3">
          <button class="mini" data-act="nav" data-to="library">${icon('up')}<span><b>Upload dokumen</b><small>PDF, Word, PowerPoint, Excel, teks, gambar scan</small></span></button>
          <button class="mini" data-act="nav" data-to="chat">${icon('chat')}<span><b>${S.sample ? 'Tanya AI' : 'Tanya Dokumen'}</b><small>${S.sample ? 'Jawaban dengan nomor halaman & kutipan asli' : 'Temukan halaman & kutipan yang menjawab pertanyaan'}</small></span></button>
          ${S.sample ? `<button class="mini" data-act="semantic">${icon('spark')}<span><b>Pencarian semantik</b><small>Temukan pembahasan meski kata-katanya berbeda</small></span></button>` : `<button class="mini" data-act="nav" data-to="setelan">${icon('set')}<span><b>Backup data</b><small>Simpan cadangan atau pindahkan ke perangkat lain</small></span></button>`}
        </div>
      </section>
      <div class="grid g4">
        <div class="kpi dark"><div class="l">Total dokumen</div><div class="v">${fmtNum(docs.length)}</div></div>
        <div class="kpi"><div class="l">Total halaman tersimpan</div><div class="v">${fmtNum(pages)}</div></div>
        <div class="kpi"><div class="l">Kategori terpakai</div><div class="v">${fmtNum(cats.size)}<span class="muted small"> / ${S.settings.cats.length}</span></div></div>
        <div class="kpi"><div class="l">Pencarian tercatat</div><div class="v">${fmtNum((S.activity.searches || []).length)}</div></div>
      </div>
      <div class="grid g3 sec" style="margin-top:16px">
        <div class="card"><h3>Terakhir dibuka</h3><div class="list">${opened.map(m => row(m, 'Dibuka ' + fmtRel(m.openedAt))).join('') || '<div class="empty small">Belum ada dokumen yang dibuka.</div>'}</div></div>
        <div class="card"><h3>Terakhir diupload</h3><div class="list">${uploaded.map(m => row(m, esc(DM.catName(m.cat)) + ' · ' + fmtRel(m.uploadedAt))).join('') || '<div class="empty small">Belum ada dokumen. Mulai dari Document Library.</div>'}</div></div>
        <div class="card"><h3>Aktivitas pencarian terbaru</h3><div class="list">${searches.map(s => `<button class="li" data-act="rerun" data-q="${esc(s.q)}" data-mode="${esc(s.mode)}">${icon(s.mode === 'chat' ? 'chat' : s.mode === 'semantic' ? 'spark' : 'search')}<div class="sp"><div class="t">${esc(s.q)}</div><div class="m">${{ chat: window.DM_LOCAL ? 'Tanya Dokumen' : 'AI Chat', semantic: 'Semantik', keyword: 'Keyword' }[s.mode] || s.mode} · ${fmtRel(s.at)}${s.hits != null ? ' · ' + s.hits + ' hasil' : ''}</div></div></button>`).join('') || '<div class="empty small">Belum ada pencarian.</div>'}</div></div>
      </div>
      ${byCat.length ? `<div class="card sec"><h3>Dokumen per kategori</h3>${byCat.map(x => `<div class="row" style="margin:6px 0;flex-wrap:nowrap"><span style="width:170px;flex:none" class="small">${esc(x.c.name)}</span><div class="sp" style="background:var(--panel2);border-radius:6px;height:12px"><div style="width:${(x.n / maxC * 100).toFixed(1)}%;height:100%;background:var(--acc);border-radius:6px"></div></div><b style="width:32px;text-align:right">${x.n}</b></div>`).join('')}</div>` : ''}`;
    $('#dashSearch').addEventListener('submit', e => { e.preventDefault(); const q = $('#dashQ').value.trim(); if (q) { S.view.search = { q, mode: 'keyword' }; go('cari'); } });
  };

  /* ---------------- search page (keyword + semantic) ---------------- */
  V.search = () => {
    const st = S.view.search || (S.view.search = { q: '', mode: 'keyword' });
    if (!S.sample) st.mode = 'keyword';
    main().className = '';
    main().innerHTML = `<div class="ph"><div><h1>Pencarian</h1><div class="sub">${S.sample ? 'Keyword mencari kata/frasa persis (pakai tanda kutip untuk frasa). Semantik memakai AI untuk mencari berdasarkan makna.' : 'Mencari kata di nama dan isi semua dokumen. Pakai tanda kutip untuk frasa persis.'}</div></div></div>
      <form id="sForm" class="toolbar">${S.sample ? `<div class="tabs" role="tablist"><button type="button" data-mode="keyword" class="${st.mode === 'keyword' ? 'on' : ''}">${icon('search')} Keyword</button><button type="button" data-mode="semantic" class="${st.mode === 'semantic' ? 'on' : ''}">${icon('spark')} Semantik AI</button></div>` : ''}
      <input id="sQ" value="${esc(st.q)}" placeholder="${st.mode === 'semantic' ? 'Mis. apa penyebab inflasi?' : 'Kata atau "frasa persis"'}" aria-label="Kueri">
      <select id="sScope" aria-label="Cakupan"><option value="">Semua dokumen</option>${DM.docsArr().sort((a, b) => a.name.localeCompare(b.name)).map(m => `<option value="${esc(m.id)}" ${st.doc === m.id ? 'selected' : ''}>${esc(m.name)}</option>`).join('')}</select>
      <button class="acc" type="submit">Cari</button></form><div id="sOut"></div>`;
    $$('#sForm [data-mode]').forEach(b => b.addEventListener('click', () => { st.mode = b.dataset.mode; st.q = $('#sQ').value; V.search(); }));
    $('#sForm').addEventListener('submit', e => { e.preventDefault(); st.q = $('#sQ').value.trim(); st.doc = $('#sScope').value || null; runSearch(); });
    if (st.q && st.auto !== false) runSearch();
  };
  let semCtl = 0;
  async function runSearch() {
    const st = S.view.search; const out = $('#sOut'); if (!st.q) return;
    const ids = st.doc ? [st.doc] : null;
    if (st.mode === 'keyword') {
      const lib = Q.library(st.q);
      const hits = Q.keyword(st.q, { docIds: ids, limit: 150 });
      DM.logSearch(st.q, 'keyword', hits.length);
      const byDoc = new Map(); hits.forEach(h => { if (!byDoc.has(h.d)) byDoc.set(h.d, []); byDoc.get(h.d).push(h); });
      const nameHits = ids ? [] : lib.docs;
      out.innerHTML = `${nameHits.length ? `<div class="card"><h3>Cocok di nama, kategori, folder, atau tag (${nameHits.length})</h3><div class="list">${nameHits.map(m => `<button class="li" data-act="open" data-id="${esc(m.id)}">${kindBadge(m)}<div class="sp"><div class="t">${esc(m.name)}</div><div class="m">${esc(DM.catName(m.cat))}${m.folder ? ' · ' + esc(m.folder) : ''}</div></div></button>`).join('')}</div></div>` : ''}
        <div class="card sec"><h3>Ditemukan di isi: ${hits.length} halaman di ${byDoc.size} dokumen</h3>
        ${Array.from(byDoc).map(([d, hs]) => { const m = S.docs.get(d); return `<div class="res"><div class="row"><b>${esc(m.name)}</b><span class="chip">${hs.length} halaman</span><span class="sp"></span><button class="link" data-act="chatDoc" data-id="${esc(d)}">${DM.ASK}</button></div>
          ${hs.slice(0, 12).map(h => { const p = Q.pageOf(d, h.n); return `<div class="row" style="align-items:flex-start;flex-wrap:nowrap;margin-top:8px"><button class="ghost" style="min-width:88px" data-act="open" data-id="${esc(d)}" data-page="${h.n}" data-q="${esc(st.q)}">${esc(DM.pageWord(m, h.n))}</button><div class="snip sp">${Q.highlight(Q.snippet(p.text, Q.fold(p.text).indexOf(h.needles[0])), h.needles)} <span class="muted small">(${h.count}×)</span></div></div>`; }).join('')}
          ${hs.length > 12 ? `<div class="muted small" style="margin-top:6px">+${hs.length - 12} halaman lain. Buka dokumen dan pakai pencarian di viewer untuk semua hasil.</div>` : ''}</div>`; }).join('') || `<div class="empty">Tidak ada halaman yang memuat kata tersebut.${S.sample ? ' Coba pencarian Semantik AI.' : ' Coba sinonim atau istilah bahasa Inggris.'}</div>`}</div>`;
      return;
    }
    if (!S.sample) { out.innerHTML = '<div class="note">Pencarian semantik butuh akses Claude, yang tidak tersedia di tampilan ini.</div>'; return; }
    const my = ++semCtl;
    out.innerHTML = `<div class="card"><div class="status"><span class="dots"><i></i><i></i><i></i></span><span id="semSt">Memulai…</span></div></div>`;
    try {
      const r = await DM.AI.semantic(st.q, ids || DM.docsArr().map(m => m.id).filter(id => S.text.has(id)), t => { const e = $('#semSt'); if (e) e.textContent = t; });
      if (my !== semCtl) return;
      DM.logSearch(st.q, 'semantic', r.results.length);
      out.innerHTML = `<div class="card"><h3>${r.results.length} bagian relevan secara makna</h3>
        <div class="muted small" style="margin-bottom:8px">Istilah yang dicari AI: ${r.terms.slice(1).map(t => `<span class="chip">${esc(t)}</span>`).join(' ')}</div>
        ${r.results.map(h => { const m = S.docs.get(h.p.d); const txt = Q.passageText(h.p); return `<div class="res"><div class="row"><b>${esc(m.name)}</b><span class="chip acc">${esc(DM.pageWord(m, h.p.n))}</span>${h.ai ? `<span class="chip ${h.ai.score >= 3 ? 'ok' : ''}">${h.ai.score >= 3 ? 'Sangat relevan' : 'Relevan'}</span>` : ''}<span class="sp"></span><button class="link" data-act="open" data-id="${esc(h.p.d)}" data-page="${h.p.n}">Lihat halaman</button></div>
          <div class="snip">${Q.highlight(txt.replace(/\s+/g, ' ').slice(0, 420) + (txt.length > 420 ? '…' : ''), r.terms.flatMap(t => Q.words(t)).filter(w => w.length > 3 && !Q.STOP.has(w)))}</div>${h.ai?.why ? `<div class="why">${esc(h.ai.why)}</div>` : ''}</div>`; }).join('') || '<div class="empty">Tidak ada bagian yang relevan ditemukan di dokumen Anda.</div>'}
        ${r.judged === false ? '<div class="warnline">AI tidak menilai relevansi; hasil diurutkan dari kecocokan istilah.</div>' : ''}</div>`;
    } catch (e) { if (my === semCtl) out.innerHTML = `<div class="note">${esc(V.aiErr(e))}</div>`; }
  }
  V.aiErr = e => ({
    not_granted: 'Akses ke Claude belum diizinkan atau ditolak di tampilan ini. Muat ulang halaman lalu izinkan saat diminta.',
    rate_limited: e.reason === 'usage_limit' ? 'Batas pemakaian Claude Anda sedang tercapai. Coba lagi nanti.' : 'Terlalu banyak permintaan. Tunggu sebentar lalu coba lagi.',
    sampling_disabled: 'Claude tidak tersedia untuk akun ini.', session_expired: 'Sesi berakhir. Silakan masuk lagi.',
    prompt_too_large: 'Konteks terlalu besar. Persempit pilihan dokumen atau pertanyaan.', invalid_json: 'Jawaban AI tidak terbaca. Coba kirim ulang.',
    no_docs: 'Belum ada dokumen yang dipilih atau dokumen masih diproses.', refused: 'AI menolak permintaan ini. Coba ubah pertanyaan.',
    cancelled: 'Dihentikan.'
  }[e?.code] || ('Terjadi gangguan: ' + (e?.message || 'coba lagi.')));

  /* ---------------- library ---------------- */
  const lib = { q: '', cat: '', fmt: '', folder: '', tag: '', sort: 'new', sel: new Set() };
  V.libState = lib;
  V.library = () => {
    const docs = DM.docsArr();
    const folders = Array.from(new Set(docs.map(m => m.folder).filter(Boolean).concat(S.settings.folders || []))).sort();
    const tags = Array.from(new Set(docs.flatMap(m => m.tags || []))).sort();
    main().className = '';
    main().innerHTML = `<div class="ph"><div><h1>Document Library</h1><div class="sub" id="libSub">${fmtNum(docs.length)} dokumen · ${fmtNum(docs.reduce((a, m) => a + (m.pages || 0), 0))} halaman · ${fmtBytes(docs.reduce((a, m) => a + (m.size || 0), 0))}</div></div>
      <div class="act"><button class="ghost" data-act="newFolder">${icon('folder')} Folder baru</button><button class="acc" data-act="pick">${icon('up')} Upload</button></div></div>
      <div class="drop" id="drop" tabindex="0" role="button" aria-label="Upload file">${icon('up')}<b>Tarik & lepas file di sini</b><span class="muted small">atau klik untuk memilih. Bisa banyak file sekaligus: PDF, DOCX, PPTX, XLSX/XLS/CSV, TXT/MD, ODT/ODP, HTML, PNG/JPG (scan).</span>
        <div class="row" style="justify-content:center;margin-top:12px" id="upOpts"><label class="small">Kategori <select id="upCat" style="width:auto;min-height:36px;padding:4px 8px">${S.settings.cats.map(c => `<option value="${esc(c.id)}" ${c.id === (lib.upCat || 'c8') ? 'selected' : ''}>${esc(c.name)}</option>`).join('')}</select></label>
        <label class="small">Folder <input id="upFolder" list="folderList" value="${esc(lib.upFolder || lib.folder || '')}" placeholder="(tanpa folder)" style="width:170px;min-height:36px;padding:4px 8px"></label></div></div>
      <datalist id="folderList">${folders.map(f => `<option value="${esc(f)}">`).join('')}</datalist>
      <div class="queue" id="queue"></div>
      <div class="toolbar">
        <input id="lq" value="${esc(lib.q)}" placeholder="Cari nama, tag, atau isi…" aria-label="Cari di library">
        <select id="lcat" aria-label="Kategori"><option value="">Semua kategori</option>${S.settings.cats.map(c => `<option value="${esc(c.id)}" ${lib.cat === c.id ? 'selected' : ''}>${esc(c.name)}</option>`).join('')}</select>
        <select id="lfmt" aria-label="Format"><option value="">Semua format</option>${Array.from(new Set(docs.map(m => m.ext))).sort().map(e => `<option ${lib.fmt === e ? 'selected' : ''} value="${esc(e)}">${esc(DM.extLabel(e))}</option>`).join('')}</select>
        ${tags.length ? `<select id="ltag" aria-label="Tag"><option value="">Semua tag</option>${tags.map(t => `<option ${lib.tag === t ? 'selected' : ''}>${esc(t)}</option>`).join('')}</select>` : ''}
        <select id="lsort" aria-label="Urutkan"><option value="new">Terbaru diupload</option><option value="old" ${lib.sort === 'old' ? 'selected' : ''}>Terlama</option><option value="name" ${lib.sort === 'name' ? 'selected' : ''}>Nama A–Z</option><option value="open" ${lib.sort === 'open' ? 'selected' : ''}>Terakhir dibuka</option><option value="pages" ${lib.sort === 'pages' ? 'selected' : ''}>Halaman terbanyak</option><option value="size" ${lib.sort === 'size' ? 'selected' : ''}>Ukuran terbesar</option></select>
      </div>
      ${folders.length ? `<div class="folders"><button data-folder="" class="${lib.folder ? '' : 'on'}">Semua folder</button>${folders.map(f => `<button data-folder="${esc(f)}" class="${lib.folder === f ? 'on' : ''}">${icon('folder')} ${esc(f)} <span class="muted">${docs.filter(m => m.folder === f).length}</span></button>`).join('')}</div>` : ''}
      <div id="bulk"></div>
      <div class="card" style="padding:6px 10px" id="ltable"></div>`;
    bindLibrary(); drawTable(); drawQueue();
  };
  function filtered() {
    let arr = DM.docsArr();
    if (lib.cat) arr = arr.filter(m => m.cat === lib.cat);
    if (lib.fmt) arr = arr.filter(m => m.ext === lib.fmt);
    if (lib.folder) arr = arr.filter(m => m.folder === lib.folder);
    if (lib.tag) arr = arr.filter(m => (m.tags || []).includes(lib.tag));
    let contentHits = null;
    if (lib.q.trim()) {
      const f = Q.fold(lib.q);
      const hits = Q.keyword(lib.q, { limit: 2000 }); contentHits = new Map(); hits.forEach(h => contentHits.set(h.d, (contentHits.get(h.d) || 0) + 1));
      arr = arr.filter(m => Q.fold([m.name, (m.tags || []).join(' '), DM.catName(m.cat), m.folder].join(' ')).includes(f) || contentHits.has(m.id));
    }
    const s = { new: (a, b) => b.uploadedAt - a.uploadedAt, old: (a, b) => a.uploadedAt - b.uploadedAt, name: (a, b) => a.name.localeCompare(b.name, 'id'), open: (a, b) => (b.openedAt || 0) - (a.openedAt || 0), pages: (a, b) => b.pages - a.pages, size: (a, b) => b.size - a.size }[lib.sort];
    return { arr: arr.sort(s), contentHits };
  }
  function drawTable() {
    const el = $('#ltable'); if (!el) return;
    const { arr, contentHits } = filtered();
    const all = DM.docsArr(); const sub = $('#libSub'); if (sub) sub.textContent = `${fmtNum(all.length)} dokumen · ${fmtNum(all.reduce((a, m) => a + (m.pages || 0), 0))} halaman · ${fmtBytes(all.reduce((a, m) => a + (m.size || 0), 0))}`;
    if (!arr.length) { el.innerHTML = `<div class="empty"><h3>${S.docs.size ? 'Tidak ada dokumen yang cocok' : 'Library masih kosong'}</h3>${S.docs.size ? 'Ubah filter atau kata pencarian.' : 'Upload dokumen pertama Anda di atas. Teks setiap halaman akan diekstrak agar bisa dicari' + (S.sample ? ' dan ditanyakan ke AI.' : ' dan ditanyakan lewat Tanya Dokumen.')}</div>`; drawBulk(); return; }
    el.innerHTML = `<table class="stack"><thead><tr><th style="width:30px"><input type="checkbox" class="check" id="selAll" aria-label="Pilih semua" ${arr.every(m => lib.sel.has(m.id)) ? 'checked' : ''}></th><th>Nama</th><th>Kategori</th><th>Tag</th><th>Format</th><th>Ukuran</th><th>Halaman</th><th>Diupload</th><th></th></tr></thead><tbody>
      ${arr.map(m => `<tr class="${lib.sel.has(m.id) ? 'sel' : ''}"><td><input type="checkbox" class="check" data-sel="${esc(m.id)}" ${lib.sel.has(m.id) ? 'checked' : ''} aria-label="Pilih ${esc(m.name)}"></td>
        <td class="first"><div class="tname" data-act="info" data-id="${esc(m.id)}">${kindBadge(m)}<div><b>${esc(m.name)}</b><span class="muted small">${m.folder ? icon('folder') + ' ' + esc(m.folder) : ''}${contentHits?.has(m.id) ? ` · cocok di ${contentHits.get(m.id)} halaman` : ''}${m.lowPages?.length ? ` · <span class="chip warn">${m.lowPages.length} hlm tanpa teks</span>` : ''}</span></div></div></td>
        <td>${esc(DM.catName(m.cat))}</td><td><div class="tags">${(m.tags || []).map(t => `<span class="chip">${esc(t)}</span>`).join('')}</div></td>
        <td>${esc(DM.extLabel(m.ext))}</td><td>${fmtBytes(m.size)}</td><td>${pagesLabel(m)}</td><td>${fmtDate(m.uploadedAt)}</td>
        <td><div class="acts"><button class="icon-btn" title="Buka" aria-label="Buka" data-act="open" data-id="${esc(m.id)}">${icon('eye')}</button><button class="icon-btn" title="${DM.ASK}" aria-label="${DM.ASK}" data-act="chatDoc" data-id="${esc(m.id)}">${icon('chat')}</button><button class="icon-btn" title="Ubah" aria-label="Ubah" data-act="editDoc" data-id="${esc(m.id)}">${icon('edit')}</button><button class="icon-btn" title="Hapus" aria-label="Hapus" data-act="delDoc" data-id="${esc(m.id)}">${icon('trash')}</button></div></td></tr>`).join('')}
      </tbody></table>`;
    $('#selAll').addEventListener('change', e => { arr.forEach(m => e.target.checked ? lib.sel.add(m.id) : lib.sel.delete(m.id)); drawTable(); });
    $$('[data-sel]', el).forEach(c => c.addEventListener('change', () => { c.checked ? lib.sel.add(c.dataset.sel) : lib.sel.delete(c.dataset.sel); c.closest('tr').classList.toggle('sel', c.checked); drawBulk(); }));
    drawBulk();
  }
  V.drawTable = drawTable;
  function drawBulk() {
    const b = $('#bulk'); if (!b) return;
    for (const id of lib.sel) if (!S.docs.has(id)) lib.sel.delete(id);
    b.innerHTML = lib.sel.size ? `<div class="note row" style="margin-bottom:10px"><b>${lib.sel.size} dipilih</b><span class="sp"></span><button class="primary" data-act="chatSel">${icon('chat')} ${DM.ASK}</button><button class="ghost" data-act="toCol">${icon('col')} Tambah ke koleksi</button><button class="ghost" data-act="moveSel">${icon('folder')} Pindah folder/kategori</button><button class="ghost" data-act="delSel">${icon('trash')} Hapus</button><button class="link" data-act="clearSel">Batal</button></div>` : '';
  }
  function bindLibrary() {
    const drop = $('#drop');
    drop.addEventListener('click', e => { if (e.target.closest('#upOpts')) return; $('#filePick').click(); });
    drop.addEventListener('keydown', e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); $('#filePick').click(); } });
    ['dragenter', 'dragover'].forEach(t => drop.addEventListener(t, e => { e.preventDefault(); drop.classList.add('over'); }));
    ['dragleave', 'drop'].forEach(t => drop.addEventListener(t, e => { e.preventDefault(); drop.classList.remove('over'); }));
    drop.addEventListener('drop', e => V.enqueue(Array.from(e.dataTransfer.files || [])));
    $('#upCat').addEventListener('change', e => lib.upCat = e.target.value);
    $('#upFolder').addEventListener('input', e => lib.upFolder = e.target.value);
    let t; $('#lq').addEventListener('input', e => { clearTimeout(t); t = setTimeout(() => { lib.q = e.target.value; drawTable(); }, 220); });
    $('#lcat').addEventListener('change', e => { lib.cat = e.target.value; drawTable(); });
    $('#lfmt').addEventListener('change', e => { lib.fmt = e.target.value; drawTable(); });
    $('#ltag')?.addEventListener('change', e => { lib.tag = e.target.value; drawTable(); });
    $('#lsort').addEventListener('change', e => { lib.sort = e.target.value; drawTable(); });
    $$('[data-folder]').forEach(b => b.addEventListener('click', () => { lib.folder = b.dataset.folder; V.library(); }));
  }

  /* ---------------- upload queue ---------------- */
  const queue = []; let running = false;
  V.enqueue = files => {
    if (!files.length) return;
    if (!S.db) { DM.toast('Penyimpanan belum siap. Tunggu sebentar lalu coba lagi.', 'err'); return; }
    const cat = $('#upCat')?.value || lib.upCat || 'c8'; const folder = ($('#upFolder')?.value || '').trim();
    for (const f of files) queue.push({ id: DM.uid('q'), file: f, cat, folder, st: 'Menunggu', pct: 0, state: 'wait' });
    drawQueue(); pump();
  };
  function drawQueue() {
    const el = $('#queue'); if (!el) return;
    const vis = queue.filter(q => q.state !== 'gone');
    el.innerHTML = vis.map(q => `<div class="qi ${q.state}">${icon(q.state === 'done' ? 'check' : q.state === 'err' ? 'x' : 'file')}<div class="sp"><div class="row" style="gap:6px"><b style="overflow-wrap:anywhere">${esc(q.file.name)}</b><span class="muted small">${fmtBytes(q.file.size)}</span></div><div class="small">${esc(q.st)}</div>${q.state === 'run' || q.state === 'wait' ? `<div class="bar"><i style="width:${q.pct}%"></i></div>` : ''}</div>${q.state === 'done' || q.state === 'err' ? `<button class="icon-btn" data-act="qx" data-id="${q.id}" aria-label="Tutup">${icon('x')}</button>` : ''}</div>`).join('');
    $$('[data-act=qx]', el).forEach(b => b.addEventListener('click', e => { e.stopPropagation(); const q = queue.find(x => x.id === b.dataset.id); if (q) q.state = 'gone'; drawQueue(); }));
  }
  async function pump() {
    if (running) return; running = true;
    try {
      let q; while ((q = queue.find(x => x.state === 'wait'))) { q.state = 'run'; drawQueue(); await processOne(q); drawQueue(); }
    } finally { running = false; }
  }
  const setQ = (q, st, pct) => { q.st = st; if (pct != null) q.pct = pct; drawQueue(); };
  async function processOne(q) {
    const f = q.file;
    try {
      const lim = window.DM_CLOUD ? 400 : window.DM_LOCAL ? 150 : 32;
      if (f.size > lim * 1024 * 1024) throw new Error(`File lebih dari ${lim} MB. Pecah atau kompres file terlebih dahulu.`);
      const dup = DM.docsArr().find(m => m.name === f.name && m.size === f.size);
      if (dup) throw new Error('Dokumen yang sama sudah ada di library.');
      const r = await X.extract(f, s => setQ(q, s, Math.min(60, q.pct + 3)));
      const id = DM.uid('d');
      let assetId = null, assetUrl = null;
      let assetNote = '';
      const keepMax = window.DM_CLOUD ? (window.DM_KEEPMAX || 50 * 1024 * 1024) : Infinity;
      let assetParts = null;
      if (f.size > keepMax) {
        assetNote = 'File asli lebih dari 50 MB (batas penyimpanan file), jadi hanya teks per halamannya yang disimpan. Semua halaman tetap bisa dicari dan dibaca sebagai teks.';
        if (r.kind === 'pdf' && S.assets) {
          try {
            const parts = await splitPdf(r.buf, keepMax * 0.9, s => setQ(q, s, 66));
            const up = [];
            for (let i = 0; i < parts.length; i++) { setQ(q, `Menyimpan file asli bagian ${i + 1}/${parts.length}`, 68); const a = await S.assets.upload(new Blob([parts[i].bytes], { type: 'application/pdf' })); up.push({ id: a.id, from: parts[i].from, to: parts[i].to }); }
            assetParts = up; assetId = up[0].id; assetNote = '';
          } catch (e) { console.warn('split', e); assetNote += ' (Pemecahan otomatis gagal: ' + (e.message || e) + ')'; }
        }
      }
      if (S.assets && !assetNote && !assetParts) {
        setQ(q, 'Menyimpan file asli', 65);
        try { const a = await S.assets.upload(r.kind === 'image' ? f : new Blob([r.buf], { type: r.mime })); assetId = a.id; assetUrl = a.url; }
        catch (e) { if (e?.code !== 'unsupported_type') console.warn('asset upload', e); }
      }
      // OCR for scanned pages / images
      let ocrPages = [];
      if (r.kind === 'image') {
        if (await X.ocrCaps()) {
          setQ(q, 'Membaca teks gambar dengan OCR (AI)', 70);
          try { const t = await X.ocrBlobs([await X.shrinkImage(f)]); r.pages[0].text = t[0]; ocrPages = [1]; } catch (e) { console.warn(e); }
        }
      } else if (r.kind === 'pdf' && S.settings.ocrAuto) {
        const low = r.pages.filter(X.lowText).map(p => p.n);
        if (low.length && low.length <= 80 && await X.ocrCaps()) {
          try {
            const res = await X.ocrPdfPages(r.buf, low, s => setQ(q, s, 72));
            for (const p of r.pages) if (res[p.n] != null && res[p.n].trim()) { p.text = res[p.n]; p.ocr = true; ocrPages.push(p.n); }
          } catch (e) { console.warn('ocr', e); setQ(q, 'OCR dilewati: ' + V.aiErr(e)); await DM.sleep(1200); }
        }
      }
      setQ(q, 'Menyimpan teks & indeks halaman', 85);
      const meta = {
        id, name: f.name, ext: r.ext, kind: r.kind, mime: r.mime, size: f.size, pages: r.pages.length, basis: r.basis,
        pageSource: r.pageSource || '', declaredPages: r.declaredPages || 0, folder: q.folder, cat: q.cat, tags: [],
        uploadedAt: Date.now(), openedAt: 0, assetId, assetUrl, assetNote, assetParts, rev: 1, chunks: 0,
        ocrPages, lowPages: r.pages.filter(X.lowText).map(p => p.n), chars: r.pages.reduce((a, p) => a + (p.text || '').length, 0)
      };
      S.docs.set(id, meta);
      meta.chunks = await DM.saveText(id, r.pages);
      await DM.saveMeta(meta);
      DM.cachePut(id + ':1', r.pages);
      Q.markDirty();
      if (meta.folder && !(S.settings.folders || []).includes(meta.folder)) { S.settings.folders = [...(S.settings.folders || []), meta.folder]; DM.saveSettings().catch(() => { }); }
      q.state = 'done'; setQ(q, `Selesai: ${pagesLabel(meta)}${ocrPages.length ? `, ${ocrPages.length} lewat OCR` : ''}${meta.lowPages.length ? `, ${meta.lowPages.length} tanpa teks` : ''}${assetParts ? `, file asli disimpan dalam ${assetParts.length} bagian` : assetId ? '' : assetNote ? ' (file asli >50 MB: hanya teks yang disimpan)' : ' (teks saja, file asli tidak disimpan)'}`, 100);
      if (S.route === 'library') drawTable();
    } catch (e) {
      console.error(e); q.state = 'err'; setQ(q, 'Gagal: ' + (e?.message || e?.code || 'tidak diketahui'));
    }
  }

  /* split a large PDF into parts below maxBytes, keeping page ranges */
  async function splitPdf(buf, maxBytes, prog) {
    const { PDFDocument } = await DM.splitLib();
    prog('Memecah PDF besar menjadi beberapa bagian');
    const src = await PDFDocument.load(buf, { ignoreEncryption: true });
    const total = src.getPageCount();
    const make = async (a, b) => { const d = await PDFDocument.create(); const idx = []; for (let i = a; i <= b; i++) idx.push(i - 1); (await d.copyPages(src, idx)).forEach(p => d.addPage(p)); return d.save({ useObjectStreams: true }); };
    const k = Math.max(2, Math.ceil(buf.byteLength / maxBytes)); const step = Math.ceil(total / k);
    const todo = []; for (let s = 1; s <= total; s += step) todo.push([s, Math.min(total, s + step - 1)]);
    const out = [];
    while (todo.length) {
      const [a, b] = todo.shift(); prog(`Memecah PDF: halaman ${a}–${b} dari ${total}`);
      const bytes = await make(a, b);
      if (bytes.length > maxBytes) { if (b === a) throw new Error('halaman ' + a + ' sendiri lebih dari 50 MB'); const m = Math.floor((a + b) / 2); todo.unshift([m + 1, b]); todo.unshift([a, m]); continue; }
      out.push({ from: a, to: b, bytes });
    }
    return out;
  }
  V.splitPdf = splitPdf;

  /* run OCR later on an existing PDF */
  V.runOcr = async id => {
    const m = S.docs.get(id); if (!m || !m.assetId) { DM.toast('File asli tidak tersedia untuk OCR', 'err'); return; }
    if (!(await X.ocrCaps())) { DM.toast('OCR (AI vision) tidak tersedia di tampilan ini', 'err'); return; }
    const t = DM.toast; t(`OCR ${m.lowPages.length} halaman dimulai…`);
    try {
      const buf = await (await fetch(m.assetUrl || '/_blob/' + m.assetId)).arrayBuffer();
      const res = await X.ocrPdfPages(buf, m.lowPages, s => { const e = $('#syncNote'); if (e) e.textContent = s; });
      const pages = S.text.get(id).map(p => ({ ...p }));
      for (const p of pages) if (res[p.n] && res[p.n].trim()) { p.text = res[p.n]; p.ocr = true; }
      m.rev = (m.rev || 1) + 1; m.chunks = await DM.saveText(id, pages);
      m.ocrPages = pages.filter(p => p.ocr).map(p => p.n); m.lowPages = pages.filter(X.lowText).map(p => p.n); m.chars = pages.reduce((a, p) => a + p.text.length, 0);
      await DM.saveMeta(m); DM.cachePut(id + ':' + m.rev, pages); Q.markDirty();
      t('OCR selesai: ' + m.ocrPages.length + ' halaman kini bisa dicari'); $('#syncNote').textContent = 'Tersimpan';
      if (!$('#panel').hidden) V.docPanel(id);
    } catch (e) { t('OCR gagal: ' + V.aiErr(e), 'err'); }
  };

  /* ---------------- edit / move / delete ---------------- */
  const catOpts = sel => S.settings.cats.map(c => `<option value="${esc(c.id)}" ${c.id === sel ? 'selected' : ''}>${esc(c.name)}</option>`).join('');
  const folderList = () => Array.from(new Set(DM.docsArr().map(m => m.folder).filter(Boolean).concat(S.settings.folders || []))).sort();
  V.editDoc = async id => {
    const m = S.docs.get(id); if (!m) return;
    const fd = await DM.modal({
      title: 'Ubah dokumen', body: `<div class="field"><label for="eName">Nama dokumen</label><input id="eName" name="name" value="${esc(m.name)}" required></div>
      <div class="field"><label for="eCat">Kategori</label><select id="eCat" name="cat">${catOpts(m.cat)}</select></div>
      <div class="field"><label for="eFolder">Folder</label><input id="eFolder" name="folder" list="efl" value="${esc(m.folder || '')}"><datalist id="efl">${folderList().map(f => `<option value="${esc(f)}">`).join('')}</datalist><span class="hint">Pakai garis miring untuk subfolder, mis. Kuliah/Semester 3</span></div>
      <div class="field"><label for="eTags">Tag</label><input id="eTags" name="tags" value="${esc((m.tags || []).join(', '))}"><span class="hint">Pisahkan dengan koma</span></div>`
    });
    if (!fd) return;
    const name = String(fd.get('name')).trim(); if (!name) return;
    Object.assign(m, { name, cat: fd.get('cat'), folder: String(fd.get('folder')).trim(), tags: Array.from(new Set(String(fd.get('tags')).split(',').map(s => s.trim()).filter(Boolean))) });
    await DM.saveMeta(m); DM.toast('Dokumen diperbarui');
    if (!$('#panel').hidden) V.docPanel(id);
  };
  V.moveSel = async () => {
    const ids = Array.from(lib.sel); if (!ids.length) return;
    const fd = await DM.modal({ title: `Pindahkan ${ids.length} dokumen`, body: `<div class="field"><label for="mCat">Kategori</label><select id="mCat" name="cat"><option value="">(tidak diubah)</option>${catOpts('')}</select></div><div class="field"><label for="mF">Folder</label><input id="mF" name="folder" list="mfl" placeholder="(tidak diubah)"><datalist id="mfl">${folderList().map(f => `<option value="${esc(f)}">`).join('')}</datalist></div><div class="field"><label for="mT">Tambah tag</label><input id="mT" name="tags" placeholder="opsional, pisahkan koma"></div>` });
    if (!fd) return;
    const tags = String(fd.get('tags') || '').split(',').map(s => s.trim()).filter(Boolean);
    for (const id of ids) { const m = S.docs.get(id); if (fd.get('cat')) m.cat = fd.get('cat'); if (String(fd.get('folder')).trim()) m.folder = String(fd.get('folder')).trim(); if (tags.length) m.tags = Array.from(new Set([...(m.tags || []), ...tags])); await DM.saveMeta(m); }
    DM.toast('Dokumen dipindahkan');
  };
  V.delDocs = async ids => {
    const names = ids.map(id => S.docs.get(id)?.name).filter(Boolean);
    if (!await DM.confirmBox('Hapus dokumen?', `${names.length > 1 ? names.length + ' dokumen' : '"' + names[0] + '"'} beserta teks, indeks, dan file aslinya akan dihapus permanen.`)) return;
    for (const id of ids) { await DM.deleteDoc(id); lib.sel.delete(id); }
    Q.markDirty(); V.closePanel(); DM.toast('Dokumen dihapus');
  };
  V.newFolder = async () => {
    const fd = await DM.modal({ title: 'Folder baru', body: `<div class="field"><label for="nf">Nama folder</label><input id="nf" name="f" required placeholder="mis. Tesis/Bab 2"></div>`, ok: 'Buat' });
    const f = fd && String(fd.get('f')).trim(); if (!f) return;
    S.settings.folders = Array.from(new Set([...(S.settings.folders || []), f])); await DM.saveSettings(); lib.folder = f; lib.upFolder = f; V.library();
  };

  /* ---------------- collections ---------------- */
  V.collections = () => {
    const cols = Array.from(S.cols.values()).sort((a, b) => a.name.localeCompare(b.name));
    const docs = DM.docsArr();
    const cats = S.settings.cats.map(c => ({ c, ds: docs.filter(m => m.cat === c.id) }));
    const folders = folderList().map(f => ({ f, ds: docs.filter(m => m.folder === f) }));
    main().className = '';
    main().innerHTML = `<div class="ph"><div><h1>Collections</h1><div class="sub">Kelompokkan dokumen lintas folder (mis. bahan tesis, regulasi pajak), lalu ${window.DM_LOCAL ? 'ajukan pertanyaan' : 'tanyakan AI'} hanya pada koleksi itu.</div></div><div class="act"><button class="acc" data-act="newCol">${icon('plus')} Koleksi baru</button></div></div>
      <div class="grid g3">${cols.map(c => `<div class="card"><div class="row"><h3 class="sp" style="margin:0">${esc(c.name)}</h3><button class="icon-btn" data-act="editCol" data-id="${esc(c.id)}" aria-label="Ubah">${icon('edit')}</button><button class="icon-btn" data-act="delCol" data-id="${esc(c.id)}" aria-label="Hapus">${icon('trash')}</button></div>
        ${c.desc ? `<p class="muted small">${esc(c.desc)}</p>` : ''}<p class="small">${c.ids.length} dokumen · ${fmtNum(c.ids.reduce((a, id) => a + (S.docs.get(id)?.pages || 0), 0))} halaman</p>
        <div class="list">${c.ids.slice(0, 5).map(id => S.docs.get(id)).filter(Boolean).map(m => `<button class="li" data-act="open" data-id="${esc(m.id)}">${kindBadge(m)}<div class="sp t">${esc(m.name)}</div></button>`).join('')}</div>
        ${c.ids.length > 5 ? `<div class="muted small">+${c.ids.length - 5} lainnya</div>` : ''}
        <div class="row" style="margin-top:10px"><button class="primary" data-act="chatCol" data-id="${esc(c.id)}" ${c.ids.length ? '' : 'disabled'}>${icon('chat')} Tanya koleksi ini</button></div></div>`).join('') || '<div class="card empty"><h3>Belum ada koleksi</h3>Buat koleksi, atau pilih beberapa dokumen di Library lalu "Tambah ke koleksi".</div>'}</div>
      <div class="sec"><h2>Menurut kategori</h2><div class="grid g4">${cats.map(x => `<button class="kpi" style="text-align:left;border:0;display:block;white-space:normal" data-act="filterCat" data-id="${esc(x.c.id)}"><div class="l">${esc(x.c.name)}</div><div class="v">${x.ds.length}</div><div class="muted small">${fmtNum(x.ds.reduce((a, m) => a + m.pages, 0))} halaman</div></button>`).join('')}</div></div>
      ${folders.length ? `<div class="sec"><h2>Menurut folder</h2><div class="grid g4">${folders.map(x => `<button class="kpi" style="text-align:left;border:0;display:block;white-space:normal" data-act="filterFolder" data-f="${esc(x.f)}"><div class="l">${icon('folder')} ${esc(x.f)}</div><div class="v">${x.ds.length}</div></button>`).join('')}</div></div>` : ''}`;
  };
  V.editCol = async (id, preset) => {
    const c = id ? S.cols.get(id) : { id: DM.uid('k'), name: '', desc: '', ids: preset || [], createdAt: Date.now() };
    const docs = DM.docsArr().sort((a, b) => a.name.localeCompare(b.name));
    const fd = await DM.modal({
      title: id ? 'Ubah koleksi' : 'Koleksi baru', wide: true, body: `<div class="field"><label for="cn">Nama koleksi</label><input id="cn" name="name" value="${esc(c.name)}" required></div>
      <div class="field"><label for="cd">Deskripsi</label><input id="cd" name="desc" value="${esc(c.desc || '')}" placeholder="opsional"></div>
      <div class="field"><label>Dokumen</label><div class="pickl">${docs.map(m => `<label><input type="checkbox" class="check" name="ids" value="${esc(m.id)}" ${c.ids.includes(m.id) ? 'checked' : ''}>${kindBadge(m)}<span>${esc(m.name)}<br><span class="muted small">${esc(DM.catName(m.cat))}</span></span></label>`).join('') || '<span class="muted">Belum ada dokumen</span>'}</div></div>`
    });
    if (!fd) return;
    c.name = String(fd.get('name')).trim() || 'Koleksi tanpa nama'; c.desc = String(fd.get('desc') || '').trim(); c.ids = fd.getAll('ids').map(String);
    await DM.saveCol(c); DM.toast('Koleksi disimpan');
  };
  V.addToCol = async () => {
    const ids = Array.from(lib.sel); const cols = Array.from(S.cols.values());
    const fd = await DM.modal({ title: `Tambah ${ids.length} dokumen ke koleksi`, body: `<div class="field"><label for="tc">Koleksi</label><select id="tc" name="c">${cols.map(c => `<option value="${esc(c.id)}">${esc(c.name)}</option>`).join('')}<option value="__new">+ Koleksi baru…</option></select></div><div class="field"><label for="tcn">Nama koleksi baru</label><input id="tcn" name="n" placeholder="isi jika memilih koleksi baru"></div>`, ok: 'Tambah' });
    if (!fd) return;
    let c = fd.get('c') === '__new' ? null : S.cols.get(fd.get('c'));
    if (!c) c = { id: DM.uid('k'), name: String(fd.get('n') || '').trim() || 'Koleksi baru', desc: '', ids: [], createdAt: Date.now() };
    c.ids = Array.from(new Set([...c.ids, ...ids])); await DM.saveCol(c); DM.toast(`Ditambahkan ke "${c.name}"`);
  };

  /* ---------------- history ---------------- */
  V.history = () => {
    const chats = Array.from(S.chats.values()).sort((a, b) => b.updatedAt - a.updatedAt);
    const s = S.activity.searches || [];
    main().className = '';
    main().innerHTML = `<div class="ph"><div><h1>History</h1><div class="sub">${window.DM_LOCAL ? 'Pertanyaan' : 'Percakapan AI'} dan pencarian tersimpan otomatis.</div></div><div class="act"><button class="acc" data-act="newChat">${icon('plus')} Chat baru</button></div></div>
      <div class="grid g2"><div class="card"><h3>${window.DM_LOCAL ? 'Sesi Tanya Dokumen' : 'Percakapan'} (${chats.length})</h3><div class="list">${chats.map(c => `<div class="li" style="cursor:default"><button class="sp" style="background:none;padding:0;text-align:left;white-space:normal;display:block" data-act="openChat" data-id="${esc(c.id)}"><div class="t">${esc(c.title || 'Percakapan')}</div><div class="m">${c.msgs.length} pertanyaan · ${scopeText(c.scope)} · ${fmtRel(c.updatedAt)}</div></button><button class="icon-btn" data-act="delChat" data-id="${esc(c.id)}" aria-label="Hapus percakapan">${icon('trash')}</button></div>`).join('') || '<div class="empty small">Belum ada percakapan.</div>'}</div></div>
      <div class="card"><div class="row"><h3 class="sp" style="margin:0">Pencarian (${s.length})</h3>${s.length ? `<button class="link" data-act="clearSearches">Bersihkan</button>` : ''}</div><div class="list" style="margin-top:8px">${s.map(x => `<button class="li" data-act="rerun" data-q="${esc(x.q)}" data-mode="${esc(x.mode)}">${icon(x.mode === 'chat' ? 'chat' : x.mode === 'semantic' ? 'spark' : 'search')}<div class="sp"><div class="t">${esc(x.q)}</div><div class="m">${{ chat: window.DM_LOCAL ? 'Tanya Dokumen' : 'AI Chat', semantic: 'Semantik', keyword: 'Keyword' }[x.mode] || x.mode} · ${fmtDate(x.at, true)}${x.hits != null ? ' · ' + x.hits + ' hasil' : ''}</div></div></button>`).join('') || '<div class="empty small">Belum ada pencarian.</div>'}</div></div></div>`;
  };
  const scopeText = sc => { if (!sc || sc.mode === 'all') return 'semua dokumen'; if (sc.mode === 'col') return 'koleksi ' + (S.cols.get(sc.col)?.name || ''); return (sc.ids || []).length + ' dokumen'; };
  V.scopeText = scopeText;

  /* ---------------- settings ---------------- */
  V.settings = async () => {
    const docs = DM.docsArr(); const chars = docs.reduce((a, m) => a + (m.chars || 0), 0);
    let usage = null; if (S.assets) { try { usage = (await S.assets.list()).usage; } catch (e) { } }
    const sampleOk = !!S.sample; let caps = null; if (sampleOk) { try { caps = await S.sample.limits(); } catch (e) { } }
    main().className = '';
    main().innerHTML = `<div class="ph"><div><h1>Settings</h1><div class="sub">Kategori, folder, tampilan, ${window.DM_LOCAL ? 'backup' : 'OCR'}, dan status sistem.</div></div></div>
      <div class="grid g2">
        <div class="card"><h3>Kategori</h3><div class="list">${S.settings.cats.map(c => `<div class="li" style="cursor:default"><span class="sp">${esc(c.name)} <span class="muted small">· ${docs.filter(m => m.cat === c.id).length} dokumen</span></span><button class="icon-btn" data-act="renCat" data-id="${esc(c.id)}" aria-label="Ubah nama">${icon('edit')}</button>${c.id !== 'c8' ? `<button class="icon-btn" data-act="delCat" data-id="${esc(c.id)}" aria-label="Hapus">${icon('trash')}</button>` : ''}</div>`).join('')}</div>
          <form class="row" id="addCat" style="margin-top:10px;flex-wrap:nowrap"><input id="newCat" placeholder="Nama kategori baru" aria-label="Kategori baru"><button class="primary" type="submit">Tambah</button></form>
          <p class="muted small">Menghapus kategori memindahkan dokumennya ke "Lainnya".</p></div>
        <div class="card"><h3>Folder</h3><div class="list">${folderList().map(f => `<div class="li" style="cursor:default"><span class="sp">${icon('folder')} ${esc(f)} <span class="muted small">· ${docs.filter(m => m.folder === f).length} dokumen</span></span><button class="icon-btn" data-act="renFolder" data-f="${esc(f)}" aria-label="Ubah nama">${icon('edit')}</button><button class="icon-btn" data-act="delFolder" data-f="${esc(f)}" aria-label="Hapus">${icon('trash')}</button></div>`).join('') || '<div class="empty small">Belum ada folder.</div>'}</div><p class="muted small">Menghapus folder tidak menghapus dokumen; dokumen hanya dikeluarkan dari folder.</p></div>
        <div class="card"><h3>Tampilan & pemrosesan</h3>
          <div class="field"><label for="thm">Tema</label><select id="thm"><option value="auto">Ikuti sistem</option><option value="light" ${S.settings.theme === 'light' ? 'selected' : ''}>Terang</option><option value="dark" ${S.settings.theme === 'dark' ? 'selected' : ''}>Gelap</option></select></div>
          ${S.sample ? `<label class="row" style="margin-top:12px;flex-wrap:nowrap"><input type="checkbox" class="check" id="ocrAuto" ${S.settings.ocrAuto ? 'checked' : ''}><span>OCR otomatis untuk halaman PDF hasil scan saat upload (maks 80 halaman per file; memakai kuota Claude Anda)</span></label>` : ''}</div>
        <div class="card"><h3>Status sistem</h3><div class="kv" style="display:grid;grid-template-columns:auto minmax(0,1fr);gap:6px 14px;font-size:14px">
          <span class="muted">Penyimpanan data</span><span>${window.DM_CLOUD ? 'Di akun Anda (Supabase), hanya bisa dibuka akun ini' : window.DM_LOCAL ? 'Di browser ini (IndexedDB). Rutin buat backup.' : S.db ? 'Aktif, tersimpan permanen di akun Anda' : 'Tidak tersedia'}</span>
          <span class="muted">Penyimpanan file asli</span><span>${S.assets ? 'Aktif' + (usage ? ` · ${fmtBytes(usage.bytes ?? usage.usedBytes ?? usage.totalBytes ?? 0)} terpakai` : '') : 'Tidak tersedia'}</span>
          ${window.DM_LOCAL ? '' : `<span class="muted">AI (Claude)</span><span>${sampleOk ? 'Tersedia' + (caps?.tools ? ', dengan alat baca halaman' : '') : window.DM_LOCAL ? 'Tidak dipakai di versi ini' : 'Tidak tersedia'}</span>
          <span class="muted">OCR (AI vision)</span><span>${caps?.images ? 'Tersedia' : window.DM_LOCAL ? 'Tidak dipakai di versi ini' : 'Tidak tersedia'}</span>
          `}<span class="muted">Teks terindeks</span><span>${fmtNum(chars)} karakter · ${fmtNum(Q.IX.passages.length)} potongan</span></div></div>
      </div>
      ${window.DM_LOCAL ? `<div class="card sec"><h3>Backup & restore</h3><p class="small" style="max-width:75ch">${window.DM_CLOUD ? 'Data tersimpan di akun Anda dan bisa dibuka dari perangkat mana pun setelah masuk. Backup tetap disarankan sebagai cadangan; file backup berisi semua dokumen asli, teks, kategori, koleksi, dan riwayat. Restore mengganti seluruh data akun ini.' : 'Semua dokumen tersimpan hanya di browser ini. Data bisa hilang kalau Anda menghapus data situs/riwayat browser, memakai mode penyamaran, atau pindah perangkat. Buat backup secara rutin; file backup berisi semua dokumen asli, teks, kategori, koleksi, dan riwayat.'}</p>
        <div class="row"><button class="primary" data-act="backup">${icon('up')} Download backup</button><button class="ghost" data-act="restore">${icon('folder')} Restore dari backup</button><input type="file" id="restoreFile" accept=".json,application/json" hidden></div></div>
      <div class="card sec"><h3>Cara kerja & batasan</h3><div class="small" style="max-width:80ch">
        ${window.DM_CLOUD ? '<p><b>Akun & privasi:</b> dokumen, teks, dan file asli disimpan di Supabase dalam folder milik akun Anda. Aturan Row Level Security membuat setiap akun hanya bisa membaca dan mengubah datanya sendiri. Ekstraksi teks tetap berjalan di browser; tidak ada AI.</p>' : '<p><b>Tanpa AI dan tanpa server:</b> semua proses berjalan di browser Anda. Dokumen tidak dikirim ke mana pun.</p>'}
        <p><b>Ekstraksi:</b> PDF per halaman fisik (nomor tercetak dicatat bila berbeda), PowerPoint per slide, Word per halaman dari tata letak terakhir yang disimpan Word, Excel per sheet, teks biasa per bagian.</p>
        <p><b>Tanya Dokumen:</b> pertanyaan dipecah menjadi kata kunci, lalu halaman dengan kecocokan tertinggi ditampilkan beserta kalimat paling relevan sebagai kutipan asli. Sistem tidak merangkum atau menjelaskan; untuk itu perlu AI. Gunakan istilah yang kemungkinan dipakai dokumen (termasuk istilah Inggris).</p>
        <p><b>Tidak tersedia di versi ini:</b> OCR dokumen scan dan pencarian semantik. PDF hasil scan perlu di-OCR dulu (mis. dengan Adobe atau aplikasi scanner) sebelum diupload.</p>
        ${window.DM_CLOUD ? '<p><b>Kapasitas (paket gratis Supabase):</b> sekitar 500 MB database untuk teks dan 1 GB untuk file asli; file maksimal 50 MB. Project gratis dijeda bila tidak dipakai sekitar seminggu dan bisa diaktifkan lagi dari dashboard Supabase.</p>' : '<p><b>Kapasitas:</b> tergantung ruang kosong perangkat; browser modern biasanya mengizinkan beberapa GB. File maksimal 150 MB.</p>'}</div></div>` : `<div class="card sec"><h3>Cara kerja & batasan</h3><div class="small" style="max-width:80ch">
        <p><b>Ekstraksi:</b> teks dibaca langsung di browser Anda. PDF per halaman fisik (nomor tercetak juga dicatat bila berbeda), PowerPoint per slide, Word per halaman dari tata letak terakhir yang disimpan Word, Excel per sheet, teks biasa per bagian.</p>
        <p><b>File asli:</b> PDF, gambar, dan file teks disimpan utuh sehingga viewer bisa menampilkan halaman aslinya. Word, PowerPoint, dan Excel tidak bisa disimpan utuh di platform ini; teks per halamannya yang disimpan dan ditampilkan.</p>
        <p><b>AI Chat:</b> setiap pertanyaan dicari dulu di indeks halaman, lalu Claude menjawab hanya dari potongan yang ditemukan. Setiap kutipan dicocokkan ulang dengan teks asli halaman; kutipan atau nomor halaman yang tidak cocok dibuang dan Anda diberi tahu.</p>
        <p><b>Semantik:</b> tanpa database vektor, pencarian makna dilakukan dengan AI memperluas kueri menjadi sinonim dan istilah terkait (Indonesia dan Inggris), lalu menilai relevansi hasilnya.</p>
        <p><b>Kapasitas:</b> data teks maksimal sekitar 100 MB (kira-kira puluhan ribu halaman), file asli maksimal 32 MB per file. Format lama .doc dan .ppt perlu disimpan ulang sebagai PDF/DOCX/PPTX.</p></div></div>`}`;
    $('#thm').addEventListener('change', async e => { S.settings.theme = e.target.value; DM.applyTheme(); await DM.saveSettings(); });
    $('#ocrAuto')?.addEventListener('change', async e => { S.settings.ocrAuto = e.target.checked; await DM.saveSettings(); });
    $('#addCat').addEventListener('submit', async e => { e.preventDefault(); const n = $('#newCat').value.trim(); if (!n) return; if (S.settings.cats.some(c => c.name.toLowerCase() === n.toLowerCase())) { DM.toast('Kategori sudah ada', 'err'); return; } S.settings.cats.push({ id: DM.uid('c'), name: n }); await DM.saveSettings(); V.settings(); });
  };
  V.renCat = async id => {
    const c = S.settings.cats.find(x => x.id === id);
    const fd = await DM.modal({ title: 'Ubah nama kategori', body: `<div class="field"><label for="rc">Nama</label><input id="rc" name="n" value="${esc(c.name)}" required></div>` });
    const n = fd && String(fd.get('n')).trim(); if (!n) return; c.name = n; await DM.saveSettings(); V.settings();
  };
  V.delCat = async id => {
    const c = S.settings.cats.find(x => x.id === id); const ds = DM.docsArr().filter(m => m.cat === id);
    if (!await DM.confirmBox('Hapus kategori?', `Kategori "${c.name}" dihapus. ${ds.length} dokumen dipindah ke "Lainnya".`)) return;
    for (const m of ds) { m.cat = 'c8'; await DM.saveMeta(m); }
    S.settings.cats = S.settings.cats.filter(x => x.id !== id); await DM.saveSettings(); V.settings();
  };
  V.renFolder = async f => {
    const fd = await DM.modal({ title: 'Ubah nama folder', body: `<div class="field"><label for="rf">Nama</label><input id="rf" name="n" value="${esc(f)}" required></div>` });
    const n = fd && String(fd.get('n')).trim(); if (!n || n === f) return;
    for (const m of DM.docsArr().filter(m => m.folder === f)) { m.folder = n; await DM.saveMeta(m); }
    S.settings.folders = Array.from(new Set((S.settings.folders || []).map(x => x === f ? n : x))); await DM.saveSettings(); V.settings();
  };
  V.delFolder = async f => {
    const ds = DM.docsArr().filter(m => m.folder === f);
    if (!await DM.confirmBox('Hapus folder?', `Folder "${f}" dihapus. ${ds.length} dokumen tetap ada tanpa folder.`)) return;
    for (const m of ds) { m.folder = ''; await DM.saveMeta(m); }
    S.settings.folders = (S.settings.folders || []).filter(x => x !== f); await DM.saveSettings(); if (lib.folder === f) lib.folder = ''; V.settings();
  };
})();
