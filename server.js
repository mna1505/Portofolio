// Portfolio Local-CMS — tanpa dependency. Butuh Node.js 22.13+ (memakai node:sqlite bawaan).
// Admin berjalan lokal; setiap perubahan data otomatis diekspor ke public/data.json untuk hosting statis.
const http = require('http'), fs = require('fs'), path = require('path'), crypto = require('crypto');
const { DatabaseSync } = require('node:sqlite');

const PORT = process.env.PORT || 3000;
const ADMIN_PASSWORD = process.env.ADMIN_PASSWORD || 'admin123';
const PUB = path.join(__dirname, 'public'), UP = path.join(PUB, 'uploads'), DATA = path.join(__dirname, 'data');
fs.mkdirSync(UP, { recursive: true }); fs.mkdirSync(DATA, { recursive: true });

const db = new DatabaseSync(path.join(DATA, 'portfolio.db'));
db.exec(`
CREATE TABLE IF NOT EXISTS settings(key TEXT PRIMARY KEY, value TEXT NOT NULL DEFAULT '');
CREATE TABLE IF NOT EXISTS items(
  id INTEGER PRIMARY KEY AUTOINCREMENT, type TEXT NOT NULL, sort INTEGER NOT NULL DEFAULT 0,
  data TEXT NOT NULL, updated_at TEXT DEFAULT CURRENT_TIMESTAMP);
CREATE INDEX IF NOT EXISTS idx_items_type ON items(type, sort);`);

// Definisi form admin. Tambah field/tipe baru di sini, GUI admin otomatis ikut.
// t: text | textarea | url | image | audio | file
const SCHEMA = {
  settings: { label: 'Profil & Tampilan', fields: [
    { k: 'brand', label: 'Nama brand (logo)', t: 'text' },
    { k: 'heroTitle', label: 'Judul hero', t: 'text' },
    { k: 'heroTagline', label: 'Tagline hero', t: 'text' },
    { k: 'heroImageLeft', label: 'Gambar hero kiri', t: 'image' },
    { k: 'heroImageRight', label: 'Gambar hero kanan', t: 'image' },
    { k: 'aboutTitle', label: 'Judul About', t: 'text' },
    { k: 'about', label: 'Teks About (pisahkan paragraf dengan baris kosong)', t: 'textarea' },
    { k: 'profileImage1', label: 'Foto profil 1', t: 'image' },
    { k: 'profileImage2', label: 'Foto profil 2 (bergantian)', t: 'image' },
    { k: 'cvAts', label: 'File CV ATS (PDF / link)', t: 'file' },
    { k: 'cvKreatif', label: 'File CV Kreatif (gambar / PDF / link)', t: 'file' },
    { k: 'email', label: 'Email', t: 'text' },
    { k: 'footerName', label: 'Nama di footer', t: 'text' },
    { k: 'footerRole', label: 'Peran di footer', t: 'text' },
    { k: 'footerCopy', label: 'Teks copyright', t: 'text' } ] },
  experience: { label: 'Pengalaman', title: 'title', sub: 'org', thumb: 'image', fields: [
    { k: 'title', label: 'Judul', t: 'text', req: 1 }, { k: 'org', label: 'Instansi', t: 'text' },
    { k: 'period', label: 'Periode (mis. 2025 - Present)', t: 'text' },
    { k: 'description', label: 'Deskripsi', t: 'textarea' }, { k: 'image', label: 'Foto / sertifikat', t: 'image' } ] },
  project: { label: 'Proyek', title: 'title', sub: 'category', thumb: 'image', fields: [
    { k: 'title', label: 'Judul', t: 'text', req: 1 }, { k: 'subtitle', label: 'Keterangan singkat', t: 'text' },
    { k: 'category', label: 'Kategori (ketik baru untuk membuat kategori)', t: 'text', req: 1, list: 'category' },
    { k: 'link', label: 'Link proyek (opsional)', t: 'url' }, { k: 'image', label: 'Gambar', t: 'image', req: 1 },
    { k: 'description', label: 'Deskripsi (opsional)', t: 'textarea' } ] },
  skill: { label: 'Skills', title: 'name', sub: 'description', thumb: 'icon', fields: [
    { k: 'name', label: 'Nama', t: 'text', req: 1 }, { k: 'description', label: 'Deskripsi', t: 'textarea' },
    { k: 'icon', label: 'Ikon', t: 'image' } ] },
  song: { label: 'Lagu', title: 'title', sub: 'artist', thumb: 'cover', fields: [
    { k: 'title', label: 'Judul lagu', t: 'text', req: 1 }, { k: 'artist', label: 'Artis', t: 'text' },
    { k: 'file', label: 'File audio (mp3 / link)', t: 'audio', req: 1 }, { k: 'cover', label: 'Cover', t: 'image' } ] },
  social: { label: 'Sosial Media', title: 'label', sub: 'url', thumb: 'icon', fields: [
    { k: 'label', label: 'Nama', t: 'text', req: 1 }, { k: 'url', label: 'URL', t: 'url', req: 1 },
    { k: 'icon', label: 'Ikon (kosong = pakai huruf awal)', t: 'image' } ] }
};
const TYPES = Object.keys(SCHEMA).filter(t => t !== 'settings');

// Seed otomatis saat database masih kosong
if (db.prepare('SELECT COUNT(*) c FROM items').get().c === 0 && fs.existsSync(path.join(__dirname, 'seed-data.json'))) {
  const seed = JSON.parse(fs.readFileSync(path.join(__dirname, 'seed-data.json'), 'utf8'));
  const setS = db.prepare('INSERT OR REPLACE INTO settings(key,value) VALUES(?,?)');
  const addI = db.prepare('INSERT INTO items(type,sort,data) VALUES(?,?,?)');
  for (const [k, v] of Object.entries(seed.settings)) setS.run(k, v);
  for (const [t, list] of Object.entries(seed.items)) list.forEach((d, i) => addI.run(t, i, JSON.stringify(d)));
  console.log('Database diisi dari seed-data.json');
}

// ---------- helper ----------
const MIME = { '.html': 'text/html; charset=utf-8', '.css': 'text/css', '.js': 'text/javascript', '.json': 'application/json',
  '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.gif': 'image/gif', '.webp': 'image/webp', '.svg': 'image/svg+xml',
  '.mp3': 'audio/mpeg', '.ogg': 'audio/ogg', '.wav': 'audio/wav', '.m4a': 'audio/mp4', '.pdf': 'application/pdf' };
const UPLOAD_EXT = new Set(['.png', '.jpg', '.jpeg', '.gif', '.webp', '.svg', '.mp3', '.ogg', '.wav', '.m4a', '.pdf']);
const send = (res, code, obj) => { res.writeHead(code, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' }); res.end(JSON.stringify(obj)); };
const readJson = (req, max = 1e6) => new Promise((ok, no) => {
  let n = 0; const ch = [];
  req.on('data', c => { n += c.length; if (n > max) { no(new Error('Body terlalu besar')); req.destroy(); } else ch.push(c); });
  req.on('end', () => { try { ok(JSON.parse(Buffer.concat(ch).toString() || '{}')); } catch { no(new Error('JSON tidak valid')); } });
  req.on('error', no);
});
const sessions = new Map(), tries = new Map();
const cookieOf = req => Object.fromEntries((req.headers.cookie || '').split(';').map(s => s.trim().split('=')).filter(a => a[0]));
const authed = req => { const t = cookieOf(req).sid, e = sessions.get(t); if (e && e > Date.now()) return true; sessions.delete(t); return false; };
const safeEq = (a, b) => { const x = crypto.createHash('sha256').update(a).digest(), y = crypto.createHash('sha256').update(b).digest(); return crypto.timingSafeEqual(x, y); };

const clean = (type, body) => {                      // hanya simpan field yang ada di schema
  const out = {};
  for (const f of SCHEMA[type].fields) {
    const v = String(body[f.k] ?? '').trim().slice(0, 5000);
    if (f.req && !v) throw new Error(`"${f.label}" wajib diisi`);
    if (v && ['url', 'image', 'audio', 'file'].includes(f.t) && !/^(https?:\/\/|\/uploads\/|mailto:)/i.test(v)) throw new Error(`"${f.label}" harus berupa link http(s) atau file upload`);
    out[f.k] = v;
  }
  return out;
};
const rowOut = r => ({ id: r.id, ...JSON.parse(r.data) });
const list = type => db.prepare('SELECT * FROM items WHERE type=? ORDER BY sort, id').all(type).map(rowOut);
const settings = () => Object.fromEntries(db.prepare('SELECT key,value FROM settings').all().map(r => [r.key, r.value]));
const snapshot = () => ({ settings: settings(), items: Object.fromEntries(TYPES.map(t => [t, list(t)])) });

// ---------- ekspor statis: public/data.json ----------
// Path internal "/uploads/x.png" diubah jadi relatif "uploads/x.png" agar aman di subfolder (GitHub Pages: user.github.io/repo/).
const DATA_JSON = path.join(PUB, 'data.json');
const relPaths = v => typeof v === 'string' ? v.replace(/^\/uploads\//, 'uploads/')
  : Array.isArray(v) ? v.map(relPaths) : v && typeof v === 'object' ? Object.fromEntries(Object.entries(v).map(([k, x]) => [k, relPaths(x)])) : v;
function exportStatic() {
  const out = { generatedAt: new Date().toISOString(), ...relPaths(snapshot()) };
  const tmp = DATA_JSON + '.tmp';
  fs.writeFileSync(tmp, JSON.stringify(out, null, 2));        // tulis atomik: tidak pernah setengah jadi
  fs.renameSync(tmp, DATA_JSON);
  return { file: 'public/data.json', generatedAt: out.generatedAt, counts: Object.fromEntries(TYPES.map(t => [t, out.items[t].length])) };
}
const safeExport = () => { try { return exportStatic(); } catch (e) { console.error('Gagal ekspor data.json:', e.message); return null; } };
safeExport();   // data.json selalu ada & sinkron saat server start

// ---------- API ----------
async function api(req, res, url) {
  const p = url.pathname, m = req.method;
  if (p === '/api/public' && m === 'GET') return send(res, 200, snapshot());
  if (p === '/api/login' && m === 'POST') {
    const ip = req.socket.remoteAddress, t = tries.get(ip) || { n: 0, at: Date.now() };
    if (Date.now() - t.at > 9e5) { t.n = 0; t.at = Date.now(); }
    if (t.n >= 10) return send(res, 429, { error: 'Terlalu banyak percobaan. Coba lagi 15 menit lagi.' });
    const { password = '' } = await readJson(req);
    if (!safeEq(String(password), ADMIN_PASSWORD)) { t.n++; tries.set(ip, t); return send(res, 401, { error: 'Password salah' }); }
    const sid = crypto.randomBytes(24).toString('hex'); sessions.set(sid, Date.now() + 12 * 36e5);
    res.setHeader('Set-Cookie', `sid=${sid}; HttpOnly; SameSite=Strict; Path=/; Max-Age=43200`);
    return send(res, 200, { ok: true });
  }
  if (p === '/api/logout' && m === 'POST') { sessions.delete(cookieOf(req).sid); res.setHeader('Set-Cookie', 'sid=; Max-Age=0; Path=/'); return send(res, 200, { ok: true }); }
  if (!authed(req)) return send(res, 401, { error: 'Belum login' });

  if (p === '/api/schema' && m === 'GET') return send(res, 200, SCHEMA);
  if (p === '/api/admin/all' && m === 'GET') return send(res, 200, snapshot());
  if (p === '/api/export' && m === 'POST') { const r = safeExport(); return r ? send(res, 200, r) : send(res, 500, { error: 'Gagal menulis public/data.json' }); }
  if (p === '/api/settings' && m === 'PUT') {
    const body = await readJson(req), st = db.prepare('INSERT OR REPLACE INTO settings(key,value) VALUES(?,?)');
    for (const f of SCHEMA.settings.fields) if (f.k in body) st.run(f.k, clean('settings', { ...settings(), ...body })[f.k]);
    safeExport();
    return send(res, 200, settings());
  }
  if (p === '/api/upload' && m === 'POST') {
    const name = decodeURIComponent(req.headers['x-filename'] || ''), ext = path.extname(name).toLowerCase();
    if (!UPLOAD_EXT.has(ext)) return send(res, 400, { error: 'Tipe file tidak didukung: ' + (ext || '?') });
    const base = path.basename(name, ext).toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 40) || 'file';
    const fname = `${base}-${crypto.randomBytes(3).toString('hex')}${ext}`, ws = fs.createWriteStream(path.join(UP, fname));
    let n = 0; const MAX = 60 * 1024 * 1024;
    return new Promise(done => {
      req.on('data', c => { n += c.length; if (n > MAX) { req.destroy(); ws.destroy(); fs.rm(path.join(UP, fname), () => {}); done(send(res, 413, { error: 'File melebihi 60 MB' })); } });
      req.pipe(ws);
      ws.on('finish', () => done(send(res, 200, { url: '/uploads/' + fname })));
      ws.on('error', () => done(send(res, 500, { error: 'Gagal menyimpan file' })));
    });
  }
  const mm = p.match(/^\/api\/items\/(\w+)(?:\/(\d+|reorder))?$/);
  if (mm && TYPES.includes(mm[1])) {
    const [, type, arg] = mm;
    if (!arg && m === 'POST') {
      const d = clean(type, await readJson(req));
      const next = (db.prepare('SELECT COALESCE(MAX(sort),-1)+1 n FROM items WHERE type=?').get(type).n);
      const r = db.prepare('INSERT INTO items(type,sort,data) VALUES(?,?,?)').run(type, next, JSON.stringify(d));
      safeExport();
      return send(res, 201, { id: Number(r.lastInsertRowid), ...d });
    }
    if (arg === 'reorder' && m === 'POST') {
      const { ids = [] } = await readJson(req), up = db.prepare('UPDATE items SET sort=? WHERE id=? AND type=?');
      ids.forEach((id, i) => up.run(i, Number(id), type)); safeExport(); return send(res, 200, { ok: true });
    }
    if (arg && m === 'PUT') {
      const d = clean(type, await readJson(req));
      db.prepare("UPDATE items SET data=?, updated_at=CURRENT_TIMESTAMP WHERE id=? AND type=?").run(JSON.stringify(d), Number(arg), type);
      safeExport();
      return send(res, 200, { id: Number(arg), ...d });
    }
    if (arg && m === 'DELETE') { db.prepare('DELETE FROM items WHERE id=? AND type=?').run(Number(arg), type); safeExport(); return send(res, 200, { ok: true }); }
  }
  return send(res, 404, { error: 'Endpoint tidak ditemukan' });
}

// ---------- static ----------
function serve(req, res, url) {
  let rel = decodeURIComponent(url.pathname);
  if (rel === '/admin' || rel === '/admin/') rel = '/admin.html';
  if (rel.endsWith('/')) rel += 'index.html';
  const file = path.join(PUB, path.normalize(rel));
  if (!file.startsWith(PUB + path.sep)) { res.writeHead(403); return res.end('Forbidden'); }
  fs.stat(file, (e, st) => {
    if (e || !st.isFile()) { res.writeHead(404); return res.end('Not found'); }
    const ext = path.extname(file).toLowerCase(), h = { 'Content-Type': MIME[ext] || 'application/octet-stream', 'Accept-Ranges': 'bytes',
      'Cache-Control': rel.startsWith('/uploads/') ? 'public, max-age=86400' : 'no-cache' };
    const range = /bytes=(\d*)-(\d*)/.exec(req.headers.range || '');        // dukung seek audio
    if (range) {
      const s = range[1] ? +range[1] : 0, en = range[2] ? +range[2] : st.size - 1;
      res.writeHead(206, { ...h, 'Content-Range': `bytes ${s}-${en}/${st.size}`, 'Content-Length': en - s + 1 });
      return fs.createReadStream(file, { start: s, end: en }).pipe(res);
    }
    res.writeHead(200, { ...h, 'Content-Length': st.size }); fs.createReadStream(file).pipe(res);
  });
}

http.createServer((req, res) => {
  const url = new URL(req.url, 'http://x');
  if (url.pathname.startsWith('/api/')) api(req, res, url).catch(e => send(res, 400, { error: e.message }));
  else serve(req, res, url);
}).listen(PORT, () => {
  console.log(`Portfolio : http://localhost:${PORT}\nAdmin     : http://localhost:${PORT}/admin`);
  if (ADMIN_PASSWORD === 'admin123') console.log('PERINGATAN: ganti password dengan  ADMIN_PASSWORD=passwordkamu node server.js');
});
