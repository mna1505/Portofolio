(() => {
const $ = id => document.getElementById(id);
const el = (tag, attrs = {}, kids = []) => {                    // semua teks lewat textContent -> aman dari XSS
  const n = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) { if (v === '' || v == null || v === false) continue; if (k === 'text') n.textContent = v; else n.setAttribute(k, v); }
  [].concat(kids).forEach(c => c && n.append(c)); return n;
};
const safeUrl = u => /^(https?:\/\/|\/?uploads\/|mailto:)/i.test(u || '') ? u : '';   // uploads/x.png (relatif) atau /uploads/x.png (mode lama)
const fmt = s => { s = Math.floor(s || 0); return Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0'); };

fetch('./data.json', { cache: 'no-cache' }).then(r => { if (!r.ok) throw new Error(r.status); return r.json(); }).then(render).catch(() => {
  document.querySelector('main').prepend(el('p', { class: 'wrap', style: 'padding:120px 0', text: 'Data portofolio belum bisa dimuat. File data.json tidak ditemukan. Jalankan admin lokal lalu klik Export Static JSON.' }));
});

function render({ settings: S, items: I }) {
  document.title = `Portfolio — ${S.footerName || 'Portfolio'}`;
  $('brand').textContent = S.brand || 'PORTFOLIO';
  $('heroTitle').firstChild.textContent = S.heroTitle || '';
  $('heroTagline').textContent = S.heroTagline || '';
  [['heroL', S.heroImageLeft], ['heroR', S.heroImageRight]].forEach(([id, u]) => { if (safeUrl(u)) { $(id).src = u; $(id).hidden = false; } });

  // about
  $('opName').textContent = S.footerName || ''; $('opRole').textContent = S.footerRole || '';
  S.about?.split(/\n\s*\n/).forEach(p => $('aboutText').append(el('p', { text: p.trim() })));
  const pics = [S.profileImage1, S.profileImage2].filter(safeUrl); const pf = $('profile');
  if (pics.length) { pf.src = pics[0]; if (pics.length > 1) { let i = 0; setInterval(() => { pf.style.opacity = 0; setTimeout(() => { i = (i + 1) % pics.length; pf.src = pics[i]; pf.style.opacity = 1; }, 350); }, 5000); } }
  [['Project', I.project.length], ['Experience', I.experience.length], ['Skills', I.skill.length]].forEach(([k, v]) => $('stats').append(el('div', {}, [el('dt', { text: k }), el('dd', { text: v })])));
  const soc = (box) => I.social.forEach(s => box.append(el('a', { href: safeUrl(s.url), target: '_blank', rel: 'noopener', 'aria-label': s.label, title: s.label },
  safeUrl(s.icon) 
    ? el('span', { class: 'soc-ico', style: `--ico: url("${s.icon}")` }) 
    : el('span', { text: (s.label || '?')[0].toUpperCase() }))));
  soc($('socials')); soc($('fSocials'));
  if (safeUrl(S.cvAts)) $('cvs').append(el('a', { class: 'btn', href: S.cvAts, target: '_blank', rel: 'noopener', text: 'CV ATS' }));
  if (safeUrl(S.cvKreatif)) $('cvs').append(el('a', { class: 'btn', href: S.cvKreatif, target: '_blank', rel: 'noopener', text: 'CV Kreatif' }));
  typing([S.aboutTitle || 'About Me', 'About Me', 'Know Me More']);

    // experience
  I.experience.forEach((x, idx) => $('expList').append(el('article', { class: 'exp', style: `--d: ${idx * 0.16}s` }, [
    el('span', { class: 'period', text: x.period || '—' }),
    el('div', {}, [el('h3', { text: x.title }), el('p', { class: 'org', text: x.org }), el('p', { class: 'd', text: x.description })]),
    safeUrl(x.image) ? el('button', { class: 'thumb', 'aria-label': 'Perbesar gambar ' + x.title }, el('img', { src: x.image, alt: x.title, loading: 'lazy' })) : null])));
  document.querySelectorAll('.exp .thumb').forEach((b, i) => b.onclick = () => lightbox(I.experience.filter(x => safeUrl(x.image))[i]));

  // Animasi berderet saat section Experience masuk layar
  const expObs = new IntersectionObserver(entries => {
    entries.forEach(entry => {
      if (entry.isIntersecting) {
        $('expList').classList.add('in-view');
        document.querySelectorAll('.exp').forEach(item => item.classList.add('show'));
        expObs.disconnect();
      }
    });
  }, { threshold: 0.15 });
  expObs.observe($('expList'));

    // projects (tab per kategori, urutan sesuai kemunculan)
  const cats = ['Semua', ...new Set(I.project.map(p => p.category))];
  let projVisible = false;

  const revealProjects = () => {
    document.querySelectorAll('#projList .card').forEach((card, i) => {
      // Jeda 90ms per card agar ritmenya pas (tidak terlalu cepat/lama)
      card.style.setProperty('--d', `${i * 0.09}s`);
      requestAnimationFrame(() => requestAnimationFrame(() => card.classList.add('show')));
    });
  };

  const draw = c => {
    $('projList').replaceChildren();
    [...$('tabs').children].forEach(b => b.setAttribute('aria-selected', b.dataset.c === c));
    const list = I.project.filter(p => c === 'Semua' || p.category === c);
    if (!list.length) $('projList').append(el('p', { class: 'empty', text: 'Belum ada proyek di kategori ini.' }));
    list.forEach(p => {
      const body = [
        el('div', { class: 'im' }, el('img', { src: safeUrl(p.image), alt: p.title, loading: 'lazy' })),
        el('div', { class: 'tx' }, [el('h3', { text: p.title }), el('p', { text: p.subtitle })])
      ];
      const card = safeUrl(p.link)
        ? el('a', { class: 'card', href: p.link, target: '_blank', rel: 'noopener' }, body)
        : el('button', { class: 'card' }, body);
      if (!safeUrl(p.link)) card.onclick = () => lightbox(p);
      $('projList').append(card);
    });
    if (projVisible) revealProjects();
  };

  cats.forEach(c => {
    const b = el('button', { role: 'tab', 'data-c': c, text: c });
    b.onclick = () => draw(c);
    $('tabs').append(b);
  });
  draw('Semua');

  // Memicu animasi saat section Projects masuk layar
  const projObs = new IntersectionObserver(entries => {
    entries.forEach(entry => {
      if (entry.isIntersecting) {
        projVisible = true;
        revealProjects();
        projObs.disconnect();
      }
    });
  }, { threshold: 0.1 });
  projObs.observe($('projects'));


  // skills
  I.skill.forEach(s => $('skillList').append(el('article', { class: 'skill' }, [
    safeUrl(s.icon) ? el('img', { src: s.icon, alt: '' }) : el('span'), el('div', {}, [el('h3', { text: s.name }), el('p', { text: s.description })])])));

  $('fName').textContent = S.footerName || ''; $('fRole').textContent = S.footerRole || ''; $('fCopy').textContent = S.footerCopy || '';
  music(I.song);
  spy();
}

function typing(words) {
  const t = $('typing'); let w = 0, c = 0, del = false;
  if (matchMedia('(prefers-reduced-motion:reduce)').matches) { t.textContent = words[0]; return; }
  (function tick() {
    const word = words[w]; t.textContent = word.slice(0, c);
    if (!del && c === word.length) { del = true; return setTimeout(tick, 1800); }
    if (del && c === 0) { del = false; w = (w + 1) % words.length; }
    c += del ? -1 : 1; setTimeout(tick, del ? 45 : 90);
  })();
}

function music(songs) {
  const a = $('audio'), sec = $('music'); songs = songs.filter(s => safeUrl(s.file));
  if (!songs.length) { sec.hidden = true; return; }
  let i = 0;
  songs.forEach((s, k) => { const b = el('button', { type: 'button' }, [el('span', { text: s.title }), el('small', { text: s.artist })]); b.onclick = () => { load(k); a.play(); }; $('tracks').append(el('li', {}, b)); });
  function load(k) {
    i = (k + songs.length) % songs.length; const s = songs[i];
    a.src = s.file; $('songTitle').textContent = s.title; $('songArtist').textContent = s.artist;
    const cv = $('cover'); cv.src = safeUrl(s.cover) || ''; cv.style.visibility = s.cover ? 'visible' : 'hidden'; cv.onerror = () => { cv.style.visibility = 'hidden'; };
    [...$('tracks').children].forEach((li, n) => li.classList.toggle('cur', n === i));
  }
  const setPlay = on => { sec.classList.toggle('playing', on); $('play').innerHTML = on ? '&#10074;&#10074;' : '&#9654;'; $('play').setAttribute('aria-label', on ? 'Jeda' : 'Putar'); };
  $('play').onclick = () => a.paused ? a.play() : a.pause();
  $('prev').onclick = () => { load(i - 1); a.play(); }; $('next').onclick = () => { load(i + 1); a.play(); };
  a.onplay = () => setPlay(true); a.onpause = () => setPlay(false); a.onended = () => { load(i + 1); a.play(); };
  a.ontimeupdate = () => { $('seek').value = a.duration ? a.currentTime / a.duration * 100 : 0; $('time').textContent = `${fmt(a.currentTime)} / ${fmt(a.duration)}`; };
  $('seek').oninput = e => { if (a.duration) a.currentTime = e.target.value / 100 * a.duration; };
  load(0);

  // Mencoba autoplay langsung, jika diblokir browser akan otomatis jalan saat klik/interaksi pertama
  const tryAutoplay = () => {
    a.play().then(() => {
      // Hapus pendeteksi interaksi setelah musik berhasil berputar
      ['click', 'touchstart', 'keydown'].forEach(ev => removeEventListener(ev, tryAutoplay));
    }).catch(() => {
      // Diblokir oleh kebijakan autoplay browser, menunggu interaksi pertama user
    });
  };

  tryAutoplay();
  ['click', 'touchstart', 'keydown'].forEach(ev => addEventListener(ev, tryAutoplay, { passive: true }));
}


function lightbox(x) {
  $('lbImg').src = x.image; $('lbImg').alt = x.title; $('lbT').textContent = x.title; $('lbS').textContent = x.subtitle || x.org || '';
  const l = $('lbA'); l.hidden = !safeUrl(x.link); if (!l.hidden) l.href = x.link;
  $('lb').hidden = false; $('lbClose').focus();
}
$('lbClose').onclick = () => $('lb').hidden = true;
$('lb').onclick = e => { if (e.target === $('lb')) $('lb').hidden = true; };
addEventListener('keydown', e => { if (e.key === 'Escape') $('lb').hidden = true; });

$('theme').onclick = () => {
  const d = document.documentElement, n = d.dataset.theme === 'dark' ? 'light' : 'dark'; d.dataset.theme = n;
  try { localStorage.setItem('theme', n); } catch (e) {}
};

function spy() {                                              // tandai menu aktif
  const links = [...document.querySelectorAll('.top nav a')];
  const io = new IntersectionObserver(es => es.forEach(e => { if (e.isIntersecting) links.forEach(l => l.classList.toggle('on', l.hash === '#' + e.target.id)); }), { rootMargin: '-45% 0px -50% 0px' });
  ['home', 'about', 'experience', 'projects', 'skills'].forEach(id => io.observe($(id)));
}

// Mobile Hamburger Menu
(() => {
  const top = document.querySelector('.top'), nav = top?.querySelector('nav');
  if (!top || !nav) return;

  const icoMenu = '<svg viewBox="0 0 24 24"><path d="M4 7h16M4 12h16M4 17h16"/></svg>';
  const icoClose = '<svg viewBox="0 0 24 24"><path d="M6 6l12 12M18 6L6 18"/></svg>';

  const btn = el('button', { class: 'burger', type: 'button', 'aria-label': 'Buka menu', 'aria-expanded': 'false' });
  btn.innerHTML = icoMenu;
  top.append(btn);

  const toggle = (force) => {
    const open = typeof force === 'boolean' ? force : !top.classList.contains('open');
    top.classList.toggle('open', open);
    btn.setAttribute('aria-expanded', open);
    btn.setAttribute('aria-label', open ? 'Tutup menu' : 'Buka menu');
    btn.innerHTML = open ? icoClose : icoMenu;
  };

  btn.onclick = (e) => { e.stopPropagation(); toggle(); };
  nav.querySelectorAll('a').forEach(a => a.onclick = () => toggle(false));
  document.addEventListener('click', (e) => { if (!top.contains(e.target)) toggle(false); });
  addEventListener('keydown', (e) => { if (e.key === 'Escape') toggle(false); });
})();

})();
