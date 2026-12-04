document.head.insertAdjacentHTML('beforeend', `<style>
  .row {
    display: grid !important;
    grid-template-columns: auto 56px 1fr auto !important;
    align-items: center !important;
    gap: 14px !important;
  }
  .row .acts {
    display: flex !important;
    gap: 8px !important;
    justify-self: end !important;
  }
  .drag-handle {
    cursor: grab;
    color: #8c8c88;
    font-weight: 800;
    font-size: 18px;
    padding: 4px 6px;
    user-select: none;
    letter-spacing: 2px;
  }
  .drag-handle:active { cursor: grabbing; }
  .row.dragging { opacity: 0.45; border-style: dashed !important; }
  .row.drop-top { border-top: 4px solid #fffa00 !important; box-shadow: 0 -3px 0 #151515; }
  .row.drop-bot { border-bottom: 4px solid #fffa00 !important; box-shadow: 0 3px 0 #151515; }
</style>`);

(() => {
const $ = id => document.getElementById(id);
const el = (tag, attrs = {}, kids = []) => {
  const n = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) { if (v == null || v === false) continue; if (k === 'text') n.textContent = v; else if (k.startsWith('on')) n[k] = v; else n.setAttribute(k, v); }
  [].concat(kids).forEach(c => c && n.append(c)); return n;
};
let SCHEMA, DATA, TAB = 'settings';

async function api(path, method = 'GET', body, headers = {}) {
  const r = await fetch(path, { method, headers: body && !(body instanceof File) ? { 'Content-Type': 'application/json', ...headers } : headers, body: body instanceof File ? body : body && JSON.stringify(body) });
  const j = await r.json().catch(() => ({}));
  if (r.status === 401 && path !== '/api/login') { showLogin(); throw new Error('Sesi berakhir, silakan login lagi'); }
  if (!r.ok) throw new Error(j.error || 'Terjadi kesalahan');
  return j;
}
let tt; const toast = (m, bad) => { const t = $('toast'); t.textContent = m; t.className = bad ? 'bad' : ''; t.hidden = false; clearTimeout(tt); tt = setTimeout(() => t.hidden = true, 3200); };
const showLogin = () => { $('app').hidden = true; $('login').hidden = false; $('pw').focus(); };

async function boot() {
  try { SCHEMA = await api('/api/schema'); DATA = await api('/api/admin/all'); } catch { return showLogin(); }
  $('login').hidden = true; $('app').hidden = false; drawNav(); draw();
}
$('loginForm').onsubmit = async e => {
  e.preventDefault(); $('loginErr').textContent = '';
  try { await api('/api/login', 'POST', { password: $('pw').value }); $('pw').value = ''; boot(); } catch (x) { $('loginErr').textContent = x.message; }
};
$('exportBtn').onclick = async () => {
  const b = $('exportBtn'); b.disabled = true;
  try { const r = await api('/api/export', 'POST'); const c = r.counts; $('exportInfo').textContent = `Diekspor ${new Date(r.generatedAt).toLocaleTimeString('id-ID')} — ${c.project} proyek, ${c.experience} pengalaman, ${c.skill} skill, ${c.song} lagu`; toast('public/data.json berhasil dibuat ulang'); }
  catch (x) { toast(x.message, 1); } finally { b.disabled = false; }
};
$('logout').onclick = async () => { await api('/api/logout', 'POST'); showLogin(); };

function drawNav() {
  $('nav').replaceChildren(...Object.keys(SCHEMA).map(t => el('button', { 'aria-current': t === TAB, onclick: () => { TAB = t; drawNav(); draw(); } },
    [el('span', { text: SCHEMA[t].label }), t === 'settings' ? null : el('small', { text: DATA.items[t].length })])));
}
const reload = async () => { DATA = await api('/api/admin/all'); drawNav(); draw(); };

let dragIdx = null; // Tambahkan variabel global ini di bagian atas bersama let SCHEMA, DATA...

function draw() {
  const s = SCHEMA[TAB], m = $('main'); m.replaceChildren();
  if (TAB === 'settings') {
    m.append(el('div', { class: 'head' }, el('h2', { text: s.label })));
    const f = el('form'); const get = fieldsInto(f, s.fields, DATA.settings);
    f.append(el('div', { class: 'form-actions' }, el('button', { class: 'btn', type: 'submit', text: 'Simpan perubahan' })));
    f.onsubmit = async e => { e.preventDefault(); try { DATA.settings = await api('/api/settings', 'PUT', get()); toast('Tersimpan'); } catch (x) { toast(x.message, 1); } };
    return m.append(f);
  }
  m.append(el('div', { class: 'head' }, [el('h2', { text: s.label }), el('button', { class: 'btn', text: '+ Tambah ' + s.label.toLowerCase(), onclick: () => edit() })]));
  const items = DATA.items[TAB];
  if (!items.length) m.append(el('p', { class: 'empty', text: `Belum ada data. Klik "Tambah ${s.label.toLowerCase()}" untuk mulai.` }));

  items.forEach((it, i) => {
    const row = el('div', {
      class: 'row',
      draggable: 'true',
      ondragstart: e => {
        dragIdx = i;
        row.classList.add('dragging');
        e.dataTransfer.effectAllowed = 'move';
      },
      ondragover: e => {
        e.preventDefault(); // Wajib agar event ondrop bisa berjalan
        if (dragIdx === null || dragIdx === i) return;
        const rect = row.getBoundingClientRect();
        const isAfter = (e.clientY - rect.top) > (rect.height / 2);
        row.classList.toggle('drop-top', !isAfter);
        row.classList.toggle('drop-bot', isAfter);
      },
      ondragleave: () => {
        row.classList.remove('drop-top', 'drop-bot');
      },
      ondrop: async e => {
        e.preventDefault();
        const isAfter = row.classList.contains('drop-bot');
        row.classList.remove('drop-top', 'drop-bot');
        if (dragIdx === null || dragIdx === i) return;

        // Hitung posisi baru dan urutkan ulang array
        const list = [...DATA.items[TAB]];
        const [moved] = list.splice(dragIdx, 1);
        let targetIdx = i + (isAfter ? 1 : 0);
        if (dragIdx < targetIdx) targetIdx--;
        list.splice(targetIdx, 0, moved);

        dragIdx = null;
        await reorderList(list.map(x => x.id));
      },
      ondragend: () => {
        dragIdx = null;
        document.querySelectorAll('.row').forEach(r => r.classList.remove('dragging', 'drop-top', 'drop-bot'));
      }
    }, [
      el('span', { class: 'drag-handle', text: '⋮⋮', title: 'Seret untuk mengurutkan' }),
      it[s.thumb] ? el('img', { src: it[s.thumb], alt: '', loading: 'lazy' }) : el('div', { class: 'ph', text: (it[s.title] || '?')[0] }),
      el('div', {}, [el('b', { text: it[s.title] }), el('small', { text: it[s.sub] || '' })]),
      el('div', { class: 'acts' }, [
        el('button', { class: 'btn sm', text: 'Edit', onclick: () => edit(it) }),
        el('button', { class: 'btn danger sm', text: 'Hapus', onclick: () => del(it) })
      ])
    ]);
    m.append(row);
  });
}

// Ganti fungsi move(i, d) lama dengan fungsi reorderList ini
async function reorderList(ids) {
  try {
    await api(`/api/items/${TAB}/reorder`, 'POST', { ids });
    toast('Urutan diperbarui');
    reload();
  } catch (x) {
    toast(x.message, 1);
  }
}

function edit(it) {
  const s = SCHEMA[TAB], f = $('dlgForm'); f.replaceChildren(el('h3', { text: (it ? 'Edit ' : 'Tambah ') + s.label.toLowerCase() }));
  const get = fieldsInto(f, s.fields, it || {});
  const save = el('button', { class: 'btn', type: 'submit', text: it ? 'Simpan perubahan' : 'Tambah' });
  f.append(el('div', { class: 'form-actions' }, [save, el('button', { class: 'btn ghost', type: 'button', text: 'Batal', onclick: () => $('dlg').close() })]));
  f.onsubmit = async e => {
    e.preventDefault(); save.disabled = true;
    try { await api(it ? `/api/items/${TAB}/${it.id}` : `/api/items/${TAB}`, it ? 'PUT' : 'POST', get()); $('dlg').close(); toast(it ? 'Tersimpan' : 'Ditambahkan'); reload(); }
    catch (x) { toast(x.message, 1); } finally { save.disabled = false; }
  };
  $('dlg').showModal();
}

// Membuat input untuk tiap field di schema; mengembalikan fungsi pembaca nilai.
function fieldsInto(form, fields, vals) {
  const readers = {}; let n = 0;
  fields.forEach(fd => {
    const id = `f${++n}_${fd.k}`, v = vals[fd.k] || '', wrap = el('div', { class: 'field' }); wrap.append(el('label', { for: id, text: fd.label + (fd.req ? ' *' : '') }));
    if (fd.t === 'textarea') { const i = el('textarea', { id }); i.value = v; wrap.append(i); readers[fd.k] = () => i.value; }
    else if (['image', 'audio', 'file'].includes(fd.t)) {
      const i = el('input', { id, type: 'text', placeholder: 'Upload file atau tempel link', autocomplete: 'off' }); i.value = v;
      const pick = el('input', { type: 'file', hidden: '', accept: fd.t === 'image' ? 'image/*' : fd.t === 'audio' ? 'audio/*' : 'image/*,.pdf' });
      const btn = el('button', { class: 'btn ghost', type: 'button', text: 'Pilih file…', onclick: () => pick.click() });
      const prev = el('div', { class: 'prev' }); const show = () => {
        prev.replaceChildren(); const u = i.value.trim(); if (!/^(https?:\/\/|\/uploads\/)/.test(u)) return;
        if (fd.t === 'audio' || /\.(mp3|ogg|wav|m4a)$/i.test(u)) prev.append(el('audio', { src: u, controls: '' }));
        else if (!/\.pdf$/i.test(u)) prev.append(el('img', { src: u, alt: 'Pratinjau' }));
      };
      pick.onchange = async () => {
        const file = pick.files[0]; if (!file) return; btn.disabled = true; btn.textContent = 'Mengunggah…';
        try { const r = await api('/api/upload', 'POST', file, { 'X-Filename': encodeURIComponent(file.name) }); i.value = r.url; show(); toast('File terunggah'); }
        catch (x) { toast(x.message, 1); } finally { btn.disabled = false; btn.textContent = 'Pilih file…'; pick.value = ''; }
      };
      i.oninput = show; show(); wrap.append(el('div', { class: 'up' }, [i, btn]), pick, prev); readers[fd.k] = () => i.value;
    } else {
      const i = el('input', { id, type: fd.t === 'url' ? 'url' : 'text', list: fd.list ? 'dl_' + fd.list : null, autocomplete: 'off' }); i.value = v; wrap.append(i);
      if (fd.list === 'category') { const dl = el('datalist', { id: 'dl_category' }); [...new Set(DATA.items.project.map(p => p.category))].forEach(c => dl.append(el('option', { value: c }))); wrap.append(dl); }
      readers[fd.k] = () => i.value;
    }
    form.append(wrap);
  });
  return () => Object.fromEntries(Object.entries(readers).map(([k, r]) => [k, r()]));
}
boot();
})();
