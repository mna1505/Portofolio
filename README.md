# Portfolio MNAZ — Hybrid Local-CMS + Static Site

Admin jalan **lokal** di komputermu. Website publik adalah **file statis** (`public/`) yang bisa
di-hosting gratis di GitHub Pages / Vercel / Netlify. Tidak ada server online.

    [Admin lokal] --simpan--> SQLite (data/portfolio.db) --auto-export--> public/data.json
                                                                              |
                         public/ (index.html, app.js, data.json, uploads/) --push--> hosting statis

## 1. Edit data (lokal)

Butuh Node.js 22.13+ (tanpa `npm install`).

    ADMIN_PASSWORD=passwordkamu node server.js            # macOS/Linux
    $env:ADMIN_PASSWORD="passwordkamu"; node server.js    # Windows PowerShell

- Website lokal : http://localhost:3000
- Admin : http://localhost:3000/admin (tanpa ADMIN_PASSWORD, password bawaan `admin123` — ganti!)

Setiap simpan profil, tambah/edit/hapus item, atau ubah urutan, `public/data.json` otomatis dibuat ulang.
Tombol **Export Static JSON** di header admin membuatnya ulang manual kapan saja (mis. setelah
menyalin `data/portfolio.db` dari komputer lain). File yang diupload tersimpan di `public/uploads/`
dan ditulis di data.json sebagai path relatif (`uploads/foto.png`), jadi aman di subfolder GitHub Pages.

## 2. Deploy (statis)

Yang dipublikasikan hanya isi folder `public/`, **tanpa** `admin.html` dan `admin.js`.
Cara paling aman — buat folder bersih `dist/`:

    node build-static.js        # hasil: dist/ (admin dikecualikan, + .nojekyll)

**GitHub Pages**

1. Buat repo (mis. `portfolio`). Isi repo = isi `dist/` (index.html di root repo).
2. `cd dist && git init && git add . && git commit -m "deploy" && git branch -M main`
   `git remote add origin https://github.com/USERNAME/portfolio.git && git push -u origin main`
3. Repo > Settings > Pages > Source: _Deploy from a branch_ > `main` / `(root)`.
4. Situs: https://USERNAME.github.io/portfolio/ . Update berikutnya: edit di admin, `node build-static.js`,
   lalu commit & push isi `dist/` lagi.

**Netlify / Vercel**: drag-and-drop folder `dist/`, atau hubungkan repo dengan _Publish/Output directory_ = `dist`
(build command kosong). Jika memakai repo proyek penuh, bisa juga memakai `public` sebagai output directory
dan menambahkan `admin.html` & `admin.js` ke ignore (lihat catatan).

## Catatan keamanan

- `admin.html`/`admin.js` di hosting statis tidak berfungsi (tidak ada API), tapi tetap sebaiknya tidak ikut
  dipublikasikan: gunakan `dist/` dari `build-static.js`.
- **Jangan** commit `data/` (berisi database) — sudah ada di `.gitignore`. Backup: salin `data/` dan `public/uploads/`.
- `data.json` hanya memuat data publik (sama dengan yang tampil di website); password admin tidak pernah masuk ke sana.
- Server admin hanya untuk localhost. Jangan diekspos ke internet tanpa HTTPS dan password kuat.

cd site
set ADMIN_PASSWORD=passwordkamu&& node server.js
