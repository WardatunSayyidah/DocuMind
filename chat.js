/* DocuMind AI chat */
'use strict';
(function () {
  const { S, $, $$, esc, icon, fmtRel, Q, V } = DM;
  const C = DM.C = {};
  let ctl = null; let busy = false;
  const SUGG_LOCAL = ['Di halaman berapa pembahasan tentang regresi linear?', 'Apa isi halaman 25?', 'Cari pembahasan tentang machine learning.', 'Apakah dokumen ini membahas data preprocessing?', 'Di mana penjelasan uji normalitas?', 'Kesimpulan penelitian'];
  const SUGG = ['Apa kesimpulan dari dokumen ini?', 'Di halaman berapa pembahasan tentang metode penelitian?', 'Cari pembahasan tentang machine learning.', 'Rangkum seluruh pembahasan pada bab 3.', 'Apakah dokumen ini membahas data preprocessing?', 'Bandingkan metode penelitian dari kedua dokumen.'];

  const ranges = ns => { const a = Array.from(new Set(ns)).sort((x, y) => x - y); const out = []; for (let i = 0; i < a.length; i++) { let j = i; while (j + 1 < a.length && a[j + 1] === a[j] + 1) j++; out.push(j > i ? `${a[i]}–${a[j]}` : `${a[i]}`); i = j; } return out.join(', '); };
  C.ranges = ranges;
  C.scopeIds = sc => {
    const ready = id => S.docs.has(id) && S.text.has(id);
    if (!sc || sc.mode === 'all') return DM.docsArr().map(m => m.id).filter(ready);
    if (sc.mode === 'col') return (S.cols.get(sc.col)?.ids || []).filter(ready);
    return (sc.ids || []).filter(ready);
  };
  C.current = () => S.chats.get(S.view.chatId) || null;
  C.newChat = (scope) => {
    const c = { id: DM.uid('h'), title: '', scope: scope || { mode: 'all' }, msgs: [], createdAt: Date.now(), updatedAt: Date.now() };
    S.view.draftChat = c; S.view.chatId = c.id; return c;
  };
  const chatObj = () => C.current() || (S.view.draftChat && S.view.draftChat.id === S.view.chatId ? S.view.draftChat : C.newChat());

  C.render = () => {
    const c = chatObj();
    const ids = C.scopeIds(c.scope);
    const m = $('#main'); m.className = 'full';
    const scopeChips = !c.scope || c.scope.mode === 'all' ? `<span class="chip acc">Seluruh koleksi · ${ids.length} dokumen</span>` :
      c.scope.mode === 'col' ? `<span class="chip acc">${icon('col')} ${esc(S.cols.get(c.scope.col)?.name || 'Koleksi')} · ${ids.length} dokumen</span>` :
        ids.slice(0, 3).map(id => `<span class="chip acc">${esc(S.docs.get(id).name)}</span>`).join('') + (ids.length > 3 ? `<span class="chip">+${ids.length - 3}</span>` : '');
    m.innerHTML = `<div class="chatwrap"><div class="chathead"><h2>${S.sample ? 'AI Document Chat' : 'Tanya Dokumen'}</h2><div class="scope sp"><span class="muted small">Sumber:</span>${scopeChips}<button class="link" data-act="pickScope">Ubah</button></div>
      <button class="ghost" data-act="newChat">${icon('plus')} Chat baru</button><button class="icon-btn" data-act="refPanel" title="Referensi halaman" aria-label="Panel referensi">${icon('panel')}</button></div>
      <div class="msgs" id="msgs"><div class="msgs-in" id="msgsIn"></div></div>
      <div class="composer"><form id="askForm"><textarea id="askQ" rows="1" placeholder="Tanya apa saja tentang dokumen Anda… (Enter untuk kirim)" aria-label="Pertanyaan"></textarea><button class="acc" type="submit" id="askBtn">${icon('send')}<span>Kirim</span></button></form>
      <div class="muted small" style="text-align:center;margin-top:6px">${S.sample ? 'Jawaban hanya dari dokumen terpilih. Setiap kutipan dicocokkan ulang dengan teks asli halaman.' : 'Tanpa AI: menampilkan halaman dan kalimat asli yang paling cocok dengan pertanyaan.'}</div></div></div>`;
    drawMsgs();
    const ta = $('#askQ');
    ta.addEventListener('keydown', e => { if (e.key === 'Enter' && !e.shiftKey && !e.isComposing) { e.preventDefault(); $('#askForm').requestSubmit(); } });
    ta.addEventListener('input', () => { ta.style.height = 'auto'; ta.style.height = Math.min(180, ta.scrollHeight) + 'px'; });
    $('#askForm').addEventListener('submit', e => { e.preventDefault(); if (busy) { ctl?.abort(); return; } const q = ta.value.trim(); if (q) { ta.value = ''; ta.style.height = ''; send(q); } });
    if (S.view.prefill) { ta.value = S.view.prefill; S.view.prefill = null; ta.focus(); }
    setBusy(busy);
  };

  function drawMsgs() {
    const c = chatObj(); const box = $('#msgsIn'); if (!box) return;
    if (!c.msgs.length) {
      const ids = C.scopeIds(c.scope);
      box.innerHTML = `<div class="empty" style="padding-top:8vh"><h3>Tanyakan isi dokumen Anda</h3><p>${ids.length ? (S.sample ? `AI akan mencari di ${ids.length} dokumen dan menyebutkan halaman serta kutipan aslinya.` : `Pencarian di ${ids.length} dokumen akan menampilkan halaman dan kalimat asli yang paling relevan. Bisa juga bertanya "Apa isi halaman 25?".`) : 'Belum ada dokumen. Upload dulu di Document Library.'}</p>
        ${ids.length ? `<div class="sugg">${(S.sample ? SUGG : SUGG_LOCAL).map(s => `<button data-act="sugg" data-q="${esc(s)}">${esc(s)}</button>`).join('')}</div>` : `<button class="acc" data-act="nav" data-to="library">${icon('up')} Upload dokumen</button>`}</div>`;
      return;
    }
    box.innerHTML = c.msgs.map((m, i) => msgHtml(m, i)).join('');
    scrollEnd();
  }
  const scrollEnd = () => { const el = $('#msgs'); if (el) el.scrollTop = el.scrollHeight; };

  function msgHtml(m, i) {
    const q = `<div class="q">${esc(m.q)}</div>`;
    if (m.pending) return q + `<div class="a"><div class="status"><span class="dots"><i></i><i></i><i></i></span><span id="stLine">${esc(m.status || 'Memulai…')}</span></div></div>`;
    if (m.error) return q + `<div class="a nf"><p>${esc(m.error)}</p><button class="ghost" data-act="retry" data-i="${i}">Coba lagi</button></div>`;
    const a = m.a;
    const srcs = a.sources.map((s, si) => {
      const d = S.docs.get(s.docId);
      if (!d) return `<div class="src muted small">Dokumen sumber sudah dihapus.</div>`;
      const pages = Array.from(new Set([...s.pages])).sort((x, y) => x - y);
      const lbls = pages.map(n => (Q.pageOf(s.docId, n) || {}).label).filter(Boolean);
      return `<div class="src"><div class="meta"><span>Nama dokumen</span><b>${esc(d.name)}</b><span>${esc(DM.unitWord(d).replace(/^./, c => c.toUpperCase()))}</span><span>${esc(ranges(pages))}${lbls.length ? ` <span class="muted small">(nomor tercetak ${esc(lbls.join(', '))})</span>` : ''}</span>${s.topic ? `<span>Topik</span><span>${esc(s.topic)}</span>` : ''}</div>
        ${s.quotes.length ? `<div class="lbl" style="margin-top:10px">Kutipan dokumen</div>${s.quotes.map((qt, qi) => `<div class="quote"><span class="pg">${esc(DM.pageWord(d, qt.page))}${qt.local ? '' : qt.exact ? ' · cocok persis' : ' · cocok ' + Math.round((qt.score || .8) * 100) + '%'}${qt.moved ? ' · halaman dikoreksi sistem' : ''}</span>“${esc(qt.text)}”</div>
          <div class="pbtns"><button class="ghost" data-act="srcPage" data-i="${i}" data-s="${si}" data-q="${qi}">${icon('eye')} Lihat halaman sumber</button><button class="ghost" data-act="ctx" data-i="${i}" data-s="${si}" data-q="${qi}">${icon('expand')} Konteks sebelum & sesudah</button></div><div class="ctxbox" id="ctx-${i}-${si}-${qi}"></div>`).join('')}` : '<div class="warnline">Tidak ada kutipan terverifikasi untuk sumber ini.</div>'}
        <div class="pbtns">${pages.map(n => `<button class="ghost" data-act="open" data-id="${esc(s.docId)}" data-page="${n}">${esc(DM.pageWord(d, n))}</button>`).join('')}<button class="ghost" data-act="open" data-id="${esc(s.docId)}">${icon('open')} Buka dokumen</button></div>
        ${s.unverifiedPages?.length ? `<div class="warnline">AI juga menyebut ${esc(DM.unitWord(d))} ${esc(ranges(s.unverifiedPages))}, tetapi halaman itu tidak dibaca AI sehingga tidak ditampilkan sebagai sumber.</div>` : ''}</div>`;
    }).join('');
    const table = a.table ? `<div class="scroll ctable"><table><thead><tr>${a.table.columns.map(c => `<th>${esc(c)}</th>`).join('')}</tr></thead><tbody>${a.table.rows.map(r => `<tr>${r.map(c => `<td>${esc(c)}</td>`).join('')}</tr>`).join('')}</tbody></table></div>` : '';
    return q + `<div class="a ${a.found ? '' : 'nf'}"><div class="lbl">Pertanyaan</div><div>${esc(m.q)}</div>
      <div class="lbl">Jawaban</div><div class="body">${DM.AI.md(a.answer || (a.found ? '' : 'Informasi tersebut tidak ditemukan di dokumen yang dipilih.'))}</div>${table}
      ${!a.found && a.notFound ? `<p class="muted small">${esc(a.notFound)}</p>` : ''}
      ${a.sources.length ? `<div class="lbl">Sumber informasi</div>${srcs}` : (a.found ? '' : '<div class="warnline">Tidak ada halaman yang memuat informasi ini.</div>')}
      ${a.warnings.map(w => `<div class="warnline">${icon('info')} ${esc(w)}</div>`).join('')}
      <div class="row" style="margin-top:12px"><button class="ghost" data-act="copyAns" data-i="${i}">${icon('copy')} Salin jawaban</button><span class="sp"></span><span class="muted small">${fmtRel(m.at)}</span></div></div>`;
  }

  function setBusy(b) {
    busy = b; const btn = $('#askBtn'); if (!btn) return;
    btn.innerHTML = b ? `${icon('stop')}<span>Stop</span>` : `${icon('send')}<span>Kirim</span>`;
    btn.className = b ? 'ghost' : 'acc';
  }

  async function send(q, retryIdx) {
    const c = chatObj();
    const ids = C.scopeIds(c.scope);
    if (!ids.length) { DM.toast('Belum ada dokumen di cakupan ini', 'err'); return; }
    let msg;
    if (retryIdx != null) { msg = c.msgs[retryIdx]; Object.assign(msg, { pending: true, error: null, status: 'Memulai…' }); }
    else { msg = { q, at: Date.now(), pending: true, status: 'Memulai…' }; c.msgs.push(msg); }
    if (!c.title) c.title = q.slice(0, 80);
    drawMsgs(); setBusy(true);
    ctl = new AbortController();
    const history = c.msgs.filter(x => x !== msg && x.a).slice(-3);
    try {
      const a = !S.sample ? DM.AI.local(q, ids) : await DM.AI.ask(q, ids, history, { signal: ctl.signal, onStatus: t => { msg.status = t; const e = $('#stLine'); if (e) e.textContent = t; } });
      Object.assign(msg, { pending: false, a, at: Date.now(), scopeIds: ids });
      delete msg.status;
      DM.logSearch(q, 'chat', a.sources.length);
      if (S.view.draftChat === c) S.view.draftChat = null;
      await DM.saveChat(trimChat(c)).catch(e => { console.warn(e); DM.toast('Percakapan tidak tersimpan: ' + (e.message || e.code), 'err'); });
    } catch (e) {
      console.warn(e);
      Object.assign(msg, { pending: false, error: V.aiErr(e) });
      if (e?.code === 'cancelled') msg.error = 'Dihentikan sebelum selesai.';
    } finally {
      setBusy(false); ctl = null;
      if (S.route === 'chat') { drawMsgs(); if (!$('#panel').hidden) C.refPanel(); }
    }
  }
  function trimChat(c) {
    const copy = { ...c, msgs: c.msgs.filter(m => m.a).map(m => ({ q: m.q, a: m.a, at: m.at })) };
    while (JSON.stringify(copy).length > 220000 && copy.msgs.length > 1) copy.msgs.shift();
    return copy;
  }

  C.retry = i => { const c = chatObj(); const m = c.msgs[i]; if (m) send(m.q, i); };
  C.sugg = q => { $('#askQ').value = q; $('#askForm').requestSubmit(); };
  C.copy = i => {
    const m = chatObj().msgs[i]; if (!m?.a) return; const a = m.a;
    let t = `Pertanyaan: ${m.q}\n\nJawaban:\n${a.answer.replace(/[«»]/g, '"').replace(/\*\*/g, '')}\n`;
    if (a.table) t += '\n' + [a.table.columns, ...a.table.rows].map(r => r.join(' | ')).join('\n') + '\n';
    if (a.sources.length) {
      t += '\nSumber informasi:\n';
      for (const s of a.sources) { const d = S.docs.get(s.docId); if (!d) continue; t += `- Nama dokumen: ${d.name}\n  ${DM.unitWord(d)}: ${ranges(s.pages)}\n${s.topic ? '  Topik: ' + s.topic + '\n' : ''}`; for (const qt of s.quotes) t += `  Kutipan (${DM.unitWord(d)} ${qt.page}): "${qt.text}"\n`; }
    }
    DM.copyText(t);
  };
  const quoteOf = (i, si, qi) => { const s = chatObj().msgs[i]?.a?.sources[si]; return s ? { s, qt: s.quotes[qi] } : null; };
  C.srcPage = (i, si, qi) => { const r = quoteOf(i, si, qi); if (!r) return; DM.W.open(r.s.docId, r.qt.page, { quote: r.qt, from: 'chat' }); };
  C.ctx = (i, si, qi) => {
    const box = $(`#ctx-${i}-${si}-${qi}`); if (!box) return;
    if (box.innerHTML) { box.innerHTML = ''; return; }
    const r = quoteOf(i, si, qi); const d = S.docs.get(r.s.docId); const pg = Q.pageOf(r.s.docId, r.qt.page); if (!pg) return;
    const W = 650; const st = Math.max(0, r.qt.start - W); const en = Math.min(pg.text.length, r.qt.end + W);
    const prev = st === 0 ? Q.pageOf(r.s.docId, r.qt.page - 1) : null; const next = en === pg.text.length ? Q.pageOf(r.s.docId, r.qt.page + 1) : null;
    box.innerHTML = `<div class="ctx">${prev ? `<span class="muted">[akhir ${esc(DM.pageWord(d, prev.n))}] …${esc(prev.text.slice(-350))}</span>\n\n` : ''}${st > 0 ? '…' : ''}${esc(pg.text.slice(st, r.qt.start))}<mark>${esc(pg.text.slice(r.qt.start, r.qt.end))}</mark>${esc(pg.text.slice(r.qt.end, en))}${en < pg.text.length ? '…' : ''}${next ? `\n\n<span class="muted">[awal ${esc(DM.pageWord(d, next.n))}] ${esc(next.text.slice(0, 350))}…</span>` : ''}</div>`;
  };

  C.pickScope = async () => {
    const c = chatObj(); const docs = DM.docsArr().sort((a, b) => a.name.localeCompare(b.name)); const cols = Array.from(S.cols.values());
    const cur = c.scope || { mode: 'all' };
    const fd = await DM.modal({
      title: window.DM_LOCAL ? 'Pilih dokumen yang dicari' : 'Pilih sumber jawaban AI', wide: true, ok: 'Terapkan', body: `<div class="field"><label>Cakupan</label>
      <label class="row" style="font-weight:400"><input type="radio" name="mode" value="all" ${cur.mode === 'all' ? 'checked' : ''}> Seluruh koleksi dokumen (${docs.length})</label>
      ${cols.length ? `<label class="row" style="font-weight:400"><input type="radio" name="mode" value="col" ${cur.mode === 'col' ? 'checked' : ''}> Koleksi: <select name="col" style="width:auto">${cols.map(k => `<option value="${esc(k.id)}" ${cur.col === k.id ? 'selected' : ''}>${esc(k.name)} (${k.ids.length})</option>`).join('')}</select></label>` : ''}
      <label class="row" style="font-weight:400"><input type="radio" name="mode" value="docs" ${cur.mode === 'docs' ? 'checked' : ''}> Dokumen tertentu (satu atau beberapa):</label></div>
      <input id="pf" placeholder="Saring nama dokumen…" aria-label="Saring" style="margin-bottom:8px">
      <div class="pickl" id="pl">${docs.map(m => `<label data-n="${esc(Q.fold(m.name))}"><input type="checkbox" class="check" name="ids" value="${esc(m.id)}" ${(cur.ids || []).includes(m.id) ? 'checked' : ''}>${V.kindBadge(m)}<span>${esc(m.name)}<br><span class="muted small">${esc(DM.catName(m.cat))} · ${m.pages} ${DM.unitWord(m)}</span></span></label>`).join('')}</div>`,
      onOpen: f => {
        $('#pf', f).addEventListener('input', e => { const v = Q.fold(e.target.value); $$('#pl label', f).forEach(l => l.hidden = !l.dataset.n.includes(v)); });
        $$('input[name=ids]', f).forEach(x => x.addEventListener('change', () => { const r = $('input[value=docs]', f); if (r) r.checked = true; }));
      }
    });
    if (!fd) return;
    const mode = fd.get('mode') || 'all';
    const sc = mode === 'docs' ? { mode, ids: fd.getAll('ids').map(String) } : mode === 'col' ? { mode, col: fd.get('col') } : { mode: 'all' };
    if (mode === 'docs' && !sc.ids.length) { DM.toast('Pilih minimal satu dokumen', 'err'); return; }
    if (c.msgs.length) { const n = C.newChat(sc); n.scope = sc; } else c.scope = sc;
    C.render();
  };
  C.start = scope => { C.newChat(scope); if (location.hash === '#chat') C.render(); else location.hash = 'chat'; };
  C.open = id => { S.view.chatId = id; if (location.hash === '#chat') C.render(); else location.hash = 'chat'; };

  C.refPanel = () => {
    const c = chatObj(); const all = [];
    c.msgs.forEach((m, i) => (m.a?.sources || []).forEach((s, si) => all.push({ i, si, s, q: m.q })));
    V.panel(`<div class="panelhead"><h3 class="sp">Referensi halaman</h3><button class="icon-btn" data-act="closePanel" aria-label="Tutup">${icon('x')}</button></div>
      ${all.length ? all.map(r => { const d = S.docs.get(r.s.docId); if (!d) return ''; return `<div class="src" style="margin-bottom:10px"><div class="muted small">${esc(r.q.slice(0, 70))}</div><b class="small">${esc(d.name)}</b><div class="pbtns">${r.s.pages.map(n => `<button class="ghost" data-act="open" data-id="${esc(d.id)}" data-page="${n}">${esc(DM.pageWord(d, n))}</button>`).join('')}</div></div>`; }).join('') : '<div class="empty small">Referensi dari jawaban akan muncul di sini.</div>'}
      <h3 style="margin-top:18px">Dokumen dalam cakupan</h3><div class="list">${C.scopeIds(c.scope).map(id => S.docs.get(id)).map(d => `<button class="li" data-act="info" data-id="${esc(d.id)}">${V.kindBadge(d)}<div class="sp"><div class="t">${esc(d.name)}</div><div class="m">${d.pages} ${DM.unitWord(d)}</div></div></button>`).join('')}</div>`);
  };
})();
