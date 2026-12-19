/* DocuMind document viewer: page-by-page PDF rendering or extracted-text pages, with zoom, find and AI highlight */
'use strict';
(function () {
  const { S, $, esc, icon, Q } = DM;
  const W = DM.W = {};
  let pdfCache = { id: null, pdf: null, p: null };
  let renderTok = 0;

  W.open = (id, page = 1, opt = {}) => {
    const m = S.docs.get(id); if (!m) { DM.toast('Dokumen tidak ditemukan', 'err'); return; }
    const prev = S.view.viewer;
    S.view.viewer = { id, page: +page || 1, zoom: prev && prev.id === id ? prev.zoom : 1, quote: opt.quote || null, find: opt.q || (prev && prev.id === id ? prev.find : ''), from: opt.from || S.route, mode: m.kind === 'pdf' && m.assetId ? 'page' : 'text' };
    DM.touchOpened(id);
    if (location.hash === '#baca') W.render(); else location.hash = 'baca';
  };

  async function getPdf(m, page) {
    const part = (m.assetParts || []).find(p => page >= p.from && page <= p.to) || { id: m.assetId, from: 1 };
    const off = part.from - 1;
    if (pdfCache.id === part.id && pdfCache.p) return { pdf: await pdfCache.p, off };
    if (pdfCache.pdf) { try { pdfCache.pdf.destroy(); } catch (e) { } }
    pdfCache = { id: part.id, pdf: null, p: null };
    pdfCache.p = (async () => {
      const r = await fetch(await DM.assetUrl(part.id === m.assetId ? m : { assetId: part.id }));
      if (!r.ok) throw new Error('File asli tidak bisa dimuat (' + r.status + ')');
      const buf = await r.arrayBuffer();
      const pdf = await DM.X.pdfDoc(buf); pdfCache.pdf = pdf; return pdf;
    })();
    pdfCache.p.catch(() => { pdfCache = { id: null, pdf: null, p: null }; });
    return { pdf: await pdfCache.p, off };
  }

  W.render = () => {
    const v = S.view.viewer; if (!v) { location.hash = 'library'; return; }
    const m = S.docs.get(v.id); if (!m) { location.hash = 'library'; return; }
    const pages = S.text.get(v.id) || []; const total = m.pages || pages.length || 1;
    v.page = Math.min(Math.max(1, v.page), total);
    const main = $('#main'); main.className = 'full';
    const canPage = m.kind === 'pdf' && m.assetId;
    main.innerHTML = `<div class="vwrap"><div class="vbar">
      <button class="ghost" data-act="vback">${icon('back')} ${v.from === 'chat' ? 'Kembali ke chat' : 'Kembali'}</button>
      <span class="title" title="${esc(m.name)}">${esc(m.name)}</span><span class="sp"></span>
      <button class="icon-btn" data-act="vprev" aria-label="Sebelumnya" ${v.page <= 1 ? 'disabled' : ''}>${icon('left')}</button>
      <input class="pg" id="vpg" value="${v.page}" inputmode="numeric" aria-label="Nomor ${esc(DM.unitWord(m))}"><span class="muted small">/ ${total}</span>
      <button class="icon-btn" data-act="vnext" aria-label="Berikutnya" ${v.page >= total ? 'disabled' : ''}>${icon('right')}</button>
      <button class="icon-btn" data-act="vzout" aria-label="Perkecil">${icon('minus')}</button><span class="small" style="width:42px;text-align:center">${Math.round(v.zoom * 100)}%</span><button class="icon-btn" data-act="vzin" aria-label="Perbesar">${icon('plus')}</button>
      <form id="vfind" class="row" style="gap:4px;flex-wrap:nowrap"><input class="find" id="vfq" value="${esc(v.find || '')}" placeholder="Cari di dokumen" aria-label="Cari di dokumen"><button class="icon-btn" type="submit" aria-label="Cari">${icon('search')}</button></form>
      ${canPage ? `<div class="tabs"><button data-act="vmode" data-m="page" class="${v.mode === 'page' ? 'on' : ''}">Halaman</button><button data-act="vmode" data-m="text" class="${v.mode === 'text' ? 'on' : ''}">Teks</button></div>` : ''}
      <button class="icon-btn" data-act="info" data-id="${esc(m.id)}" aria-label="Info dokumen">${icon('info')}</button>
      <button class="ghost" data-act="chatDoc" data-id="${esc(m.id)}">${icon('chat')} ${DM.ASK}</button></div>
      <div class="vbody" id="vbody"><div id="vfindres"></div><div id="vpage"></div></div></div>`;
    $('#vpg').addEventListener('change', e => { const n = parseInt(e.target.value, 10); if (n) W.go(n); });
    $('#vpg').addEventListener('focus', e => e.target.select());
    $('#vfind').addEventListener('submit', e => { e.preventDefault(); v.find = $('#vfq').value.trim(); v.findIdx = -1; drawFind(true); drawPage(); });
    drawFind(false); drawPage();
  };

  function drawFind(jump) {
    const v = S.view.viewer; const box = $('#vfindres'); if (!box) return;
    if (!v.find) { box.innerHTML = ''; v.hits = []; return; }
    const hits = Q.keyword(v.find, { docIds: [v.id], limit: 2000 }).sort((a, b) => a.n - b.n);
    v.hits = hits; const m = S.docs.get(v.id);
    DM.logSearch(v.find, 'keyword', hits.length);
    box.innerHTML = `<div class="card" style="max-width:900px;margin:0 auto 14px;padding:12px 14px"><div class="row"><b>${hits.length ? `“${esc(v.find)}” ada di ${hits.length} ${esc(DM.unitWord(m))}` : `“${esc(v.find)}” tidak ditemukan di dokumen ini`}</b><span class="sp"></span>
      ${hits.length ? `<button class="ghost" data-act="vhit" data-d="-1">${icon('left')} Sebelumnya</button><button class="ghost" data-act="vhit" data-d="1">Berikutnya ${icon('right')}</button>` : ''}<button class="icon-btn" data-act="vclearfind" aria-label="Hapus pencarian">${icon('x')}</button></div>
      ${hits.length ? `<div class="pbtns findres">${hits.map(h => `<button class="ghost ${h.n === v.page ? 'primary' : ''}" data-act="vgo" data-page="${h.n}">${h.n} <span class="muted small">(${h.count}×)</span></button>`).join('')}</div>` : ''}</div>`;
    if (jump && hits.length && !hits.some(h => h.n === v.page)) v.page = (hits.find(h => h.n > v.page) || hits[0]).n, W.render();
  }

  W.go = n => { const v = S.view.viewer; const m = S.docs.get(v.id); v.page = Math.min(Math.max(1, n), m.pages || 1); if (v.quote && v.quote.page !== v.page) v.quoteHidden = true; else v.quoteHidden = false; W.render(); $('#vbody') && ($('#vbody').scrollTop = 0); };
  W.step = d => W.go(S.view.viewer.page + d);
  W.zoom = d => { const v = S.view.viewer; v.zoom = Math.min(3, Math.max(0.5, Math.round((v.zoom + d) * 100) / 100)); W.render(); };
  W.hit = d => { const v = S.view.viewer; if (!v.hits?.length) return; const ns = v.hits.map(h => h.n); const nx = d > 0 ? (ns.find(n => n > v.page) ?? ns[0]) : ([...ns].reverse().find(n => n < v.page) ?? ns[ns.length - 1]); W.go(nx); };
  W.mode = mo => { S.view.viewer.mode = mo; W.render(); };
  W.clearFind = () => { S.view.viewer.find = ''; W.render(); };
  W.back = () => { const v = S.view.viewer; location.hash = v.from === 'chat' ? 'chat' : (v.from && v.from !== 'baca' ? v.from : 'library'); };

  async function drawPage() {
    const v = S.view.viewer; const m = S.docs.get(v.id); const host = $('#vpage'); if (!host) return;
    const tok = ++renderTok;
    const pg = Q.pageOf(v.id, v.page);
    const quote = v.quote && v.quote.page === v.page ? v.quote : null;
    const findNeedles = v.find ? Q.fold(v.find.replace(/^"|"$/g, '')).split(/\s+/).filter(w => w.length > 1) : [];
    const pl = pg && pg.label ? ` · nomor tercetak ${esc(pg.label)}` : '';
    const textView = () => {
      const t = pg ? pg.text : '';
      let html;
      if (quote && quote.end) html = Q.highlight(t.slice(0, quote.start), findNeedles) + '<mark id="qmark">' + esc(t.slice(quote.start, quote.end)) + '</mark>' + Q.highlight(t.slice(quote.end), findNeedles);
      else html = Q.highlight(t, findNeedles);
      return `<div class="textpage" style="font-size:${Math.round(16 * v.zoom)}px"><div class="plabel">${esc(DM.pageWord(m, v.page))}${pl}${pg?.ocr ? ' · teks hasil OCR' : ''}${m.basis === 'section' ? ' · format ini tidak punya halaman tetap' : ''}</div>${html || '<span class="muted">Halaman ini tidak berisi teks yang bisa dibaca.</span>'}</div>`;
    };
    if (m.kind === 'image' && m.assetId) {
      host.innerHTML = `<div class="imgpage" style="max-width:${Math.round(900 * v.zoom)}px;margin:0 auto"><img id="vimg" alt="${esc(m.name)}"></div><div style="margin-top:16px">${textView()}</div>`;
      DM.assetUrl(m).then(u => { const i = $('#vimg'); if (i) i.src = u; }).catch(() => { });
      return;
    }
    if (v.mode !== 'page') { host.innerHTML = textView(); scrollToMark(); return; }
    host.innerHTML = `<div class="status" style="justify-content:center;padding:40px"><span class="dots"><i></i><i></i><i></i></span> Memuat halaman…</div>`;
    try {
      const pdfjs = await DM.pdfLib();
      const { pdf, off } = await getPdf(m, v.page); if (tok !== renderTok) return;
      const page = await pdf.getPage(v.page - off); if (tok !== renderTok) return;
      const avail = Math.max(280, ($('#vbody')?.clientWidth || 900) - 40);
      const base = page.getViewport({ scale: 1 });
      const fit = Math.min(avail, 980) / base.width;
      const scale = fit * v.zoom; const vp = page.getViewport({ scale });
      const dpr = Math.min(2, window.devicePixelRatio || 1);
      const canvas = document.createElement('canvas'); canvas.width = Math.floor(vp.width * dpr); canvas.height = Math.floor(vp.height * dpr);
      const box = document.createElement('div'); box.className = 'pagebox'; box.style.width = vp.width + 'px'; box.appendChild(canvas);
      const ctx = canvas.getContext('2d');
      await page.render({ canvasContext: ctx, viewport: page.getViewport({ scale: scale * dpr }) }).promise;
      if (tok !== renderTok) return;
      host.innerHTML = `<div class="muted small" style="text-align:center;margin-bottom:8px">${esc(DM.pageWord(m, v.page))}${pl}${pg?.ocr ? ' · teks halaman ini dari OCR, sorotan ada di tampilan Teks' : ''}</div>`;
      host.appendChild(box);
      // highlights
      const tc = await page.getTextContent(); if (tok !== renderTok) return;
      const items = tc.items.filter(it => 'str' in it);
      let full = ''; const rng = [];
      items.forEach(it => { const s = full.length; full += it.str; rng.push([s, full.length]); full += ' '; });
      const mark = (s, e, cls) => {
        items.forEach((it, k) => {
          const [a, b] = rng[k]; if (b <= s || a >= e || !it.str.trim()) return;
          const tx = pdfjs.Util.transform(vp.transform, it.transform);
          const fh = Math.hypot(tx[2], tx[3]); const w = (it.width || 0) * scale;
          const len = Math.max(1, b - a); const fs = Math.max(0, (s - a) / len); const fe = Math.min(1, (e - a) / len);
          const d = document.createElement('div'); d.className = 'hl ' + cls;
          Object.assign(d.style, { left: (tx[4] + w * fs) + 'px', top: (tx[5] - fh) + 'px', width: Math.max(2, w * (fe - fs)) + 'px', height: (fh * 1.15) + 'px' });
          if (cls === 'q' && !box.querySelector('.hl.q')) d.id = 'qmark';
          box.appendChild(d);
        });
      };
      let quoteShown = false;
      if (quote) { const loc = Q.locate(full, quote.text); if (loc) { mark(loc.start, loc.end, 'q'); quoteShown = true; } }
      if (findNeedles.length) {
        const f = Q.fold(full);
        for (const n of findNeedles) { let i = -1; while ((i = f.indexOf(n, i + 1)) !== -1) mark(i, i + n.length, 'find'); }
      }
      if (quote && !quoteShown) host.insertAdjacentHTML('afterbegin', `<div class="note" style="max-width:900px;margin:0 auto 10px">Posisi kutipan tidak bisa disorot di gambar halaman ini${pg?.ocr ? ' (teks berasal dari OCR)' : ''}. <button class="link" data-act="vmode" data-m="text">Lihat di tampilan Teks</button></div>`);
      scrollToMark();
      page.cleanup();
    } catch (e) {
      console.error(e);
      if (tok !== renderTok) return;
      host.innerHTML = `<div class="note" style="max-width:820px;margin:0 auto 12px">Tampilan halaman asli gagal dimuat (${esc(e.message || e)}). Menampilkan teks hasil ekstraksi.</div>` + textView();
    }
  }
  function scrollToMark() { setTimeout(() => { const q = $('#qmark'); if (q) q.scrollIntoView({ block: 'center', behavior: 'smooth' }); }, 60); }

  document.addEventListener('keydown', e => {
    if (S.route !== 'baca' || !$('#modal').hidden) return;
    if (/INPUT|TEXTAREA|SELECT/.test(document.activeElement?.tagName || '')) return;
    if (e.key === 'ArrowRight' || e.key === 'PageDown') { e.preventDefault(); W.step(1); }
    if (e.key === 'ArrowLeft' || e.key === 'PageUp') { e.preventDefault(); W.step(-1); }
  });
})();
