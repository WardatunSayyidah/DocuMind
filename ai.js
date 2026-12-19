/* DocuMind AI: retrieval-augmented answers with page citations verified against stored page text */
'use strict';
(function () {
  const { S, Q } = DM;

  function catalog(ids) {
    const a2id = {}, id2a = {};
    const lines = ids.map((id, i) => {
      const m = S.docs.get(id); const al = 'D' + (i + 1); a2id[al] = id; id2a[id] = al;
      const pages = S.text.get(id) || [];
      return `${al}: "${m.name}" — ${pages.length} ${DM.unitWord(m)}, kategori ${DM.catName(m.cat)}${m.tags?.length ? ', tag ' + m.tags.join(', ') : ''}`;
    });
    return { a2id, id2a, text: lines.join('\n') };
  }
  const labelOf = (id, n) => { const p = Q.pageOf(id, n); return p && p.label ? p.label : ''; };
  const block = (al, id, n, txt) => { const lb = labelOf(id, n); const m = S.docs.get(id); return `<<${al} | ${DM.unitWord(m)} ${n}${lb ? (m.basis === 'sheet' ? ` | sheet "${lb}"` : ` | nomor tercetak "${lb}"`) : ''}>>\n${txt}`; };

  async function caps() { try { return await S.sample.limits(); } catch (e) { return {}; } }

  /* ---------- 1. plan: intent + keyword expansion (semantic) ---------- */
  async function plan(question, cat, history) {
    const prev = history.slice(-2).map(h => 'Q: ' + h.q).join('\n');
    const prompt = `Kamu membantu mesin pencari dokumen pribadi. Analisis pertanyaan pengguna dan siapkan rencana pencarian.
Dokumen yang boleh dipakai:
${cat.text}
${prev ? '\nPertanyaan sebelumnya (untuk memahami rujukan seperti "dokumen ini"):\n' + prev + '\n' : ''}
Pertanyaan: ${question}

Balas HANYA JSON:
{"intent":"locate|page|summary|chapter|compare|exists|general",
 "docs":["D1"],            // dokumen yang disebut/dirujuk; kosong = semua
 "pages":[{"doc":"D1","from":25,"to":25}],   // hanya jika pengguna menyebut nomor halaman/slide
 "chapter":"",            // mis. "3" jika menanyakan bab 3
 "keywords":["..."]}      // 8-16 kata/frasa pencarian: istilah dari pertanyaan, sinonim, istilah teknis, padanan Bahasa Indonesia DAN Inggris, dan cara lain dokumen mungkin menuliskannya (mis. "penyebab inflasi" -> "faktor kenaikan harga", "inflation causes", "determinan inflasi")`;
    try {
      const r = await S.sample.json(prompt, { modelTier: 'quick', cache: false });
      return { intent: r.intent || 'general', docs: (r.docs || []).filter(a => cat.a2id[a]), pages: Array.isArray(r.pages) ? r.pages : [], chapter: String(r.chapter || ''), keywords: (r.keywords || []).map(String).slice(0, 20) };
    } catch (e) {
      if (['not_granted', 'sampling_disabled', 'rate_limited', 'session_expired'].includes(e.code)) throw e;
      return { intent: 'general', docs: [], pages: [], chapter: '', keywords: [] };
    }
  }

  /* chapter detection: find page where "BAB 3"/"Chapter 3" heading starts and where next starts */
  const ROM = ['', 'i', 'ii', 'iii', 'iv', 'v', 'vi', 'vii', 'viii', 'ix', 'x', 'xi', 'xii'];
  function chapterPages(id, ch) {
    const pages = S.text.get(id) || []; const num = parseInt(ch, 10); if (!num) return [];
    const head = k => new RegExp(`(^|\\n)\\s*(bab|chapter|bagian)\\s+(${k}|${ROM[k] || 'zz'})\\b`, 'i');
    // skip table-of-contents hits: prefer a later page where heading starts near top
    const starts = pages.filter(p => head(num).test(p.text.slice(0, 400)));
    const start = starts.length ? starts[starts.length > 1 ? 1 : 0] : pages.find(p => head(num).test(p.text));
    if (!start) return [];
    const after = pages.filter(p => p.n > start.n);
    const next = after.find(p => head(num + 1).test(p.text.slice(0, 400)));
    const end = next ? next.n - 1 : Math.min(pages[pages.length - 1].n, start.n + 25);
    return pages.filter(p => p.n >= start.n && p.n <= end).map(p => p.n);
  }

  /* ---------- 2. gather context ---------- */
  function gather(question, pl, scopeIds, cat) {
    const ids = pl.docs.length ? pl.docs.map(a => cat.a2id[a]) : scopeIds;
    const blocks = []; const used = new Set(); let size = 0; const MAX = 110000;
    const addPage = (id, n, txt) => {
      const key = id + ':' + n; if (used.has(key)) return; const t = txt ?? (Q.pageOf(id, n) || {}).text; if (t == null) return;
      if (size + t.length > MAX) return; used.add(key); size += t.length; blocks.push(block(cat.id2a[id], id, n, t));
    };
    for (const pr of pl.pages || []) {
      const id = cat.a2id[pr.doc] || (ids.length === 1 ? ids[0] : null); if (!id) continue;
      const from = +pr.from || 0; const to = Math.min(+pr.to || from, from + 6);
      for (let n = from - 1; n <= to + 1; n++) if (n > 0) addPage(id, n);
    }
    if (pl.chapter) for (const id of ids) chapterPages(id, pl.chapter).slice(0, 18).forEach(n => addPage(id, n));
    if (['summary', 'compare'].includes(pl.intent)) {
      for (const id of ids.slice(0, 6)) {
        const pages = S.text.get(id) || [];
        const key = pages.filter(p => /(kesimpulan|simpulan|conclusion|abstrak|abstract|ringkasan|executive summary|summary|metode penelitian|metodologi|research method)/i.test(p.text.slice(0, 1500))).slice(0, 4);
        [...pages.slice(0, 2), ...key].forEach(p => addPage(id, p.n));
        if (pages.length <= 6) pages.forEach(p => addPage(id, p.n));
      }
    }
    const terms = [question, ...pl.keywords];
    const hits = Q.rank(terms, { docIds: ids, limit: 18 });
    for (const h of hits) {
      const pg = Q.pageOf(h.p.d, h.p.n); if (!pg) continue;
      // whole page when short, otherwise passage with surrounding context
      if (pg.text.length < 3500) addPage(h.p.d, h.p.n, pg.text);
      else addPage(h.p.d, h.p.n, (h.p.s > 0 ? '…' : '') + pg.text.slice(Math.max(0, h.p.s - 700), Math.min(pg.text.length, h.p.e + 700)) + '…');
    }
    if (!blocks.length && ids.length === 1) { (S.text.get(ids[0]) || []).slice(0, 8).forEach(p => addPage(ids[0], p.n)); }
    return { blocks, used, ids, hits };
  }

  /* ---------- 3. answer ---------- */
  const RULES = `Kamu adalah DocuMind, asisten riset yang HANYA menjawab dari isi dokumen pengguna yang diberikan di bawah. Aturan wajib:
1. Gunakan hanya teks dokumen pada blok <<Dx | halaman n>>. Jangan memakai pengetahuan umum untuk mengisi fakta yang tidak ada di dokumen.
2. Nomor halaman HARUS persis nomor n dari label blok tempat informasi itu berada. Jangan pernah menebak nomor halaman. Jika label punya "nomor tercetak", tetap pakai n.
3. Setiap klaim penting harus punya kutipan: salin kata demi kata (verbatim, tanpa diubah, tanpa "..." di tengah) 1-3 kalimat dari blok tersebut, maks 350 karakter per kutipan.
4. Jika informasi tidak ada di dokumen, set "found": false dan katakan dengan jujur apa yang tidak ditemukan. Boleh sebut hal terdekat yang ada, dengan sumbernya.
5. Jawab dalam Bahasa Indonesia yang jelas dan terstruktur (paragraf pendek, poin "- ", **tebal** seperlunya). Jika dokumen berbahasa Inggris, jelaskan dalam Bahasa Indonesia tetapi kutipan tetap bahasa asli.
6. Jika informasi ada di beberapa halaman, cantumkan SEMUA halaman relevan.
7. Untuk perbandingan antar dokumen, isi "table" (kolom: Aspek lalu satu kolom per dokumen) dan jelaskan persamaan serta perbedaan.
8. Jika konteks belum cukup dan alat tersedia, gunakan search_documents atau read_pages dulu (maksimal beberapa kali), lalu jawab.`;
  const FORMAT = `Balas HANYA dengan JSON:
{"found":true,
 "answer":"jawaban terstruktur",
 "sources":[{"doc":"D1","pages":[25,26],"topic":"topik singkat","quotes":[{"page":25,"text":"kutipan verbatim"}]}],
 "table":null,
 "notFound":""}
"table" bila perlu: {"columns":["Aspek","D1","D2"],"rows":[["...","...","..."]]}.`;

  function tools(cat, scopeIds, onStatus, extraUsed) {
    return [
      {
        name: 'search_documents', description: 'Cari bagian dokumen yang relevan dengan kata kunci/frasa (Indonesia atau Inggris). Mengembalikan potongan teks dengan label dokumen dan nomor halaman.',
        inputSchema: { type: 'object', properties: { query: { type: 'string' }, doc: { type: 'string', description: 'opsional, mis. D1' } }, required: ['query'] },
        execute(inp) {
          const q = String(inp.query || ''); onStatus('Mencari: ' + q);
          const ids = inp.doc && cat.a2id[inp.doc] ? [cat.a2id[inp.doc]] : scopeIds;
          const hits = Q.rank([q], { docIds: ids, limit: 8 });
          if (!hits.length) return 'Tidak ada hasil untuk "' + q + '".';
          return hits.map(h => { extraUsed.add(h.p.d + ':' + h.p.n); const pg = Q.pageOf(h.p.d, h.p.n); return block(cat.id2a[h.p.d], h.p.d, h.p.n, pg.text.slice(Math.max(0, h.p.s - 300), h.p.e + 300)); }).join('\n\n').slice(0, 30000);
        }
      },
      {
        name: 'read_pages', description: 'Baca teks lengkap halaman tertentu dari satu dokumen (maks 5 halaman per panggilan).',
        inputSchema: { type: 'object', properties: { doc: { type: 'string' }, from: { type: 'integer' }, to: { type: 'integer' } }, required: ['doc', 'from'] },
        execute(inp) {
          const id = cat.a2id[String(inp.doc)]; if (!id) throw new Error('Dokumen tidak dikenal: ' + inp.doc);
          const from = Math.max(1, +inp.from || 1); const to = Math.min(+inp.to || from, from + 4);
          onStatus(`Membaca ${S.docs.get(id).name} hlm ${from}${to > from ? '–' + to : ''}`);
          const out = [];
          for (let n = from; n <= to; n++) { const p = Q.pageOf(id, n); if (p) { extraUsed.add(id + ':' + n); out.push(block(cat.id2a[id], id, n, p.text)); } }
          return out.length ? out.join('\n\n').slice(0, 30000) : 'Halaman tidak ada. Dokumen ini memiliki ' + (S.text.get(id) || []).length + ' halaman.';
        }
      }
    ];
  }

  async function ask(question, scopeIds, history, { onStatus = () => { }, signal } = {}) {
    if (!S.sample) throw { code: 'not_granted' };
    scopeIds = scopeIds.filter(id => S.docs.has(id) && S.text.has(id));
    if (!scopeIds.length) throw { code: 'no_docs', message: 'Belum ada dokumen terpilih yang sudah diproses.' };
    const cat = catalog(scopeIds);
    onStatus('Memahami pertanyaan');
    const pl = await plan(question, cat, history);
    onStatus('Mencari di ' + scopeIds.length + ' dokumen');
    const g = gather(question, pl, scopeIds, cat);
    onStatus(`Membaca ${g.blocks.length} bagian dokumen`);
    const extraUsed = new Set();
    const cp = await caps();
    const turns = [];
    history.slice(-3).forEach(h => { turns.push({ role: 'user', content: h.q }); turns.push({ role: 'assistant', content: (h.a && h.a.answer) || '(tidak ada jawaban)' }); });
    const ctx = `${RULES}\n\nDaftar dokumen:\n${cat.text}\n\nKONTEKS DOKUMEN:\n${g.blocks.join('\n\n') || '(tidak ada bagian yang cocok dari pencarian awal)'}\n\n${FORMAT}`;
    const input = [{ role: 'user', content: ctx }, ...turns, { role: 'user', content: 'Pertanyaan: ' + question + '\n\n(Ingat: jawab HANYA JSON sesuai format.)' }];
    const opts = { signal, modelTier: 'default' };
    if (cp.tools) opts.tools = tools(cat, scopeIds, onStatus, extraUsed);
    onStatus('Menyusun jawaban');
    const raw = await S.sample.json(input, opts);
    const used = new Set([...g.used, ...extraUsed]);
    return verify(raw, cat, used, pl);
  }

  /* ---------- 4. verification: every page & quote is checked against stored text ---------- */
  function verify(raw, cat, used, pl) {
    const res = { found: !!raw.found, answer: String(raw.answer || '').trim(), notFound: String(raw.notFound || ''), sources: [], table: null, warnings: [], plan: { intent: pl.intent, keywords: pl.keywords } };
    if (raw.table && Array.isArray(raw.table.columns) && Array.isArray(raw.table.rows)) {
      res.table = { columns: raw.table.columns.map(c => { const id = cat.a2id[String(c)]; return id ? S.docs.get(id).name : String(c); }), rows: raw.table.rows.slice(0, 30).map(r => (Array.isArray(r) ? r : []).map(String)) };
    }
    // replace aliases in answer text with names
    res.answer = res.answer.replace(/\bD(\d{1,2})\b/g, (m) => cat.a2id[m] ? '«' + S.docs.get(cat.a2id[m]).name + '»' : m);
    let dropped = 0;
    for (const s of Array.isArray(raw.sources) ? raw.sources : []) {
      const id = cat.a2id[String(s.doc)]; if (!id) { dropped++; continue; }
      const pages = S.text.get(id) || []; const exists = n => pages.some(p => p.n === n);
      const src = { docId: id, topic: String(s.topic || ''), pages: new Set(), quotes: [], unverifiedPages: [] };
      for (const q of Array.isArray(s.quotes) ? s.quotes : []) {
        const t = String(q.text || '').trim(); let n = +q.page;
        let loc = exists(n) ? Q.locate(Q.pageOf(id, n).text, t) : null; let moved = false;
        if (!loc) { // search the rest of the document for this quote
          for (const p of pages) { const l = Q.locate(p.text, t); if (l) { loc = l; moved = n !== p.n; n = p.n; break; } }
        }
        if (!loc) { dropped++; continue; }
        const pg = Q.pageOf(id, n);
        src.quotes.push({ page: n, text: pg.text.slice(loc.start, loc.end), start: loc.start, end: loc.end, exact: loc.exact, score: loc.score, moved });
        src.pages.add(n);
      }
      for (const n0 of Array.isArray(s.pages) ? s.pages : []) {
        const n = +n0; if (!exists(n)) { dropped++; continue; }
        if (src.pages.has(n)) continue;
        if (used.has(id + ':' + n)) src.pages.add(n); else { src.unverifiedPages.push(n); }
      }
      src.pages = Array.from(src.pages).sort((a, b) => a - b);
      if (src.pages.length || src.quotes.length) res.sources.push(src);
    }
    if (dropped) res.warnings.push(`${dropped} rujukan atau kutipan dari AI tidak cocok dengan teks dokumen sehingga tidak ditampilkan.`);
    if (res.found && !res.sources.some(s => s.quotes.length)) res.warnings.push('Tidak ada kutipan yang bisa diverifikasi untuk jawaban ini. Periksa halaman sumber sebelum memakainya.');
    return res;
  }

  /* ---------- semantic search ---------- */
  async function semantic(q, scopeIds, onStatus = () => { }) {
    const cat = catalog(scopeIds);
    onStatus('Memperluas makna pertanyaan');
    const ex = await S.sample.json(`Untuk mencari di dokumen, berikan 10-16 kata atau frasa yang bermakna sama atau berkaitan erat dengan kueri berikut: sinonim, istilah teknis, istilah akademik, padanan Bahasa Indonesia dan Inggris, dan cara lain penulis mungkin membahasnya.\nKueri: ${q}\nBalas HANYA JSON: {"terms":["..."]}`, { modelTier: 'quick' });
    const terms = [q, ...((ex && ex.terms) || []).map(String)];
    onStatus('Mencari kandidat bagian');
    const hits = Q.rank(terms, { docIds: scopeIds, limit: 24 });
    if (!hits.length) return { terms, results: [] };
    onStatus('Menilai relevansi makna');
    const list = hits.map((h, i) => `[${i}] ${cat.id2a[h.p.d]} hlm ${h.p.n}: ${Q.passageText(h.p).replace(/\s+/g, ' ').slice(0, 700)}`).join('\n');
    let judged = [];
    try {
      judged = await S.sample.json(`Kueri pengguna: "${q}"\nNilai seberapa relevan MAKNA setiap potongan dokumen terhadap kueri (meski kata-katanya berbeda). Skala 0 (tidak relevan) sampai 3 (sangat relevan). Alasan singkat dalam Bahasa Indonesia (maks 15 kata), hanya berdasarkan isi potongan.\n\n${list}\n\nBalas HANYA JSON array: [{"i":0,"score":3,"why":"..."}]`, { modelTier: 'quick' });
    } catch (e) { if (e.code === 'not_granted') throw e; }
    const by = new Map((Array.isArray(judged) ? judged : []).map(j => [+j.i, j]));
    const results = hits.map((h, i) => ({ ...h, ai: by.get(i) })).filter(r => !by.size || (r.ai && r.ai.score >= 2))
      .sort((a, b) => (b.ai?.score || 0) - (a.ai?.score || 0) || b.sc - a.sc);
    return { terms, results, judged: by.size > 0 };
  }


  /* ---------- local answer (no AI): best matching pages + original sentences ---------- */
  function local(question, scopeIds) {
    scopeIds = scopeIds.filter(id => S.docs.has(id) && S.text.has(id));
    if (!scopeIds.length) throw { code: 'no_docs' };
    const res = { found: false, answer: '', notFound: '', sources: [], table: null, warnings: [], plan: { intent: 'local', keywords: [] } };
    const pm = question.match(/\b(?:halaman|hlm\.?|hal\.?|slide|sheet|page|bagian)\s*(?:ke-?\s*)?(\d{1,5})(?:\s*(?:-|–|sampai|s\.?\s*d\.?|hingga)\s*(\d{1,5}))?/i);
    const rest = Q.tokens(question.replace(pm ? pm[0] : '', '')).filter(t => !['isi', 'tampil', 'lihat', 'baca', 'tuli', 'tulis', 'sebut'].includes(t));
    if (pm && rest.length === 0) {
      const from = +pm[1]; const to = Math.min(+(pm[2] || pm[1]), from + 4);
      for (const id of scopeIds.slice(0, 5)) {
        const pages = []; const quotes = [];
        for (let n = from; n <= to; n++) { const p = Q.pageOf(id, n); if (!p) continue; pages.push(n); const t = p.text.slice(0, 900); quotes.push({ page: n, text: t + (p.text.length > 900 ? '…' : ''), start: 0, end: t.length, exact: true, local: true }); }
        if (pages.length) res.sources.push({ docId: id, topic: '', pages, quotes, unverifiedPages: [] });
      }
      res.found = res.sources.length > 0;
      res.answer = res.found ? `Isi ${DM.unitWord(S.docs.get(res.sources[0].docId))} ${from}${to > from ? '–' + to : ''} ditampilkan di bawah${res.sources.length > 1 ? ` dari ${res.sources.length} dokumen` : ''}. Buka halaman sumber untuk membaca selengkapnya.` : `Dokumen terpilih tidak memiliki halaman ${from}.`;
      return res;
    }
    const qt = Array.from(new Set(Q.tokens(question)));
    const shown = Array.from(new Set(Q.words(question).filter(w => w.length > 2 && !Q.STOP.has(w))));
    res.plan.keywords = shown;
    if (!qt.length) { res.answer = 'Pertanyaan belum berisi kata kunci yang bisa dicari. Sebutkan topik atau istilahnya, mis. "regresi linear".'; return res; }
    const hits = Q.rank([question], { docIds: scopeIds, limit: 24 });
    const cover = p => { const tk = new Set(Q.tokens(Q.passageText(p))); return qt.filter(t => tk.has(t)).length / qt.length; };
    const need = qt.length === 1 ? 1 : qt.length <= 3 ? 0.66 : 0.5;
    const top = hits[0]?.sc || 0;
    const good = hits.filter(h => h.sc >= top * 0.3 && cover(h.p) >= need).slice(0, 10);
    if (!good.length) {
      const near = hits[0];
      res.answer = `Tidak ditemukan pembahasan yang memuat ${shown.length ? '"' + shown.join(' ') + '"' : 'kata kunci tersebut'} di dokumen terpilih. Coba sinonim, istilah bahasa Inggris, atau kata yang lebih umum.`;
      if (near) { const d = S.docs.get(near.p.d); res.answer += `\n\nKecocokan sebagian terdekat: «${d.name}» ${DM.unitWord(d)} ${near.p.n}.`; }
      return res;
    }
    const sentences = t => { const out = []; const re = /[^.!?]+?(?:[.!?]+(?=\s|$)|\n\s*\n|$)/g; let m; while ((m = re.exec(t))) { if (!m[0]) { re.lastIndex++; continue; } let s = m.index; const txt = m[0]; const nl = txt.indexOf('\n'); if (nl > 0 && nl < 90 && /^[^a-z]*$/.test(txt.slice(0, nl))) s += nl + 1; if (t.slice(s, m.index + txt.length).trim().length > 3) out.push({ s, e: m.index + txt.length }); if (re.lastIndex >= t.length) break; } return out; };
    const byDoc = new Map();
    for (const h of good) {
      const pg = Q.pageOf(h.p.d, h.p.n); const ss = sentences(pg.text);
      let best = null;
      ss.forEach((x, i) => { const tk = new Set(Q.tokens(pg.text.slice(x.s, x.e))); const sc = qt.filter(t => tk.has(t)).length; if (sc && (!best || sc > best.sc)) best = { sc, i }; });
      if (!best) continue;
      let s = ss[best.i].s, e = ss[best.i].e;
      if (e - s < 90 && ss[best.i + 1]) e = ss[best.i + 1].e;
      if (e - s > 420) e = s + 420;
      while (s < e && /\s/.test(pg.text[s])) s++;
      const first = pg.text.split('\n')[0].trim();
      if (!byDoc.has(h.p.d)) byDoc.set(h.p.d, { docId: h.p.d, topic: '', pages: [], quotes: [], unverifiedPages: [] });
      const src = byDoc.get(h.p.d);
      if (!src.topic && first.length > 3 && first.length < 90) src.topic = first;
      src.pages.push(h.p.n);
      if (src.quotes.length < 3) src.quotes.push({ page: h.p.n, text: pg.text.slice(s, e).trim(), start: s, end: e, exact: true, local: true });
    }
    res.sources = Array.from(byDoc.values()).slice(0, 6);
    res.sources.forEach(s => s.pages.sort((a, b) => a - b));
    res.found = res.sources.length > 0;
    const b = res.sources[0]; const bd = S.docs.get(b.docId);
    const total = res.sources.reduce((a, s) => a + s.pages.length, 0);
    res.answer = `${/^\s*(apakah|apa\s+ada|adakah)\b/i.test(question) ? 'Ya, ada. ' : ''}Ditemukan ${total} ${total > 1 ? 'halaman' : 'halaman'} yang relevan di ${res.sources.length} dokumen. Paling relevan: «${bd.name}» ${DM.unitWord(bd)} ${b.quotes[0].page}.\n` +
      res.sources.map(s => { const d = S.docs.get(s.docId); return `- «${d.name}»: ${DM.unitWord(d)} ${DM.C.ranges(s.pages)}`; }).join('\n') +
      `\n\nKutipan di bawah adalah kalimat asli yang paling cocok dengan kata kunci: ${shown.join(', ')}.`;
    return res;
  }

  /* ---------- light markdown (escaped first) ---------- */
  function md(t) {
    const lines = DM.esc(t).split(/\n/); let out = ''; let inList = false;
    const inline = s => s.replace(/\*\*(.+?)\*\*/g, '<b>$1</b>').replace(/(^|[^*])\*(?!\s)(.+?)\*(?!\*)/g, '$1<i>$2</i>').replace(/`([^`]+)`/g, '<code>$1</code>').replace(/«(.+?)»/g, '<span class="dref">$1</span>');
    for (const l of lines) {
      const m = l.match(/^\s*(?:[-•*]|\d+[.)])\s+(.*)/);
      if (m) { if (!inList) { out += '<ul>'; inList = true; } out += '<li>' + inline(m[1]) + '</li>'; continue; }
      if (inList) { out += '</ul>'; inList = false; }
      const h = l.match(/^#{1,4}\s+(.*)/);
      if (h) out += '<h4>' + inline(h[1]) + '</h4>'; else if (l.trim()) out += '<p>' + inline(l) + '</p>';
    }
    if (inList) out += '</ul>';
    return out;
  }

  DM.AI = { ask, local, semantic, md, catalog, chapterPages };
})();
