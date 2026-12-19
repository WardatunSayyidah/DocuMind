/* DocuMind extraction: turn an uploaded file into pages of text that keep original page numbers */
'use strict';
(function () {
  const { S, sleep } = DM;
  const EXT = {
    pdf: 'pdf', docx: 'docx', docm: 'docx', pptx: 'pptx', ppsx: 'pptx', xlsx: 'sheet', xlsm: 'sheet', xls: 'sheet', ods: 'sheet', csv: 'sheet', tsv: 'sheet',
    odt: 'odt', odp: 'odp', txt: 'text', md: 'text', markdown: 'text', json: 'text', log: 'text', xml: 'text', rtf: 'rtf', html: 'html', htm: 'html',
    png: 'image', jpg: 'image', jpeg: 'image', webp: 'image', gif: 'image'
  };
  const MIME = {
    pdf: 'application/pdf', txt: 'text/plain', md: 'text/markdown', markdown: 'text/markdown', csv: 'text/csv', tsv: 'text/tab-separated-values', json: 'application/json', log: 'text/plain', xml: 'text/plain',
    html: 'text/plain', htm: 'text/plain', png: 'image/png', jpg: 'image/jpeg', jpeg: 'image/jpeg', webp: 'image/webp', gif: 'image/gif',
    docx: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document', pptx: 'application/vnd.openxmlformats-officedocument.presentationml.presentation',
    xlsx: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', xls: 'application/vnd.ms-excel', odt: 'application/vnd.oasis.opendocument.text',
    odp: 'application/vnd.oasis.opendocument.presentation', ods: 'application/vnd.oasis.opendocument.spreadsheet', rtf: 'application/rtf'
  };
  const LEGACY = { doc: 'Word 97-2003 (.doc)', ppt: 'PowerPoint 97-2003 (.ppt)', pages: 'Apple Pages', key: 'Keynote', numbers: 'Numbers' };
  const extOf = name => (String(name).match(/\.([a-z0-9]+)$/i) || [, ''])[1].toLowerCase();
  const kindOf = name => EXT[extOf(name)] || null;
  const accept = Object.keys(EXT).map(e => '.' + e).join(',');

  const clean = t => String(t || '').replace(/\u0000/g, '').replace(/[ \t\u00a0]+/g, ' ').replace(/ *\n */g, '\n').replace(/\n{3,}/g, '\n\n').trim();

  /* split long free text into readable sections at paragraph boundaries */
  function splitSections(text, size = 3000) {
    const paras = text.split(/\n{2,}/); const out = []; let cur = '';
    for (const p of paras) {
      if (cur && cur.length + p.length > size) { out.push(cur); cur = ''; }
      if (p.length > size * 1.6) { for (let i = 0; i < p.length; i += size) out.push(p.slice(i, i + size)); continue; }
      cur += (cur ? '\n\n' : '') + p;
    }
    if (cur) out.push(cur);
    return out.length ? out : [''];
  }

  /* ---------------- PDF ---------------- */
  async function pdfDoc(buf) {
    const pdfjs = await DM.pdfLib();
    return pdfjs.getDocument({ data: new Uint8Array(buf), isEvalSupported: false }).promise;
  }
  function itemsToText(items) {
    let out = ''; let lastY = null;
    for (const it of items) {
      if (!('str' in it)) continue;
      const y = it.transform ? Math.round(it.transform[5]) : null;
      if (lastY !== null && y !== null && Math.abs(y - lastY) > 2 && !out.endsWith('\n')) out += '\n';
      else if (out && !/[\s-]$/.test(out) && it.str && !/^\s/.test(it.str)) out += ' ';
      out += it.str;
      if (it.hasEOL) out += '\n';
      lastY = y;
    }
    return clean(out);
  }
  async function extractPdf(buf, prog) {
    const pdf = await pdfDoc(buf.slice(0));
    let labels = null; try { labels = await pdf.getPageLabels(); } catch (e) { }
    const pages = [];
    for (let i = 1; i <= pdf.numPages; i++) {
      const pg = await pdf.getPage(i);
      const tc = await pg.getTextContent();
      pages.push({ n: i, label: labels && labels[i - 1] && labels[i - 1] !== String(i) ? labels[i - 1] : '', text: itemsToText(tc.items) });
      pg.cleanup();
      if (i % 5 === 0 || i === pdf.numPages) prog(`Mengekstrak teks ${i}/${pdf.numPages} halaman`);
    }
    await pdf.destroy();
    return { pages, basis: 'pdf' };
  }

  /* ---------------- XML helpers ---------------- */
  const parseXml = s => new DOMParser().parseFromString(s, 'application/xml');
  const byLocal = (root, name) => Array.from(root.getElementsByTagName('*')).filter(e => e.localName === name);

  /* ---------------- DOCX ---------------- */
  async function extractDocx(buf, prog) {
    const JSZip = await DM.zipLib();
    const zip = await JSZip.loadAsync(buf);
    const f = zip.file('word/document.xml'); if (!f) throw new Error('Isi dokumen Word tidak ditemukan');
    prog('Membaca struktur Word');
    const xml = parseXml(await f.async('string'));
    let declared = 0;
    try { const app = zip.file('docProps/app.xml'); if (app) { const m = (await app.async('string')).match(/<Pages>(\d+)<\/Pages>/); if (m) declared = +m[1]; } } catch (e) { }
    const body = byLocal(xml, 'body')[0]; if (!body) throw new Error('Dokumen Word kosong');
    const pages = [[]]; let rendered = 0; let line = '';
    const pushLine = () => { pages[pages.length - 1].push(line); line = ''; };
    const newPage = kind => {
      const cur = pages[pages.length - 1];
      if (line.trim() || cur.some(l => l.trim())) { pushLine(); pages.push([]); if (kind === 'r') rendered++; }
    };
    const walk = node => {
      for (const c of node.childNodes) {
        if (c.nodeType !== 1) continue;
        const n = c.localName;
        if (n === 't') line += c.textContent;
        else if (n === 'tab') line += '\t';
        else if (n === 'lastRenderedPageBreak') newPage('r');
        else if (n === 'br') { if (c.getAttribute('w:type') === 'page') newPage('h'); else { pushLine(); } }
        else if (n === 'p') {
          const pb = byLocal(c, 'pageBreakBefore')[0]; if (pb && pb.getAttribute('w:val') !== '0' && pb.getAttribute('w:val') !== 'false') newPage('h');
          walk(c); pushLine();
        } else if (n === 'tc') { walk(c); line += ' | '; }
        else if (n === 'tr') { walk(c); pushLine(); }
        else if (n === 'pPr' || n === 'rPr' || n === 'sectPr' || n === 'instrText' || n === 'delText') continue;
        else walk(c);
      }
    };
    walk(body); if (line) pushLine();
    let out = pages.map(ls => clean(ls.join('\n'))).filter((t, i, a) => t || a.length === 1);
    let basis = 'page';
    if (rendered === 0 && out.length === 1 && out[0].length > 4000) { out = splitSections(out[0]); basis = 'section'; }
    return { pages: out.map((t, i) => ({ n: i + 1, label: '', text: t })), basis, declaredPages: declared, pageSource: rendered ? 'Word layout' : (out.length > 1 && basis === 'page' ? 'page break manual' : '') };
  }

  /* ---------------- PPTX ---------------- */
  async function extractPptx(buf, prog) {
    const JSZip = await DM.zipLib();
    const zip = await JSZip.loadAsync(buf);
    let order = [];
    try {
      const pres = parseXml(await zip.file('ppt/presentation.xml').async('string'));
      const rels = parseXml(await zip.file('ppt/_rels/presentation.xml.rels').async('string'));
      const map = {}; byLocal(rels, 'Relationship').forEach(r => map[r.getAttribute('Id')] = r.getAttribute('Target'));
      order = byLocal(pres, 'sldId').map(s => 'ppt/' + String(map[s.getAttribute('r:id')] || '').replace(/^\/?ppt\//, '').replace(/^\.\.\//, '')).filter(p => zip.file(p));
    } catch (e) { }
    if (!order.length) order = Object.keys(zip.files).filter(p => /^ppt\/slides\/slide\d+\.xml$/.test(p)).sort((a, b) => +a.match(/(\d+)\.xml/)[1] - +b.match(/(\d+)\.xml/)[1]);
    const paraText = x => byLocal(x, 'p').map(p => byLocal(p, 't').map(t => t.textContent).join('')).filter(Boolean).join('\n');
    const pages = [];
    for (let i = 0; i < order.length; i++) {
      const x = parseXml(await zip.file(order[i]).async('string'));
      let t = paraText(x);
      try {
        const relP = order[i].replace(/slides\/(slide\d+\.xml)$/, 'slides/_rels/$1.rels');
        const rf = zip.file(relP);
        if (rf) {
          const r = parseXml(await rf.async('string'));
          const nt = byLocal(r, 'Relationship').find(e => /notesSlide/.test(e.getAttribute('Type') || ''));
          if (nt) {
            const np = 'ppt/' + nt.getAttribute('Target').replace(/^\.\.\//, '');
            const nf = zip.file(np);
            if (nf) { const nx = paraText(parseXml(await nf.async('string'))).replace(/^\d+$/m, '').trim(); if (nx) t += '\n\nCatatan pembicara:\n' + nx; }
          }
        }
      } catch (e) { }
      pages.push({ n: i + 1, label: '', text: clean(t) });
      prog(`Membaca slide ${i + 1}/${order.length}`);
    }
    return { pages, basis: 'slide' };
  }

  /* ---------------- ODT / ODP ---------------- */
  async function extractOdf(buf, kind) {
    const JSZip = await DM.zipLib();
    const zip = await JSZip.loadAsync(buf);
    const x = parseXml(await zip.file('content.xml').async('string'));
    if (kind === 'odp') {
      const slides = byLocal(x, 'page');
      return { pages: slides.map((s, i) => ({ n: i + 1, label: '', text: clean(byLocal(s, 'p').map(p => p.textContent).join('\n')) })), basis: 'slide' };
    }
    const pages = [[]];
    const walk = node => {
      for (const c of node.childNodes) {
        if (c.nodeType === 3) { pages[pages.length - 1].push(c.textContent); continue; }
        if (c.nodeType !== 1) continue;
        if (c.localName === 'soft-page-break') { pages.push([]); continue; }
        walk(c);
        if (c.localName === 'p' || c.localName === 'h') pages[pages.length - 1].push('\n');
      }
    };
    const body = byLocal(x, 'text')[0] || x.documentElement; walk(body);
    let out = pages.map(p => clean(p.join(''))).filter(Boolean); let basis = 'page';
    if (out.length <= 1 && (out[0] || '').length > 4000) { out = splitSections(out[0] || ''); basis = 'section'; }
    return { pages: out.map((t, i) => ({ n: i + 1, label: '', text: t })), basis };
  }

  /* ---------------- spreadsheets ---------------- */
  async function extractSheet(buf, prog) {
    const XLSX = await DM.xlsxLib();
    prog('Membaca lembar kerja');
    const wb = XLSX.read(new Uint8Array(buf), { type: 'array', cellDates: true });
    const pages = [];
    for (const name of wb.SheetNames) {
      const rows = XLSX.utils.sheet_to_json(wb.Sheets[name], { header: 1, raw: false, defval: '' });
      const lines = rows.map((r, i) => ({ i: i + 1, s: r.map(v => String(v).trim()).join(' | ').replace(/( \| )+$/, '') })).filter(r => r.s.replace(/[| ]/g, ''));
      if (!lines.length) { pages.push({ n: pages.length + 1, label: name, text: '' }); continue; }
      let cur = []; let size = 0; let from = lines[0].i;
      const flush = (to) => { pages.push({ n: pages.length + 1, label: cur.length === lines.length ? name : `${name} (baris ${from}–${to})`, text: cur.map(l => `[${l.i}] ${l.s}`).join('\n') }); cur = []; size = 0; };
      for (const l of lines) {
        if (cur.length && size + l.s.length > 12000) { flush(cur[cur.length - 1].i); from = l.i; }
        cur.push(l); size += l.s.length + 6;
      }
      if (cur.length) flush(cur[cur.length - 1].i);
    }
    return { pages, basis: 'sheet' };
  }

  /* ---------------- plain text / html / rtf ---------------- */
  function decodeText(buf) {
    let t = new TextDecoder('utf-8').decode(buf);
    if (t.includes('\uFFFD')) { try { t = new TextDecoder('windows-1252').decode(buf); } catch (e) { } }
    return t;
  }
  function extractText(buf, kind) {
    let t = decodeText(buf);
    if (kind === 'html') t = new DOMParser().parseFromString(t, 'text/html').body?.innerText || new DOMParser().parseFromString(t, 'text/html').body?.textContent || '';
    if (kind === 'rtf') t = t.replace(/\\par[d]?/g, '\n').replace(/\{\\\*[^}]*\}/g, '').replace(/\\'[0-9a-f]{2}/gi, '').replace(/\\[a-z]+-?\d* ?/gi, '').replace(/[{}]/g, '');
    if (t.includes('\f')) {
      const parts = t.split('\f');
      return { pages: parts.map((p, i) => ({ n: i + 1, label: '', text: clean(p) })), basis: 'page' };
    }
    return { pages: splitSections(clean(t)).map((p, i) => ({ n: i + 1, label: '', text: p })), basis: 'section' };
  }

  /* ---------------- OCR with Claude vision ---------------- */
  async function ocrCaps() {
    if (!S.sample) return null;
    try { const l = await S.sample.limits(); return l.images || null; } catch (e) { return null; }
  }
  async function renderPdfPageBlob(pdf, n, maxW = 1600) {
    const pg = await pdf.getPage(n);
    const v1 = pg.getViewport({ scale: 1 });
    const scale = Math.min(2.5, maxW / v1.width);
    const vp = pg.getViewport({ scale });
    const c = document.createElement('canvas'); c.width = Math.ceil(vp.width); c.height = Math.ceil(vp.height);
    const ctx = c.getContext('2d'); ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, c.width, c.height);
    await pg.render({ canvasContext: ctx, viewport: vp }).promise;
    pg.cleanup();
    return new Promise(r => c.toBlob(r, 'image/jpeg', 0.85));
  }
  const OCR_PROMPT = n => `Kamu adalah mesin OCR. Ada ${n} gambar halaman dokumen hasil scan, berurutan. Salin SELURUH teks yang terlihat pada setiap gambar persis seperti aslinya (bahasa asli, ejaan asli, angka asli), mengikuti urutan baca. Jangan menerjemahkan, meringkas, menambah, atau memperbaiki isi. Tabel tulis per baris dengan pemisah " | ". Jika sebuah gambar tidak berisi teks, tulis string kosong. Balas HANYA dengan JSON array berisi ${n} string, satu per gambar, sesuai urutan. Contoh bentuk: ["teks halaman 1", "teks halaman 2"]`;
  async function ocrBlobs(blobs) {
    const arr = await S.sample.json(OCR_PROMPT(blobs.length), { images: blobs, modelTier: 'default' });
    if (!Array.isArray(arr)) throw new Error('Hasil OCR tidak terbaca');
    return blobs.map((_, i) => clean(String(arr[i] ?? '')));
  }
  /* run OCR on given PDF pages (1-based). returns {n:text} */
  async function ocrPdfPages(buf, nums, prog) {
    const caps = await ocrCaps(); if (!caps) throw new Error('OCR tidak tersedia di tampilan ini');
    const pdf = await pdfDoc(buf.slice(0));
    const per = Math.max(1, Math.min(3, caps.maxCount || 1));
    const out = {};
    for (let i = 0; i < nums.length; i += per) {
      const grp = nums.slice(i, i + per);
      prog(`OCR halaman ${grp[0]}${grp.length > 1 ? '–' + grp[grp.length - 1] : ''} (${Math.min(i + per, nums.length)}/${nums.length})`);
      const blobs = []; for (const n of grp) blobs.push(await renderPdfPageBlob(pdf, n));
      const texts = await ocrBlobs(blobs);
      grp.forEach((n, k) => out[n] = texts[k]);
    }
    await pdf.destroy();
    return out;
  }
  async function shrinkImage(file, maxW = 1800) {
    const bmp = await createImageBitmap(file);
    const s = Math.min(1, maxW / bmp.width);
    const c = document.createElement('canvas'); c.width = Math.round(bmp.width * s); c.height = Math.round(bmp.height * s);
    const ctx = c.getContext('2d'); ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, c.width, c.height); ctx.drawImage(bmp, 0, 0, c.width, c.height);
    return new Promise(r => c.toBlob(r, 'image/jpeg', 0.88));
  }

  /* ---------------- main entry ---------------- */
  async function extract(file, prog) {
    const ext = extOf(file.name);
    if (LEGACY[ext]) throw new Error(`Format ${LEGACY[ext]} belum bisa dibaca di browser. Simpan ulang sebagai PDF atau format modern (DOCX/PPTX) lalu upload lagi.`);
    const kind = kindOf(file.name);
    if (!kind) throw new Error('Format .' + (ext || '?') + ' belum didukung');
    prog('Membaca file');
    const buf = await file.arrayBuffer();
    let r;
    if (kind === 'pdf') r = await extractPdf(buf, prog);
    else if (kind === 'docx') r = await extractDocx(buf, prog);
    else if (kind === 'pptx') r = await extractPptx(buf, prog);
    else if (kind === 'odt' || kind === 'odp') r = await extractOdf(buf, kind);
    else if (kind === 'sheet') r = await extractSheet(buf, prog);
    else if (kind === 'image') r = { pages: [{ n: 1, label: '', text: '' }], basis: 'image' };
    else r = extractText(buf, kind);
    r.ext = ext; r.kind = kind; r.buf = buf;
    r.mime = file.type || MIME[ext] || 'application/octet-stream';
    if (ext === 'html' || ext === 'htm' || ext === 'xml') r.mime = 'text/plain';
    return r;
  }
  const lowText = p => (p.text || '').replace(/\s/g, '').length < 25;

  DM.X = { extract, extOf, kindOf, accept, ocrPdfPages, ocrBlobs, ocrCaps, shrinkImage, lowText, pdfDoc, itemsToText, MIME };
})();
