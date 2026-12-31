// Builds the cards from story.js and draws the 3D road behind them.
const $ = id => document.getElementById(id);
const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;

// ---------- Cards ----------
$('title').textContent = STORY.title;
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
  if (i === STORY.chapters.length - 1) {
    const b = document.createElement('button');
    b.id = 'fire'; b.type = 'button'; b.textContent = 'Light the fireworks'; a.append(b);
  }
  s.append(a); $('chapters').append(s);
});
const sections = [...document.querySelectorAll('section')], cards = [...document.querySelectorAll('article')];

$('go').onclick = e => {
  e.preventDefault();
  scrollTo({ top: stops[1], behavior: calm ? 'auto' : 'smooth' });
};

// ---------- Countdown to midnight on her phone ----------
function tick() {
  const left = new Date(2027, 0, 1) - Date.now();
  if (left <= 0) { $('count').textContent = '2027 is here, and it is ours'; return; }
  const s = Math.floor(left / 1000), p = n => String(n).padStart(2, '0');
  $('count').textContent = `${Math.floor(s / 3600)}h ${p(Math.floor(s / 60) % 60)}m ${p(s % 60)}s until our year begins`;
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
}
addEventListener('scroll', tiltCards, { passive: true });
addEventListener('load', () => { measure(); tiltCards(); });
measure();
tiltCards();

// ---------- 3D ----------
function start3D() {
  const T = THREE, STEP = 26, LAST = STORY.chapters.length;
  const canvas = $('scene');
  const gl = new T.WebGLRenderer({ canvas, antialias: true, alpha: true });
  gl.setPixelRatio(Math.min(devicePixelRatio, 2));
  gl.outputEncoding = T.sRGBEncoding;
  const scene = new T.Scene(), cam = new T.PerspectiveCamera(55, 1, .1, 130);
  scene.fog = new T.Fog('#c8506b', 26, 88);
  scene.add(new T.HemisphereLight('#ffe9e0', '#7a4a78', .85));
  const sun = new T.DirectionalLight('#fff0d8', .75);
  sun.position.set(-6, 12, 8); scene.add(sun);

  const mat = (color, o = {}) => new T.MeshStandardMaterial({ color, roughness: .75, ...o });
  const mesh = (geo, m, parent, x = 0, y = 0, z = 0) => {
    const e = new T.Mesh(geo, m); e.position.set(x, y, z); parent.add(e); return e;
  };
  const ball = (r, d = 20) => new T.SphereGeometry(r, d, d * .7 | 0);
  const cyl = (a, b, h, n = 14) => new T.CylinderGeometry(a, b, h, n);
  const roadX = z => Math.sin(z * .045) * 3;
  const lerp = (a, b, k) => a + (b - a) * k;
  const clamp = v => Math.min(1, Math.max(0, v));
  const ease = (v, a, b) => { const k = clamp((v - a) / (b - a)); return k * k * (3 - 2 * k); };
  let seed = 7; const rnd = () => (seed = seed * 16807 % 2147483647) / 2147483647;
  const station = (i, x = 0, dz = -6) => {
    const g = new T.Group(), z = -i * STEP + dz;
    g.position.set(roadX(z) + x, 0, z); scene.add(g); return g;
  };

  const red = mat('#c8143f'), gold = mat('#ffb52e', { metalness: .35, roughness: .3 }),
    cream = mat('#fff0e2'), wood = mat('#7b3f35'), blush = mat('#ff8fa3', { flatShading: true }),
    dark = mat('#2a1420'), glow = new T.MeshBasicMaterial({ color: '#ffdf8a' });

  // Sky, horizon and ground for each chapter: dusk, dawn, day, then the night of the party
  const skies = [['#0d2b45', '#c8506b', '#4d2b55'], ['#17466b', '#d9667a', '#5f4668'], ['#2a6f97', '#f0828a', '#8a6a72'],
    ['#3a8fb7', '#ffa79a', '#a98a72'], ['#49a5cb', '#ffc2a6', '#a3a071'], ['#59b4dc', '#ffd9c2', '#93ad74'],
    ['#0d2b45', '#c8506b', '#4d3f5c']].map(r => r.map(c => new T.Color(c)));
  const ctop = new T.Color(), chor = new T.Color(), cgr = new T.Color();

  // Ground, flat near the road and rolling further out
  const len = (LAST + 5) * STEP, groundM = mat('#4d2b55', { flatShading: true, roughness: 1 });
  {
    const g = new T.PlaneGeometry(130, len, 44, 90), p = g.attributes.position;
    g.rotateX(-Math.PI / 2); g.translate(0, 0, 30 - len / 2);
    for (let i = 0; i < p.count; i++) {
      const x = p.getX(i), z = p.getZ(i), d = Math.max(0, Math.abs(x - roadX(z)) - 9);
      p.setY(i, Math.min(9, d * .22) * (.6 + .4 * Math.sin(x * .3 + z * .17)) + (d ? rnd() * .5 : 0) - .03);
    }
    g.computeVertexNormals(); scene.add(new T.Mesh(g, groundM));
  }
  // A flat ribbon following any path
  function ribbon(fx, z0, z1, w, m, y) {
    const pos = [], idx = [], n = Math.ceil(Math.abs(z1 - z0) / 1.2);
    for (let i = 0; i <= n; i++) {
      const z = lerp(z0, z1, i / n), x = fx(z);
      pos.push(x - w / 2, y, z, x + w / 2, y, z);
      if (i < n) { const a = i * 2; idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); }
    }
    const g = new T.BufferGeometry();
    g.setAttribute('position', new T.Float32BufferAttribute(pos, 3));
    g.setIndex(idx); g.computeVertexNormals(); scene.add(new T.Mesh(g, m));
  }
  // How far each of them is from the middle of the road, by chapter
  const gapAt = t => t < 1 ? lerp(.5, 2.1, ease(t, .1, .9)) : lerp(2.1, .5, ease(t, 1.1, 1.95));
  const roadM = mat('#d9a58f', { roughness: 1, side: T.DoubleSide });
  for (const s of [-1, 1]) ribbon(z => roadX(z) + s * gapAt(-z / STEP), 0, -2 * STEP, 1.3, roadM, .02);
  ribbon(roadX, 30, 0, 2.5, roadM, .03);
  ribbon(roadX, -1.96 * STEP, -(LAST + 3) * STEP, 2.5, roadM, .03);

  // Trees and lamps along the way
  {
    const N = 150, trunk = new T.InstancedMesh(cyl(.12, .2, 1.6, 6), wood, N),
      crown = new T.InstancedMesh(new T.IcosahedronGeometry(1.1, 1), mat('#ffffff', { flatShading: true }), N),
      o = new T.Object3D(), tones = ['#e8596f', '#ff8fa3', '#ffb7a8', '#2f8f8b', '#4fae93'].map(c => new T.Color(c));
    for (let i = 0; i < N; i++) {
      const z = 14 - rnd() * (LAST + 3) * STEP, side = rnd() < .5 ? -1 : 1, s = .8 + rnd() * 1.1;
      const x = roadX(z) + side * (6.2 + rnd() * rnd() * 20);
      o.position.set(x, .8 * s, z); o.scale.setScalar(s); o.rotation.y = rnd() * 6; o.updateMatrix(); trunk.setMatrixAt(i, o.matrix);
      o.position.y = 2.3 * s; o.scale.set(s, s * (1 + rnd() * .5), s); o.updateMatrix(); crown.setMatrixAt(i, o.matrix);
      crown.setColorAt(i, tones[rnd() * 5 | 0]);
    }
    trunk.frustumCulled = crown.frustumCulled = false; scene.add(trunk, crown);
    for (let z = -2.4 * STEP; z > -(LAST + 1) * STEP; z -= 9) for (const s of [-1, 1]) {
      const x = roadX(z) + s * 2;
      mesh(cyl(.04, .06, 1.5, 6), dark, scene, x, .75, z); mesh(ball(.17, 10), glow, scene, x, 1.6, z);
    }
  }

  // A soft round dot for stars and sparks
  const dc = document.createElement('canvas'); dc.width = dc.height = 32;
  { const x = dc.getContext('2d'), r = x.createRadialGradient(16, 16, 2, 16, 16, 16); r.addColorStop(0, '#fff'); r.addColorStop(.35, '#ffffffcc'); r.addColorStop(1, '#ffffff00'); x.fillStyle = r; x.fillRect(0, 0, 32, 32); }
  const dot = new T.CanvasTexture(dc), dpr = gl.getPixelRatio();

  // Stars
  const starM = new T.PointsMaterial({ color: '#fff', map: dot, size: 3 * dpr, sizeAttenuation: false, transparent: true, fog: false, depthWrite: false });
  const stars = (() => {
    const p = [];
    for (let i = 0; i < 380; i++) p.push((rnd() - .5) * 150, 8 + rnd() * 70, -70 - rnd() * 35);
    const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(p, 3));
    const s = new T.Points(g, starM); s.frustumCulled = false; scene.add(s); return s;
  })();

  // 2027 as foil balloons
  const digits = new T.Group(); scene.add(digits);
  {
    const strokes = {
      2: [[[-.6, .65], [-.35, 1.1], [.3, 1.12], [.6, .65], [.35, .1], [-.6, -1.1]], [[-.6, -1.1], [.65, -1.1]]],
      0: [[[0, 1.12], [.6, .6], [.6, -.6], [0, -1.12], [-.6, -.6], [-.6, .6], [0, 1.12]]],
      7: [[[-.6, 1.1], [.65, 1.1]], [[.65, 1.1], [.15, .1], [-.15, -1.1]]]
    };
    const foil = [mat('#ff5f7e', { metalness: .3, roughness: .22 }), gold];
    [2, 0, 2, 7].forEach((d, i) => {
      const g = new T.Group(); g.position.x = (i - 1.5) * 2.05; digits.add(g);
      for (const st of strokes[d]) {
        const v = st.map(p => new T.Vector3(p[0], p[1], 0));
        mesh(new T.TubeGeometry(new T.CatmullRomCurve3(v), 40, .3, 14), foil[i % 2], g);
        for (const p of [v[0], v[v.length - 1]]) mesh(ball(.3), foil[i % 2], g, p.x, p.y);
      }
      mesh(cyl(.012, .012, 5, 4), cream, g, 0, -3.8);
    });
  }

  // Chapter 1: two little homes
  for (const s of [-1, 1]) {
    const g = station(1, s * 3.1, -6); g.rotation.y = -s * .35; g.scale.setScalar(.85);
    mesh(new T.BoxGeometry(2.1, 1.7, 2), s < 0 ? cream : mat('#7fc4c4'), g, 0, .85);
    const r = mesh(new T.ConeGeometry(1.9, 1.2, 4), s < 0 ? red : mat('#e07a3f'), g, 0, 2.3); r.rotation.y = Math.PI / 4;
    mesh(new T.BoxGeometry(.5, .95, .06), wood, g, 0, .48, 1.01);
    for (const x of [-.65, .65]) mesh(new T.BoxGeometry(.42, .42, .06), glow, g, x, 1.05, 1.01);
  }
  // Chapter 2: a tree in bloom and a bench
  {
    const g = station(2, 2.7, -6);
    mesh(cyl(.2, .36, 3, 8), wood, g, 0, 1.5);
    for (const [x, y, z, r] of [[0, 3.9, 0, 1.4], [-1.1, 3.3, .3, 1], [1.1, 3.4, 0, 1.1], [.2, 3.2, .9, .95]]) mesh(new T.IcosahedronGeometry(r, 1), blush, g, x, y, z);
    const b = station(2, -2.6, -6); b.rotation.y = .5;
    mesh(new T.BoxGeometry(1.8, .12, .6), wood, b, 0, .55); mesh(new T.BoxGeometry(1.8, .55, .1), wood, b, 0, 1, -.28);
    for (const x of [-.7, .7]) mesh(new T.BoxGeometry(.1, .55, .5), dark, b, x, .27);
  }
  // Chapter 3: heart balloons
  const hs = new T.Shape(); hs.moveTo(0, -1); hs.bezierCurveTo(-1.7, .1, -1.05, 1.35, 0, .55); hs.bezierCurveTo(1.05, 1.35, 1.7, .1, 0, -1);
  const heartG = new T.ExtrudeGeometry(hs, { depth: .25, bevelEnabled: true, bevelSize: .2, bevelThickness: .25, bevelSegments: 5, curveSegments: 14 });
  heartG.translate(0, 0, -.12);
  const hearts = [];
  [[-2.6, 3.4, .75], [2.7, 4.2, .9], [-1.3, 5.6, .6], [1.1, 6.4, .7], [-3.2, 6.6, .8], [3.3, 2.3, .5]].forEach(([x, y, s], i) => {
    const g = station(3, x, -6 - i % 3 * 1.5);
    const h = mesh(heartG, i % 3 === 1 ? gold : i % 2 ? blush : red, g); h.scale.setScalar(s);
    mesh(cyl(.012, .012, 2.4, 4), cream, g, 0, -s - 1.1);
    g.position.y = y; hearts.push({ g, y, i });
  });
  // Chapter 4: a ring to walk through
  {
    const g = station(4, 0, -7);
    mesh(new T.TorusGeometry(3, .2, 18, 70), gold, g, 0, 2.9);
    const gem = mesh(new T.OctahedronGeometry(.85), mat('#d8fbff', { flatShading: true, metalness: .15, roughness: .08, emissive: '#5fb9cc', emissiveIntensity: .35 }), g, 0, 6.75);
    gem.scale.y = 1.1; hearts.gem = gem;
  }
  // Chapter 5: the wedding arch, covered in flowers
  {
    const g = station(5, 0, -7), N = 240, o = new T.Object3D(),
      f = new T.InstancedMesh(new T.IcosahedronGeometry(.27, 1), mat('#fff', { flatShading: true }), N),
      tones = ['#ff9d1e', '#ffc83d', '#c8143f', '#fff0e2', '#ff8fa3'].map(c => new T.Color(c));
    for (let i = 0; i < N; i++) {
      const k = i / N * 9.4; let x, y;
      if (k < 2.8 || k > 6.6) { x = k < 2.8 ? -2.5 : 2.5; y = k < 2.8 ? k : 9.4 - k; }
      else { const a = Math.PI * (1 - (k - 2.8) / 3.8); x = Math.cos(a) * 2.5; y = 2.8 + Math.sin(a) * 2.5; }
      o.position.set(x + (rnd() - .5) * .5, y + (rnd() - .5) * .4, (rnd() - .5) * .6);
      o.scale.setScalar(.7 + rnd() * .7); o.updateMatrix(); f.setMatrixAt(i, o.matrix); f.setColorAt(i, tones[rnd() * 5 | 0]);
    }
    f.frustumCulled = false; g.add(f);
    mesh(heartG, red, g, 0, 4.1).scale.setScalar(.6);
  }

  // The two of them
  const skin = mat('#c98a63'), hair = mat('#1f1014'), shade = new T.MeshBasicMaterial({ color: '#2a1420', transparent: true, opacity: .25, depthWrite: false });
  function person(her) {
    const g = new T.Group(), b = new T.Group(); g.add(b);
    const cloth = her ? red : mat('#1d5f86');
    const legs = [-1, 1].map(s => {
      const l = new T.Group(); l.position.set(s * .13, .6, 0); b.add(l);
      mesh(cyl(.085, .075, .55, 8), her ? skin : cream, l, 0, -.28); mesh(ball(.1, 10), dark, l, 0, -.54, -.05); return l;
    });
    if (her) mesh(cyl(.17, .5, .95), cloth, b, 0, .85); else mesh(cyl(.25, .31, .95), cloth, b, 0, .95);
    mesh(ball(her ? .21 : .26), cloth, b, 0, 1.33);
    mesh(ball(.27), skin, b, 0, 1.75, -.03);
    const h = mesh(ball(.295), hair, b, 0, 1.81, .05); h.scale.set(1, .95, .95);
    if (her) { const t = mesh(ball(.2), hair, b, 0, 1.45, .2); t.scale.set(1, 2.2, .7); mesh(ball(.08, 8), gold, b, .17, 1.98, .2); }
    // Arms: s is the side; the inner one reaches for the other person
    const inner = her ? -1 : 1, arms = [-1, 1].map(s => {
      const a = new T.Group(); a.position.set(s * .24, 1.4, 0); b.add(a);
      mesh(cyl(.065, .06, .6, 8), cloth, a, 0, -.3); mesh(ball(.075, 8), skin, a, 0, -.62);
      a.rotation.z = s * .2; return { a, s, inner: s === inner };
    });
    const garland = mesh(new T.TorusGeometry(.27, .07, 8, 20), mat('#ff9d1e'), b, 0, 1.3); garland.rotation.x = 1.25; garland.scale.y = 1.25;
    const sh = mesh(new T.CircleGeometry(.5, 20), shade, g, 0, .05); sh.rotation.x = -Math.PI / 2;
    scene.add(g); return { g, b, legs, arms, garland };
  }
  const him = person(false), she = person(true);
  const pairHeart = mesh(heartG, red, scene);

  // Petals drifting around the camera
  const PN = 70, petals = new T.InstancedMesh(new T.CircleGeometry(.09, 5), new T.MeshBasicMaterial({ color: '#ffc4cc', side: T.DoubleSide }), PN), po = new T.Object3D();
  const pd = Array.from({ length: PN }, () => [rnd() * 14 - 7, rnd() * 9, rnd() * 18, rnd() * 6]);
  petals.frustumCulled = false; scene.add(petals);

  // Fireworks
  const SP = 70, bursts = Array.from({ length: 9 }, () => {
    const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(new Float32Array(SP * 3), 3));
    const m = new T.PointsMaterial({ map: dot, size: 7 * dpr, sizeAttenuation: false, transparent: true, opacity: 0, fog: false, depthWrite: false, blending: T.AdditiveBlending });
    const p = new T.Points(g, m); p.frustumCulled = false; p.visible = false; scene.add(p);
    return { p, age: 9, v: Array.from({ length: SP }, () => new T.Vector3()) };
  });
  const sparks = ['#ffcf4d', '#ff6f8c', '#7fe6e0', '#ffffff', '#ff9d5c'];
  let next = 0;
  function burst() {
    const b = bursts[next++ % bursts.length];
    b.age = 0; b.p.visible = true; b.p.material.color.set(sparks[Math.random() * 5 | 0]);
    b.p.position.set(cam.position.x + (Math.random() - .5) * 13, 8 + Math.random() * 7, cam.position.z - 30);
    b.v.forEach((v, i) => {
      const y = 1 - 2 * (i + .5) / SP, a = i * 2.4, r = Math.sqrt(1 - y * y);
      v.set(Math.cos(a) * r, y, Math.sin(a) * r).multiplyScalar(4 + Math.random());
    });
  }
  $('fire').onclick = () => { for (let i = 0; i < 6; i++) setTimeout(burst, i * 170); };

  let W = 0, H = 0;
  function size() {
    W = canvas.clientWidth; H = canvas.clientHeight;
    gl.setSize(W, H, false); cam.aspect = W / H; cam.fov = W < H ? 55 : 42;
    cam.updateProjectionMatrix(); measure();
  }
  addEventListener('resize', size); size();

  let t = chapterAt(scrollY), prev = 0, walk = 0, wait = 0;
  function frame(ms) {
    requestAnimationFrame(frame);
    const dt = Math.min(.05, (ms - prev) / 1000 || 0), now = calm ? 0 : ms / 1000; prev = ms;
    const goal = chapterAt(scrollY), old = t;
    t = calm ? goal : t + (goal - t) * (1 - Math.exp(-dt * 6));
    const moved = t - old; walk += moved * 34;
    const swing = Math.sin(walk) * Math.min(.7, Math.abs(moved) / (dt || 1) * 2.5);

    // Colours of the hour
    const i = Math.min(skies.length - 2, Math.floor(t)), f = ease(t - i, 0, 1), A = skies[i], B = skies[i + 1];
    ctop.lerpColors(A[0], B[0], f); chor.lerpColors(A[1], B[1], f); cgr.lerpColors(A[2], B[2], f);
    $('sky').style.background = `linear-gradient(#${ctop.getHexString()},#${chor.getHexString()} 62%)`;
    scene.fog.color.copy(chor); groundM.color.copy(cgr).convertSRGBToLinear();
    const night = Math.max(1 - ease(t, .6, 2), ease(t, 5.4, 6)); starM.opacity = night;

    // Walking: grown up at the start, back to childhood, then growing up again
    const z = -t * STEP, gap = gapAt(t), sz = t < 1 ? lerp(1, .62, ease(t, .1, .9)) : lerp(.62, 1, ease(t, 1.1, 2));
    const hold = ease(t, 2.4, 3) + (1 - ease(t, 0, .15)), cx = roadX(z);
    [[him, -1], [she, 1]].forEach(([p, s]) => {
      p.g.position.set(cx + s * gap, .03, z); p.g.scale.setScalar(sz * (s > 0 ? .94 : 1));
      p.b.position.y = Math.abs(swing) * .08; p.garland.visible = t > 4.55;
      p.legs[0].rotation.x = swing; p.legs[1].rotation.x = -swing;
      for (const a of p.arms) {
        a.a.rotation.z = a.s * (a.inner ? lerp(.2, .42, clamp(hold)) : .2);
        a.a.rotation.x = a.inner && hold > .5 ? 0 : swing * a.s * .8;
      }
    });
    const love = clamp(hold); pairHeart.visible = love > .05;
    pairHeart.position.set(cx, 2.75 + Math.sin(now * 2) * .08, z); pairHeart.rotation.y = Math.sin(now * 1.2) * .5; pairHeart.scale.setScalar(.27 * love + .001);

    // Balloons float away after the greeting and come back for the finale
    const end = t > 3, dz = end ? -LAST * STEP - 11 : -11;
    digits.position.set(roadX(dz), (end ? 6.6 + (1 - ease(t, 5.2, 5.95)) * 16 : 5.3 + ease(t, .08, .7) * 18) + Math.sin(now * 1.1) * .12, dz);
    digits.scale.setScalar(W < H ? .93 : 1);
    digits.children.forEach((g, k) => { g.rotation.y = Math.sin(now * .8 + k) * .22; g.rotation.z = Math.sin(now + k * 1.7) * .05; });
    hearts.forEach(h => { h.g.position.y = h.y + Math.sin(now + h.i) * .22; h.g.children[0].rotation.y = Math.sin(now * .7 + h.i) * .6; });
    hearts.gem.rotation.y = now * .8;

    // Camera follows behind; the picture sits above the card
    cam.position.set(roadX(z + 10) * .6 + cx * .4, 3.7, z + 11.5); cam.lookAt(cx, 2.7, z - 4);
    const lift = ease(t, .1, .8) * H * .17;
    cam.setViewOffset(W, H, 0, lift, W, H);
    stars.position.set(cam.position.x, 0, cam.position.z);

    pd.forEach((p, k) => {
      const y = 9 - (p[1] + now * .7) % 9;
      po.position.set(cam.position.x + p[0] + Math.sin(now + p[3]) * .5, y, cam.position.z - 3 - (p[2] + 1000 - cam.position.z % 18) % 18);
      po.rotation.set(now + p[3], now * .7 + p[3], 0); po.updateMatrix(); petals.setMatrixAt(k, po.matrix);
    });
    petals.instanceMatrix.needsUpdate = true;

    wait -= dt;
    if (!calm && wait < 0 && (t > 5.7 || t < .25)) { burst(); wait = t > 5.7 ? .55 : 1.7; }
    for (const b of bursts) {
      if (!b.p.visible) continue;
      b.age += dt; const a = b.p.geometry.attributes.position, r = 1 - Math.exp(-b.age * 2.4);
      b.v.forEach((v, k) => a.setXYZ(k, v.x * r, v.y * r - b.age * b.age * .7, v.z * r));
      a.needsUpdate = true; b.p.material.opacity = Math.max(0, 1 - b.age / 2.1); if (b.age > 2.1) b.p.visible = false;
    }
    gl.render(scene, cam);
  }
  requestAnimationFrame(frame);
}
// If the phone cannot do 3D, the sky and the story still show
try { start3D(); } catch (e) { console.error(e); $('scene').remove(); }
