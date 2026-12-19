/* DocuMind (GitHub Pages + akun): login Supabase, data & file tersimpan per akun dan dikunci dengan Row Level Security */
'use strict';
(function () {
  const cfg = window.DOCUMIND_CONFIG || {};
  const T = 'dm_kv', BUCKET = 'documind';
  let sb = null, user = null, resolveReady;
  const ready = new Promise(r => { resolveReady = r; });
  const esc = v => String(v ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  window.DM_LOCAL = true; window.DM_CLOUD = true;

  /* ---------------- auth screen ---------------- */
  const gate = document.createElement('div'); gate.id = 'auth';
  document.addEventListener('DOMContentLoaded', () => document.body.appendChild(gate));
  let curMode = '';
  function show(mode, msg = '', kind = '') {
    curMode = mode;
    const note = msg ? `<div class="anote ${kind}">${esc(msg)}</div>` : '';
    const forms = {
      login: `<h2>Masuk</h2><p class="muted">Masuk untuk membuka perpustakaan dokumen Anda.</p>${note}
        <form data-f="login"><div class="field"><label for="aE">Email</label><input id="aE" name="email" type="email" autocomplete="email" required></div>
        <div class="field"><label for="aP">Password</label><input id="aP" name="password" type="password" autocomplete="current-password" required></div>
        <button class="acc wide" type="submit">Masuk</button></form>
        <div class="alinks"><button class="link" data-go="forgot">Lupa password?</button><span>Belum punya akun? <button class="link" data-go="signup">Daftar</button></span></div>`,
      signup: `<h2>Daftar</h2><p class="muted">Buat akun dengan email dan password. Data Anda hanya bisa dibuka oleh akun ini.</p>${note}
        <form data-f="signup"><div class="field"><label for="sE">Email</label><input id="sE" name="email" type="email" autocomplete="email" required></div>
        <div class="field"><label for="sP">Password</label><input id="sP" name="password" type="password" autocomplete="new-password" minlength="8" required><span class="hint">Minimal 8 karakter</span></div>
        <div class="field"><label for="sP2">Ulangi password</label><input id="sP2" name="password2" type="password" autocomplete="new-password" minlength="8" required></div>
        <button class="acc wide" type="submit">Daftar</button></form>
        <div class="alinks"><span>Sudah punya akun? <button class="link" data-go="login">Masuk</button></span></div>`,
      forgot: `<h2>Lupa password</h2><p class="muted">Masukkan email akun Anda. Kami kirim link untuk membuat password baru.</p>${note}
        <form data-f="forgot"><div class="field"><label for="fE">Email</label><input id="fE" name="email" type="email" autocomplete="email" required></div>
        <button class="acc wide" type="submit">Kirim link reset</button></form>
        <div class="alinks"><button class="link" data-go="login">Kembali ke Masuk</button></div>`,
      recovery: `<h2>Buat password baru</h2><p class="muted">Masukkan password baru untuk akun Anda.</p>${note}
        <form data-f="recovery"><div class="field"><label for="rP">Password baru</label><input id="rP" name="password" type="password" autocomplete="new-password" minlength="8" required></div>
        <div class="field"><label for="rP2">Ulangi password baru</label><input id="rP2" name="password2" type="password" autocomplete="new-password" minlength="8" required></div>
        <button class="acc wide" type="submit">Simpan password</button></form>`,
      setup: `<h2>Belum dikonfigurasi</h2>${note}<p>Aplikasi ini butuh project Supabase untuk akun dan penyimpanan. Isi <code>SUPABASE_URL</code> dan <code>SUPABASE_ANON_KEY</code> di file <code>js/config.js</code>, lalu jalankan <code>setup.sql</code> di Supabase. Langkah lengkapnya ada di README.</p>`,
      loading: `<div class="status" style="justify-content:center;padding:30px"><span class="dots"><i></i><i></i><i></i></span> Memeriksa sesi…</div>`
    };
    gate.innerHTML = `<div class="aside"><div class="brand"><span class="logo"></span><div><b>DocuMind</b><small>Perpustakaan dokumen pribadi</small></div></div>
      <h1>Semua dokumen Anda, bisa dicari sampai ke halamannya.</h1><p>Upload PDF, Word, PowerPoint, dan Excel. Cari isi, lihat halaman asli, dan temukan kutipan. Data tersimpan di akun Anda dan bisa dibuka dari perangkat mana pun.</p></div>
      <div class="amain"><div class="acard">${forms[mode]}</div></div>`;
    gate.hidden = false;
    gate.querySelectorAll('[data-go]').forEach(b => b.addEventListener('click', () => show(b.dataset.go)));
    const f = gate.querySelector('form'); if (f) { f.addEventListener('submit', onSubmit); setTimeout(() => { if (!/INPUT|TEXTAREA/.test(document.activeElement?.tagName || '')) f.querySelector('input')?.focus(); }, 30); }
  }
  const trErr = e => {
    const m = String(e?.message || e || '');
    if (/invalid login credentials/i.test(m)) return 'Email atau password salah.';
    if (/email not confirmed/i.test(m)) return 'Email belum dikonfirmasi. Buka link konfirmasi di email Anda (cek juga folder spam).';
    if (/already registered|already exists/i.test(m)) return 'Email ini sudah terdaftar. Silakan masuk atau gunakan Lupa password.';
    if (/rate limit|too many/i.test(m)) return 'Terlalu banyak percobaan atau email terkirim. Tunggu beberapa saat lalu coba lagi.';
    if (/password should be|weak/i.test(m)) return 'Password terlalu lemah. Gunakan minimal 8 karakter dengan kombinasi huruf dan angka.';
    if (/failed to fetch|network/i.test(m)) return 'Tidak bisa terhubung ke server. Periksa koneksi internet atau konfigurasi Supabase.';
    return m || 'Terjadi kesalahan.';
  };
  const redirect = () => location.href.split('#')[0];
  async function onSubmit(e) {
    e.preventDefault();
    const f = e.target; const fd = new FormData(f); const btn = f.querySelector('button[type=submit]'); btn.disabled = true;
    const email = String(fd.get('email') || '').trim(); const pw = String(fd.get('password') || ''); const pw2 = fd.get('password2');
    try {
      if (pw2 != null && pw !== String(pw2)) throw new Error('Kedua password tidak sama.');
      if (f.dataset.f === 'login') {
        const { error } = await sb.auth.signInWithPassword({ email, password: pw }); if (error) throw error;
      } else if (f.dataset.f === 'signup') {
        if (pw.length < 8) throw new Error('Password minimal 8 karakter.');
        const { data, error } = await sb.auth.signUp({ email, password: pw, options: { emailRedirectTo: redirect() } }); if (error) throw error;
        if (data.user && Array.isArray(data.user.identities) && data.user.identities.length === 0) throw new Error('already registered');
        if (!data.session) show('login', 'Pendaftaran berhasil. Kami mengirim link konfirmasi ke ' + email + '. Buka link itu, lalu masuk di sini.', 'ok');
      } else if (f.dataset.f === 'forgot') {
        const { error } = await sb.auth.resetPasswordForEmail(email, { redirectTo: redirect() }); if (error) throw error;
        show('login', 'Jika email terdaftar, link reset password sudah dikirim ke ' + email + '. Cek juga folder spam.', 'ok');
      } else if (f.dataset.f === 'recovery') {
        if (pw.length < 8) throw new Error('Password minimal 8 karakter.');
        const { error } = await sb.auth.updateUser({ password: pw }); if (error) throw error;
        recovering = false; history.replaceState(null, '', redirect()); enter((await sb.auth.getUser()).data.user, 'Password berhasil diganti.');
      }
    } catch (err) { show(f.dataset.f, trErr(err), 'err'); }
    finally { btn.disabled = false; }
  }
  let entered = false, recovering = false;
  function enter(u, msg) {
    if (!u) return;
    if (entered) { if (user && user.id !== u.id) location.reload(); return; }
    entered = true; user = u; gate.hidden = true; gate.innerHTML = '';
    resolveReady(); addAccountBox(msg);
  }
  function addAccountBox(msg) {
    const put = () => {
      const foot = document.querySelector('.side-foot'); if (!foot) return setTimeout(put, 100);
      const box = document.createElement('div'); box.className = 'acct';
      box.innerHTML = `<span class="small" title="${esc(user.email)}">${esc(user.email)}</span><button class="ghost" id="logoutBtn" type="button">Keluar</button>`;
      foot.prepend(box);
      box.querySelector('#logoutBtn').addEventListener('click', logout);
      if (msg && window.DM) DM.toast(msg);
    };
    put();
  }
  async function logout() {
    try { await sb.auth.signOut(); } catch (e) { }
    location.href = redirect();
  }
  window.DMLogout = logout;

  async function init() {
    if (!window.supabase || !cfg.SUPABASE_URL || !cfg.SUPABASE_ANON_KEY) { show('setup', !window.supabase ? 'Library Supabase gagal dimuat.' : ''); return; }
    show('loading');
    sb = window.supabase.createClient(cfg.SUPABASE_URL, cfg.SUPABASE_ANON_KEY, { auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true } });
    if (/type=recovery/.test(location.hash) || /type=recovery/.test(location.search)) recovering = true;
    sb.auth.onAuthStateChange((ev, session) => {
      if (ev === 'PASSWORD_RECOVERY') { recovering = true; show('recovery'); return; }
      if (ev === 'SIGNED_OUT') { if (entered) location.href = redirect(); else if (curMode === 'loading') show('login'); return; }
      if (session?.user && !recovering) enter(session.user);
    });
    const { data } = await sb.auth.getSession();
    if (recovering) { show('recovery'); return; }
    if (data.session?.user) enter(data.session.user); else if (!entered && curMode === 'loading') show('login');
    if (/error_description=/.test(location.hash)) {
      const p = new URLSearchParams(location.hash.slice(1)); show('login', 'Link tidak valid atau sudah kedaluwarsa: ' + (p.get('error_description') || '') + '. Minta link baru.', 'err');
    }
  }
  document.addEventListener('DOMContentLoaded', init);

  /* ---------------- db shim on table dm_kv ---------------- */
  const chk = r => { if (r.error) throw { code: /quota|exceed|too large/i.test(r.error.message) ? 'quota_exceeded' : 'unavailable', message: r.error.message }; return r.data; };
  const clone = v => v === undefined || v === null ? undefined : JSON.parse(JSON.stringify(v));
  const snap = (id, data) => { const d = clone(data); return { id, exists: d !== undefined, data: () => d, metadata: { fromCache: false, hasPendingWrites: false } }; };
  const likeEsc = s => s.replace(/[\\%_]/g, m => '\\' + m);
  const docRef = path => ({
    id: path.split('/').pop(), path,
    get: async () => { const d = chk(await sb.from(T).select('data').eq('path', path).maybeSingle()); return snap(path.split('/').pop(), d ? d.data : undefined); },
    set: async data => { chk(await sb.from(T).upsert({ user_id: user.id, path, data: clone(data), updated_at: new Date().toISOString() }, { onConflict: 'user_id,path' })); },
    update: async data => {
      const cur = chk(await sb.from(T).select('data').eq('path', path).maybeSingle()); if (!cur) throw { code: 'invalid_argument', message: 'Dokumen tidak ada' };
      chk(await sb.from(T).update({ data: { ...cur.data, ...clone(data) }, updated_at: new Date().toISOString() }).eq('path', path));
    },
    delete: async () => { chk(await sb.from(T).delete().eq('path', path)); },
    collection: p => colRef(path + '/' + p)
  });
  const colRef = path => ({
    path, doc: id => docRef(path + '/' + (id || Date.now().toString(36) + Math.random().toString(36).slice(2))),
    get: async () => {
      const rows = []; const N = 500;
      for (let from = 0; ; from += N) {
        const d = chk(await sb.from(T).select('path,data').like('path', likeEsc(path) + '/%').order('path').range(from, from + N - 1));
        rows.push(...d); if (d.length < N) break;
      }
      const docs = rows.filter(r => !r.path.slice(path.length + 1).includes('/')).map(r => snap(r.path.split('/').pop(), r.data));
      return { docs, size: docs.length, empty: !docs.length, metadata: { fromCache: false } };
    }
  });

  /* ---------------- file storage (private bucket, folder per user) ---------------- */
  const urls = new Map();
  const key = id => user.id + '/' + id;
  const assets = {
    upload: async blob => {
      const id = 'b' + Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
      const r = await sb.storage.from(BUCKET).upload(key(id), blob, { contentType: blob.type || 'application/octet-stream', upsert: false });
      if (r.error) throw { code: 'upload_failed', message: r.error.message };
      const url = URL.createObjectURL(blob); urls.set(id, url);
      return { id, url, sizeBytes: blob.size, contentType: blob.type };
    },
    getBlob: async id => { const r = await sb.storage.from(BUCKET).download(key(id)); if (r.error) throw new Error('File asli tidak bisa diunduh: ' + r.error.message); return r.data; },
    urlFor: async id => { if (urls.has(id)) return urls.get(id); const b = await assets.getBlob(id); const u = URL.createObjectURL(b); urls.set(id, u); return u; },
    list: async () => { const r = await sb.storage.from(BUCKET).list(user.id, { limit: 1000 }); const items = r.data || []; return { assets: [], usage: { bytes: items.reduce((a, f) => a + (f.metadata?.size || 0), 0) } }; },
    delete: async id => { await sb.storage.from(BUCKET).remove([key(id)]); if (urls.has(id)) { URL.revokeObjectURL(urls.get(id)); urls.delete(id); } }
  };

  /* ---------------- backup & restore ---------------- */
  const b64 = blob => new Promise(r => { const fr = new FileReader(); fr.onload = () => r(String(fr.result).split(',')[1] || ''); fr.readAsDataURL(blob); });
  async function allRows() { const rows = []; for (let from = 0; ; from += 500) { const d = chk(await sb.from(T).select('path,data').order('path').range(from, from + 499)); rows.push(...d); if (d.length < 500) break; } return rows; }
  async function exportAll() {
    const rows = await allRows(); const blobs = {};
    const files = (await sb.storage.from(BUCKET).list(user.id, { limit: 1000 })).data || [];
    for (const f of files) { try { const b = await assets.getBlob(f.name); blobs[f.name] = { type: b.type, data: await b64(b) }; } catch (e) { console.warn(e); } }
    return new Blob([JSON.stringify({ app: 'DocuMind', version: 1, exportedAt: new Date().toISOString(), kv: Object.fromEntries(rows.map(r => [r.path, r.data])), blobs })], { type: 'application/json' });
  }
  async function importAll(file) {
    const j = JSON.parse(await file.text());
    if (j.app !== 'DocuMind' || !j.kv) throw new Error('File ini bukan backup DocuMind');
    chk(await sb.from(T).delete().eq('user_id', user.id));
    const old = (await sb.storage.from(BUCKET).list(user.id, { limit: 1000 })).data || [];
    if (old.length) await sb.storage.from(BUCKET).remove(old.map(f => key(f.name)));
    const entries = Object.entries(j.kv);
    for (let i = 0; i < entries.length; i += 50) chk(await sb.from(T).upsert(entries.slice(i, i + 50).map(([path, data]) => ({ user_id: user.id, path, data })), { onConflict: 'user_id,path' }));
    for (const [id, v] of Object.entries(j.blobs || {})) {
      const bin = atob(v.data); const u = new Uint8Array(bin.length); for (let i = 0; i < bin.length; i++) u[i] = bin.charCodeAt(i);
      const r = await sb.storage.from(BUCKET).upload(key(id), new Blob([u], { type: v.type }), { contentType: v.type || 'application/octet-stream', upsert: true });
      if (r.error) throw new Error('Gagal mengembalikan file: ' + r.error.message);
    }
  }
  window.DMLocal = { exportAll, importAll };

  const db = { doc: docRef, collection: colRef };
  window.claude = { use: async n => { await ready; return ({ db, assets })[n] || null; } };
})();
