// Builds the cards from story.js and draws the 3D road behind them.
const $ = id => document.getElementById(id);
const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;

// ---------- Cards ----------
$('title').textContent = STORY.title;
$('intro').textContent = STORY.intro;
STORY.chapters.forEach((c, i) => {
  const s = document.createElement('section'), a = document.createElement('article');
  s.id = 'chapter-' + (i + 1);
  if (c.photo) {
    const im = document.createElement('img');
    im.src = c.photo; im.alt = c.title; a.append(im);
  }
  for (const [tag, cls, txt] of [['p', 'when', c.when], ['h2', '', c.title], ['p', '', c.text]]) {
    const e = document.createElement(tag); e.className = cls; e.textContent = txt; a.append(e);
  }
  if (c.countdown) { const p = document.createElement('p'); p.id = 'count'; a.append(p); }
  if (c.button) {
    const b = document.createElement('button');
    b.id = 'do-' + c.action; b.type = 'button'; b.textContent = c.button; a.append(b);
    b.onclick = () => world && world[c.action]();
  }
  s.append(a); $('chapters').append(s);
});
$('album-title').textContent = STORY.album.title;
$('closing').textContent = STORY.album.closing;
STORY.album.photos.forEach(p => {
  const f = document.createElement('figure'), im = document.createElement('img'), c = document.createElement('figcaption');
  f.className = p.half ? 'half' : ''; im.src = p.src; im.alt = p.caption; im.style.objectPosition = (p.focus || '50%') + ' 50%';
  c.textContent = p.caption; f.append(im, c); $('wall').append(f);
});
const frames = [...document.querySelectorAll('figure')];
const sections = [...document.querySelectorAll('section')], cards = [...document.querySelectorAll('article')];

$('go').onclick = e => {
  e.preventDefault();
  scrollTo({ top: stops[1], behavior: calm ? 'auto' : 'smooth' });
};

// ---------- Countdown to midnight on her phone ----------
function tick() {
  const left = new Date(2027, 0, 1) - Date.now();
  if (left <= 0) { $('count').textContent = '2027 is here, Gugu'; return; }
  const s = Math.floor(left / 1000), p = n => String(n).padStart(2, '0');
  $('count').textContent = `${Math.floor(s / 3600)}h ${p(Math.floor(s / 60) % 60)}m ${p(s % 60)}s until 2027`;
  setTimeout(tick, 1000);
}
tick();

// ---------- Scroll position as a chapter number: 0 is the greeting, 1 is chapter one ----------
let stops = [0];
function measure() {
  stops = [0, ...sections.map(s => s.offsetTop + s.offsetHeight - innerHeight)];
}
function chapterAt(y) {
  let i = 0;
  while (i < stops.length - 2 && y > stops[i + 1]) i++;
  const f = Math.min(1, Math.max(0, (y - stops[i]) / (stops[i + 1] - stops[i] || 1)));
  return i + f * f * (3 - 2 * f) * .6 + f * .4;
}
function tiltCards() {
  if (calm) return;
  sections.forEach((s, i) => {
    const k = Math.min(1, Math.max(0, (innerHeight - s.getBoundingClientRect().top) / (innerHeight * .6)));
    cards[i].style.transform = k < 1 ? `rotateX(${(1 - k) * -38}deg) scale(${.88 + .12 * k})` : 'none';
    cards[i].style.opacity = Math.min(1, k * 5);
  });
  // Frames swing into place as they come up
  const top = $('wall').getBoundingClientRect().top;
  frames.forEach((f, i) => {
    const k = Math.min(1, Math.max(0, (innerHeight - top - f.offsetTop) / (innerHeight * .45)));
    f.style.transform = k < 1 ? `rotateX(${(1 - k) * 32}deg) rotateY(${(1 - k) * (i % 2 ? -28 : 28)}deg)` : 'none';
  });
}
addEventListener('scroll', tiltCards, { passive: true });
addEventListener('load', () => { measure(); tiltCards(); });
measure();
tiltCards();

// ---------- 3D ----------
// Wait briefly for the fonts, because signs in the 3D world are painted with them.
// If the phone cannot do 3D, the sky colour and the story still show.
let world = null;
const fonts = document.fonts ? Promise.all([document.fonts.load('400 40px "Rozha One"'), document.fonts.load('600 40px Mukta')]) : Promise.resolve();
Promise.race([fonts, new Promise(r => setTimeout(r, 2500))]).catch(() => {}).then(() => {
  try { world = startWorld($('scene'), () => chapterAt(scrollY), measure); }
  catch (e) { console.error(e); $('scene').remove(); }
});
