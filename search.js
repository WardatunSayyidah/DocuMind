/* DocuMind search: tokenizer, BM25 passage index, keyword search, quote location */
'use strict';
(function () {
  const { S, esc } = DM;
  const STOP = new Set(('yang dan di ke dari pada untuk dengan dalam ini itu atau adalah akan juga tidak oleh sebagai dapat bisa ada karena para serta saat agar maka jika telah sudah lebih secara antara tersebut yaitu bahwa pun hal apa apakah bagaimana mengapa kenapa dimana mana berapa siapa kapan halaman hal dokumen tentang mengenai pembahasan bahas membahas jelaskan penjelasan terdapat cari carikan tolong saya kamu ya the a an of to in on for and or is are be by with as at from that this it its was were which what where how why who does do about page pages document').split(' '));
  const PREF = ['meng', 'meny', 'mem', 'men', 'me', 'peng', 'peny', 'pem', 'pen', 'pe', 'di', 'ter', 'ber', 'per', 'ke'];
  const fold = s => String(s || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
  function stem(w) {
    if (w.length <= 4 || /\d/.test(w)) return w;
    w = w.replace(/(nya|lah|kah)$/, '');
    if (w.length > 6) w = w.replace(/(kan|an)$/, '');
    if (w.length > 6 && /[^aiueo]i$/.test(w)) w = w.slice(0, -1);
    for (const p of PREF) { if (w.startsWith(p) && w.length - p.length >= 4) { w = w.slice(p.length); break; } }
    if (w.length > 5) w = w.replace(/(ing|ed|es)$/, '').replace(/([^s])s$/, '$1');
    return w;
  }
  const words = s => fold(s).split(/[^a-z0-9]+/).filter(Boolean);
  const tokens = s => words(s).filter(w => w.length > 1 && !STOP.has(w)).map(stem);

  /* ---------- passage index ---------- */
  const IX = { passages: [], df: new Map(), avg: 1, docs: new Set(), dirty: true };
  function passagesOf(docId, pages) {
    const out = [];
    for (const p of pages) {
      const t = p.text || ''; if (!t.trim()) continue;
      const W = 900, STEP = 650;
      for (let s = 0; s < t.length; s += STEP) {
        let e = Math.min(t.length, s + W);
        const seg = t.slice(s, e);
        const toks = tokens(seg); const tf = new Map(); toks.forEach(k => tf.set(k, (tf.get(k) || 0) + 1));
        out.push({ d: docId, n: p.n, s, e, tf, len: toks.length || 1 });
        if (e >= t.length) break;
      }
    }
    return out;
  }
  function rebuild() {
    const ps = [];
    for (const [id, pages] of S.text) if (S.docs.has(id)) ps.push(...passagesOf(id, pages));
    const df = new Map(); let tot = 0;
    for (const p of ps) { tot += p.len; for (const k of p.tf.keys()) df.set(k, (df.get(k) || 0) + 1); }
    IX.passages = ps; IX.df = df; IX.avg = ps.length ? tot / ps.length : 1; IX.dirty = false;
  }
  const ensure = () => { if (IX.dirty) rebuild(); };
  const markDirty = () => { IX.dirty = true; };

  /* terms: array of strings (words or phrases). returns ranked passages */
  function rank(terms, { docIds = null, limit = 20 } = {}) {
    ensure();
    const allow = docIds ? new Set(docIds) : null;
    const qtoks = new Map();
    const phrases = [];
    for (const t of terms) {
      const tk = tokens(t); tk.forEach(k => qtoks.set(k, (qtoks.get(k) || 0) + 1));
      const f = words(t).join(' '); if (f.includes(' ')) phrases.push(f);
    }
    if (!qtoks.size) return [];
    const N = IX.passages.length || 1, k1 = 1.4, b = 0.7;
    const res = [];
    for (const p of IX.passages) {
      if (allow && !allow.has(p.d)) continue;
      let sc = 0; let hit = 0;
      for (const [k, qw] of qtoks) {
        const f = p.tf.get(k); if (!f) continue; hit++;
        const df = IX.df.get(k) || 1;
        const idf = Math.log(1 + (N - df + 0.5) / (df + 0.5));
        sc += qw * idf * (f * (k1 + 1)) / (f + k1 * (1 - b + b * p.len / IX.avg));
      }
      if (!sc) continue;
      sc *= 1 + 0.25 * (hit / qtoks.size);
      if (phrases.length) {
        const txt = words(passageText(p)).join(' ');
        for (const ph of phrases) if (txt.includes(ph)) sc *= 1.6;
      }
      res.push({ p, sc });
    }
    res.sort((a, b) => b.sc - a.sc);
    // keep the best passage per page
    const seen = new Set(); const out = [];
    for (const r of res) { const key = r.p.d + ':' + r.p.n; if (seen.has(key)) continue; seen.add(key); out.push(r); if (out.length >= limit) break; }
    return out;
  }
  function passageText(p) { const pg = pageOf(p.d, p.n); return pg ? pg.text.slice(p.s, p.e) : ''; }
  function pageOf(docId, n) { const ps = S.text.get(docId); return ps ? ps.find(x => x.n === n) || null : null; }

  /* ---------- keyword search: exact words/phrases per page ---------- */
  function keyword(q, { docIds = null, limit = 200 } = {}) {
    const raw = String(q || '').trim(); if (!raw) return [];
    const phrase = /^".+"$/.test(raw);
    const needles = phrase ? [fold(raw.slice(1, -1))] : fold(raw).split(/\s+/).filter(w => w.length > 1 && !STOP.has(w));
    if (!needles.length) needles.push(fold(raw));
    const out = [];
    for (const [id, pages] of S.text) {
      if (docIds && !docIds.includes(id)) continue; if (!S.docs.has(id)) continue;
      for (const p of pages) {
        const f = fold(p.text);
        if (!needles.every(n => f.includes(n))) continue;
        let count = 0; for (const n of needles) { let i = -1; while ((i = f.indexOf(n, i + 1)) !== -1) count++; }
        const first = f.indexOf(needles[0]);
        out.push({ d: id, n: p.n, count, pos: first, needles });
        if (out.length >= limit) return out;
      }
    }
    return out.sort((a, b) => b.count - a.count);
  }
  /* search names, categories, tags and content */
  function library(q) {
    const f = fold(q).trim(); if (!f) return { docs: [], pages: [] };
    const docs = DM.docsArr().filter(m => fold([m.name, DM.catName(m.cat), m.folder, (m.tags || []).join(' ')].join(' ')).includes(f));
    const pages = keyword(q, { limit: 60 });
    return { docs, pages };
  }

  /* ---------- snippets & highlight ---------- */
  function snippet(text, at, len = 260) {
    const s = Math.max(0, at - Math.floor(len / 3)); const e = Math.min(text.length, s + len);
    return (s > 0 ? '…' : '') + text.slice(s, e).replace(/\s+/g, ' ').trim() + (e < text.length ? '…' : '');
  }
  const reEsc = s => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  function highlight(text, needles) {
    const safe = esc(text);
    const ns = (needles || []).filter(n => n && n.length > 1).sort((a, b) => b.length - a.length);
    if (!ns.length) return safe;
    // fold-insensitive match on plain ascii approximations
    const re = new RegExp('(' + ns.map(n => reEsc(esc(n)).replace(/\s+/g, '\\s+')).join('|') + ')', 'gi');
    return safe.replace(re, '<mark>$1</mark>');
  }

  /* ---------- locate a quote in original page text (for verification + highlight) ---------- */
  function normMap(t) {
    let out = ''; const map = []; let sp = true;
    const f = t.normalize('NFD');
    // map from folded chars back to original indices (approximate for combining marks)
    let oi = 0;
    for (let i = 0; i < t.length; i++) {
      const ch = t[i].toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
      const c = /[a-z0-9]/.test(ch) ? ch : (/[\p{L}\p{N}]/u.test(ch) ? ch : ' ');
      if (c === ' ') { if (!sp) { out += ' '; map.push(i); sp = true; } }
      else { for (const x of c) { out += x; map.push(i); } sp = false; }
    }
    void f; void oi;
    return { s: out, map };
  }
  function locate(text, quote) {
    if (!text || !quote) return null;
    const A = normMap(text); const q = normMap(quote).s.trim();
    if (q.length < 8) return null;
    let i = A.s.indexOf(q);
    const ext = e => { let k = 0; while (k < 2 && e < text.length && /[.,;:!?)\]"'”’%]/.test(text[e])) { e++; k++; } return e; };
    if (i !== -1) return { start: A.map[i], end: ext(A.map[i + q.length - 1] + 1), exact: true, score: 1 };
    // fuzzy: sliding window over words
    const aw = []; const re = /\S+/g; let m;
    while ((m = re.exec(A.s))) aw.push({ w: m[0], i: m.index });
    const qw = q.split(' '); const L = qw.length; if (L < 3 || aw.length < 3) return null;
    const qset = new Map(); qw.forEach(w => qset.set(w, (qset.get(w) || 0) + 1));
    let best = null;
    for (let s = 0; s + 1 < aw.length; s++) {
      const win = Math.min(aw.length - s, L + 3);
      const cnt = new Map(); let hit = 0;
      for (let k = 0; k < win; k++) {
        const w = aw[s + k].w; const c = (cnt.get(w) || 0) + 1; cnt.set(w, c);
        if (c <= (qset.get(w) || 0)) hit++;
      }
      const sc = hit / L;
      if (!best || sc > best.sc) best = { sc, s, e: s + win - 1 };
      if (sc === 1) break;
    }
    if (!best || best.sc < 0.72) return null;
    const st = aw[best.s].i; const last = aw[best.e]; const en = last.i + last.w.length - 1;
    return { start: A.map[st], end: ext(A.map[en] + 1), exact: false, score: best.sc };
  }

  DM.Q = { tokens, words, fold, rank, keyword, library, snippet, highlight, locate, pageOf, passageText, rebuild, markDirty, ensure, IX, STOP };
})();
