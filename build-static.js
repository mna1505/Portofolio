// Menyalin public/ ke dist/ TANPA file admin, siap di-deploy ke hosting statis.
//   node build-static.js
const fs = require('fs'), path = require('path');
const SRC = path.join(__dirname, 'public'), OUT = path.join(__dirname, 'dist');
const EXCLUDE = new Set(['admin.html', 'admin.js', 'data.json.tmp']);
if (!fs.existsSync(path.join(SRC, 'data.json'))) { console.error('public/data.json belum ada. Jalankan node server.js dulu.'); process.exit(1); }
fs.rmSync(OUT, { recursive: true, force: true });
fs.cpSync(SRC, OUT, { recursive: true, filter: f => !EXCLUDE.has(path.basename(f)) });
fs.writeFileSync(path.join(OUT, '.nojekyll'), '');   // GitHub Pages: jangan proses lewat Jekyll
console.log('Siap deploy: dist/  (admin.html & admin.js tidak disertakan)');
