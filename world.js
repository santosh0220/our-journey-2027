// The 3D world: the road, the places and the two people. journey.js starts it.
function startWorld(canvas, chapterNow, onSize) {
  const T = THREE, STEP = 26, LAST = STORY.chapters.length, TAU = Math.PI * 2;
  const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const gl = new T.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
  gl.outputEncoding = T.sRGBEncoding;
  gl.toneMapping = T.ACESFilmicToneMapping;
  gl.shadowMap.enabled = true; gl.shadowMap.autoUpdate = false; gl.shadowMap.type = T.PCFSoftShadowMap;
  let ratio = Math.min(devicePixelRatio, 2); gl.setPixelRatio(ratio);
  const scene = new T.Scene(), cam = new T.PerspectiveCamera(50, 1, .1, 260);
  scene.fog = new T.Fog('#c8506b', 20, 82);

  // ---------- Small tools ----------
  const lerp = (a, b, k) => a + (b - a) * k, clamp = v => Math.min(1, Math.max(0, v));
  const ease = (v, a, b) => { const k = clamp((v - a) / (b - a)); return k * k * (3 - 2 * k); };
  let seed = 11; const rnd = () => (seed = seed * 16807 % 2147483647) / 2147483647;
  const V = (x, y, z) => new T.Vector3(x, y, z);
  const mat = (color, o = {}) => { const m = new T.MeshStandardMaterial({ color, roughness: .7, ...o }); m.color.convertSRGBToLinear(); return m; };
  const mesh = (geo, m, parent, x = 0, y = 0, z = 0) => {
    const e = new T.Mesh(geo, m); e.position.set(x, y, z); e.castShadow = e.receiveShadow = true; parent.add(e); return e;
  };
  const box = (w, h, d) => new T.BoxGeometry(w, h, d), ball = (r, n = 24) => new T.SphereGeometry(r, n, n * .7 | 0);
  const cyl = (a, b, h, n = 18) => new T.CylinderGeometry(a, b, h, n);
  function tex(w, h, draw, rx, ry) {
    const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d'), w, h);
    const t = new T.CanvasTexture(c); t.encoding = T.sRGBEncoding; t.anisotropy = 4;
    if (rx) { t.wrapS = t.wrapT = T.RepeatWrapping; t.repeat.set(rx, ry); }
    return t;
  }
  // A smooth turned shape from [height, radius] pairs; mod(angle, k) can shape the radius
  function turned(prof, n = 28, mod, rows = 26) {
    const pts = new T.SplineCurve(prof.map(p => new T.Vector2(p[1], p[0]))).getPoints(rows), pos = [], idx = [];
    pts.forEach((p, j) => {
      for (let i = 0; i < n; i++) {
        const a = i / n * TAU, r = Math.max(.001, p.x) * (mod ? mod(a, j / rows) : 1);
        pos.push(Math.cos(a) * r, p.y, Math.sin(a) * r);
        if (j < rows) { const q = (i + 1) % n, A = j * n + i, B = j * n + q; idx.push(A, A + n, B, B, A + n, B + n); }
      }
    });
    const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(pos, 3));
    g.setIndex(idx); g.computeVertexNormals(); return g;
  }
  function merge(list) {
    const P = [], N = [], U = [];
    for (let g of list) {
      if (g.index) g = g.toNonIndexed();
      const p = g.attributes.position, u = g.attributes.uv; for (const v of p.array) P.push(v); for (const v of g.attributes.normal.array) N.push(v);
      for (let i = 0; i < p.count * 2; i++) U.push(u ? u.array[i] : 0);
    }
    const m = new T.BufferGeometry();
    m.setAttribute('position', new T.Float32BufferAttribute(P, 3)); m.setAttribute('normal', new T.Float32BufferAttribute(N, 3));
    m.setAttribute('uv', new T.Float32BufferAttribute(U, 2)); return m;
  }
  // A band of cloth along a curve, as wide as w sideways
  function cloth(points, w, m, parent) {
    const c = new T.CatmullRomCurve3(points.map(p => V(...p))).getPoints(24), pos = [], uv = [], idx = [];
    c.forEach((p, i) => {
      pos.push(p.x - w / 2, p.y, p.z, p.x + w / 2, p.y, p.z); uv.push(0, i / 6, 1, i / 6);
      if (i < 24) { const a = i * 2; idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); }
    });
    const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(pos, 3));
    g.setAttribute('uv', new T.Float32BufferAttribute(uv, 2)); g.setIndex(idx); g.computeVertexNormals(); return mesh(g, m, parent);
  }
  const o = new T.Object3D();
  function many(geo, m, spots, parent, colors) {
    const e = new T.InstancedMesh(geo, m, spots.length);
    spots.forEach((p, i) => {
      o.position.set(p[0], p[1], p[2]); o.rotation.set(0, p[4] || 0, 0); o.scale.setScalar(p[3] || 1); o.updateMatrix(); e.setMatrixAt(i, o.matrix);
      if (colors) e.setColorAt(i, colors[i % colors.length]);
    });
    e.frustumCulled = false; e.castShadow = e.receiveShadow = true; parent.add(e); return e;
  }

  // Join the still parts of a group that share a material, so the phone draws far fewer things
  function bake(root, moving = []) {
    const sets = new Map(), gone = []; root.updateMatrixWorld(true);
    const inv = root.matrixWorld.clone().invert();
    (function walk(n) {
      for (const c of n.children) {
        if (moving.includes(c)) continue;
        if (c.isMesh && !c.isInstancedMesh && !Array.isArray(c.material)) {
          const k = c.material.uuid + c.castShadow + c.receiveShadow; if (!sets.has(k)) sets.set(k, []);
          sets.get(k).push(c); gone.push(c);
        }
        walk(c);
      }
    })(root);
    for (const l of sets.values()) {
      const e = mesh(merge(l.map(c => (c.geometry.index ? c.geometry.toNonIndexed() : c.geometry.clone()).applyMatrix4(inv.clone().multiply(c.matrixWorld)))), l[0].material, root);
      e.castShadow = l[0].castShadow; e.receiveShadow = l[0].receiveShadow;
    }
    gone.forEach(c => c.parent.remove(c));
  }

  // ---------- Light ----------
  {
    const s = new T.Scene(), pm = new T.PMREMGenerator(gl), b = (c, x, y, z, w, h, d) => {
      const e = new T.Mesh(box(w, h, d), new T.MeshBasicMaterial({ color: c, side: T.DoubleSide })); e.position.set(x, y, z); s.add(e);
    };
    s.background = new T.Color('#7d8fa6');
    b('#ffffff', 0, 9, 0, 14, .1, 10); b('#ffd2a0', -10, 3, 2, .1, 6, 8); b('#ff9fb0', 10, 2, -3, .1, 5, 8); b('#4d4038', 0, -6, 0, 30, .1, 30);
    scene.environment = pm.fromScene(s, .035).texture;
  }
  const hemi = new T.HemisphereLight('#ffeadb', '#5a5a48', .3), sun = new T.DirectionalLight('#fff0d8', 2);
  sun.castShadow = true; sun.shadow.mapSize.set(1536, 1536); sun.shadow.bias = -.0006; sun.shadow.normalBias = .03;
  Object.assign(sun.shadow.camera, { left: -13, right: 13, top: 15, bottom: -13, near: 1, far: 60 });
  scene.add(hemi, sun, sun.target);

  // ---------- Shared surfaces ----------
  const gold = mat('#e9a92c', { metalness: .9, roughness: .28 }), red = mat('#c01030', { roughness: .45 }), dark = mat('#1c1418', { roughness: .5 }),
    white = mat('#f6eee2'), wood = mat('#6d3b26', { roughness: .85 }), clay = mat('#a9502c', { roughness: .9 }), glass = mat('#1b2c3a', { roughness: .08, metalness: .4 }),
    lit = new T.MeshBasicMaterial({ color: '#ffd98a', toneMapped: false }), steel = mat('#8e9299', { metalness: .9, roughness: .35 });
  const dot = tex(64, 64, (x) => {
    const g = x.createRadialGradient(32, 32, 1, 32, 32, 32);
    g.addColorStop(0, '#fff'); g.addColorStop(.25, 'rgba(255,255,255,.75)'); g.addColorStop(.55, 'rgba(255,255,255,.2)'); g.addColorStop(1, 'rgba(255,255,255,0)');
    x.fillStyle = g; x.fillRect(0, 0, 64, 64);
  });
  const glows = [];
  function glow(parent, x, y, z, s, color = '#ffa63d') {
    const e = new T.Sprite(new T.SpriteMaterial({ map: dot, color, blending: T.AdditiveBlending, transparent: true, depthWrite: false, fog: false }));
    e.position.set(x, y, z); e.scale.setScalar(s); parent.add(e); glows.push({ e, s, k: rnd() * 9 }); return e;
  }
  const marigold = turned([[-.8, .05], [-.6, .75], [0, 1.02], [.6, .8], [.85, .1]], 18, (a, k) => 1 + .1 * Math.sin(a * 9 + k * 20), 9), tiny = turned([[-.8, .05], [-.6, .75], [0, 1.02], [.6, .8], [.85, .1]], 9, (a, k) => 1 + .1 * Math.sin(a * 4 + k * 20), 5);
  const flowerM = mat('#ffffff', { roughness: .8 }), flowerC = ['#ff8a00', '#ffb300', '#ff7a00', '#ffc21f'].map(c => new T.Color(c).convertSRGBToLinear());
  const flowers = (parent, pts, r = .13) => { const e = many(r > .1 ? marigold : tiny, flowerM, pts.map(p => [p[0], p[1], p[2], r * (.85 + rnd() * .35), rnd() * 6]), parent, flowerC); e.castShadow = r > .1; return e; };
  const line = (a, b, sag, n) => Array.from({ length: n + 1 }, (_, i) => { const k = i / n; return [lerp(a[0], b[0], k), lerp(a[1], b[1], k) - sag * 4 * k * (1 - k), lerp(a[2], b[2], k)]; });
  // A door garland: a string of marigolds with short drops
  const toran = (x0, x1, y, z, drops, len) => {
    const p = line([x0, y, z], [x1, y, z], .1, Math.round(Math.abs(x1 - x0) / .2));
    for (let i = 0; i <= drops; i++) for (let j = 1; j <= len; j++) p.push([lerp(x0, x1, i / drops), y - .1 - j * .2, z]);
    return p;
  };
  function board(parent, lines, w, h, bg, ink, x, y, z, border) {
    const t = tex(1024, 1024 * h / w | 0, (c, W, H) => {
      c.fillStyle = bg; c.fillRect(0, 0, W, H);
      if (border) { c.strokeStyle = border; c.lineWidth = 18; c.strokeRect(20, 20, W - 40, H - 40); }
      c.fillStyle = ink; c.textAlign = 'center'; c.textBaseline = 'middle';
      lines.forEach((l, i) => {
        let s = H / lines.length * .62; c.font = `${l[1] || 700} ${s}px ${l[2] || 'Mukta, sans-serif'}`;
        const m = c.measureText(l[0]).width; if (m > W * .86) { s *= W * .86 / m; c.font = `${l[1] || 700} ${s}px ${l[2] || 'Mukta, sans-serif'}`; }
        c.fillText(l[0], W / 2, H * (i + .54) / lines.length);
      });
    });
    const side = mat(bg); return mesh(box(w, h, .1), [side, side, side, side, mat('#fff', { map: t }), side], parent, x, y, z);
  }

  // ---------- The two roads: they part and join as in the story ----------
  const roadX = z => Math.sin(z * .045) * 2.6;
  const gaps = [[-3, .5], [.15, .5], [.85, 2.05], [2.2, 2.05], [2.85, .5], [3.15, .5], [3.45, 1.9], [3.6, 1.9], [3.88, .5], [4.12, .5], [4.42, 1.9], [4.6, 1.9], [4.9, .5], [5.12, .5], [5.4, 1.9], [5.55, 1.9], [5.9, .5], [30, .5]];
  function gapAt(t) { let i = 0; while (i < gaps.length - 2 && t > gaps[i + 1][0]) i++; return lerp(gaps[i][1], gaps[i + 1][1], ease(t, gaps[i][0], gaps[i + 1][0])); }
  const TRACKS = [-(4 * STEP) - 15, -(5 * STEP) - 15];
  const nearTrack = z => Math.min(...TRACKS.map(k => Math.abs(z - k)));

  // Sky: a dome with a moon at night and a low sun by day. Colours: top, horizon, ground, sun
  const hours = [
    ['#0b2340', '#b9506a', '#4c6a4a', '#ffc3a8', 1.1], ['#29417a', '#e87f86', '#5c7f4c', '#ffcfa8', 1.6], ['#4a86b8', '#ffc4a0', '#72974e', '#ffe0b8', 2.2],
    ['#3f92cf', '#cfe6ea', '#6fa045', '#fff3da', 2.6], ['#4a9bd4', '#ffe2ba', '#83a549', '#ffe9c4', 2.6], ['#4270a8', '#ffab70', '#86944a', '#ffc58a', 2.4],
    ['#071a35', '#8c3f66', '#3f5c4a', '#c4d0ff', 1], ['#3a2b5e', '#ff8a5c', '#66743f', '#ffb878', 1.9], ['#38639b', '#ffb985', '#7a9448', '#ffd09a', 2.2]
  ].map(r => r.map(c => typeof c === 'string' ? new T.Color(c) : c));
  const skyU = { top: { value: new T.Color() }, hor: { value: new T.Color() }, night: { value: 1 }, moon: { value: V(.13, .125, -1).normalize() }, sunD: { value: V(.24, .13, -1).normalize() } };
  const dome = new T.Mesh(new T.SphereGeometry(200, 32, 20), new T.ShaderMaterial({
    uniforms: skyU, side: T.BackSide, depthWrite: false, fog: false,
    vertexShader: 'varying vec3 d;void main(){d=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
    fragmentShader: `varying vec3 d;uniform vec3 top,hor,moon,sunD;uniform float night;
      void main(){vec3 n=normalize(d);vec3 c=mix(hor,top,pow(smoothstep(-.02,.62,n.y),.75));
      float m=distance(n,moon);float disc=smoothstep(.062,.058,m);
      float sea=.9+.1*sin(n.x*70.+3.)*sin(n.y*55.);
      c=mix(c,vec3(1.,.92,.76)*sea,disc*night);c+=night*(vec3(1.,.75,.6)*exp(-m*8.)*.3);
      float s=distance(n,sunD);c+=(1.-night)*(vec3(1.,.9,.7)*smoothstep(.042,.034,s)+vec3(1.,.72,.42)*exp(-s*5.)*.32);
      gl_FragColor=vec4(c,1.);}` }));
  dome.renderOrder = -2; dome.frustumCulled = false; scene.add(dome);
  const starM = new T.PointsMaterial({ map: dot, size: 3.4 * ratio, sizeAttenuation: false, transparent: true, fog: false, depthWrite: false });
  const stars = new T.Points(new T.BufferGeometry(), starM);
  { const p = []; for (let i = 0; i < 420; i++) p.push((rnd() - .5) * 230, 14 + rnd() * 120, -150 - rnd() * 20); stars.geometry.setAttribute('position', new T.Float32BufferAttribute(p, 3)); stars.frustumCulled = false; scene.add(stars); }
  const cloudT = tex(256, 128, x => { for (let i = 0; i < 26; i++) { const r = 16 + rnd() * 26; x.globalAlpha = .28; x.drawImage(dot.image, 45 + rnd() * 166 - r, 74 - rnd() * 34 - r, r * 2, r * 2); } });
  const cloudM = new T.SpriteMaterial({ map: cloudT, transparent: true, depthWrite: false, fog: false, opacity: .8 });
  const clouds = new T.Group(); scene.add(clouds);
  for (let i = 0; i < 9; i++) { const s = new T.Sprite(cloudM); s.position.set((i - 4) * 19 + rnd() * 8, 34 + rnd() * 38, -130); s.scale.set(44, 20, 1); clouds.add(s); }

  // Ground
  const groundM = mat('#fff', {
    roughness: 1, envMapIntensity: .45, map: tex(256, 256, (x, w, h) => {
      x.fillStyle = '#c9c9c0'; x.fillRect(0, 0, w, h);
      for (let i = 0; i < 5200; i++) { const v = 150 + rnd() * 105 | 0; x.fillStyle = `rgba(${v},${v},${v * .86 | 0},.5)`; x.fillRect(rnd() * w, rnd() * h, 1.5, 2 + rnd() * 5); }
    }, 46, 100)
  });
  {
    const len = (LAST + 6) * STEP, g = new T.PlaneGeometry(150, len, 60, 130), p = g.attributes.position;
    g.rotateX(-Math.PI / 2); g.translate(0, 0, 34 - len / 2);
    for (let i = 0; i < p.count; i++) {
      const x = p.getX(i), z = p.getZ(i), d = Math.max(0, Math.abs(x - roadX(z)) - 10), cut = ease(nearTrack(z), 3.5, 11);
      p.setY(i, d ? cut * Math.min(15, d * .3) * (.62 + .38 * Math.sin(x * .16 + z * .09)) * (.9 + .1 * Math.sin(z * .31)) - .03 : -.03);
    }
    g.computeVertexNormals(); const e = new T.Mesh(g, groundM); e.receiveShadow = true; scene.add(e);
  }
  const roadM = mat('#fff', {
    roughness: .9, envMapIntensity: .6, map: tex(256, 512, (x, w, h) => {
      x.fillStyle = '#8b5d47'; x.fillRect(0, 0, w, h);
      for (let j = 0; j < 8; j++) for (let i = -1; i < 4; i++) {
        const v = rnd() * 26; x.fillStyle = `rgb(${188 + v | 0},${132 + v | 0},${104 + v * .8 | 0})`; x.fillRect(i * 85 + (j % 2) * 42 + 3, j * 64 + 3, 79, 58);
      }
      for (let i = 0; i < 1500; i++) { x.fillStyle = rnd() < .5 ? 'rgba(60,25,15,.10)' : 'rgba(255,235,210,.12)'; x.fillRect(rnd() * w, rnd() * h, 3, 3); }
    }, 1, 1)
  });
  for (const s of [-1, 1]) {
    const pos = [], uv = [], idx = [], n = 460, z1 = -(LAST * STEP) - 7;
    for (let i = 0; i <= n; i++) {
      const z = lerp(32, z1, i / n), x = roadX(z) + s * gapAt(-z / STEP);
      pos.push(x - .66, s > 0 ? .02 : .028, z, x + .66, s > 0 ? .02 : .028, z); uv.push(0, -z / 2.6, 1, -z / 2.6);
      if (i < n) { const a = i * 2; idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); }
    }
    const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new T.Float32BufferAttribute(uv, 2));
    g.setIndex(idx); g.computeVertexNormals(); const e = new T.Mesh(g, roadM); e.receiveShadow = true; scene.add(e);
  }

  // ---------- Plants ----------
  {
    const leafT = tex(128, 128, (x) => {
      for (let i = 0; i < 46; i++) {
        const a = rnd() * TAU, r = Math.sqrt(rnd()) * 47, v = rnd();
        x.save(); x.translate(64 + Math.cos(a) * r, 64 + Math.sin(a) * r); x.rotate(rnd() * TAU);
        x.fillStyle = `rgb(${150 + v * 105 | 0},${160 + v * 95 | 0},${140 + v * 90 | 0})`; x.beginPath(); x.ellipse(0, 0, 13, 5.5, 0, 0, TAU); x.fill(); x.restore();
      }
    });
    const leaves = [];
    for (let i = 0; i < 95; i++) {
      const y = 1 - 2 * (i + .5) / 95, a = i * 2.4, q = Math.sqrt(1 - y * y), n = V(Math.cos(a) * q, y, Math.sin(a) * q);
      const lump = 1 + .22 * Math.sin(a * 1.7 + y * 6), g = new T.PlaneGeometry(1.05, 1.05); g.rotateZ(rnd() * 6);
      const m = new T.Matrix4().lookAt(n, V(0, 0, 0), V(.1, 1, .2)); g.applyMatrix4(m); g.rotateX((rnd() - .5) * .5); g.translate(n.x * 1.25 * lump, n.y * lump + 2.9, n.z * 1.25 * lump);
      const N = g.attributes.normal; for (let k = 0; k < 4; k++) N.setXYZ(k, n.x, n.y * .8 + .3, n.z);
      leaves.push(g);
    }
    const core = ball(1.05, 12); core.translate(0, 2.9, 0); const uv = core.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setXY(i, .5, .5);
    const leafM = mat('#fff', { map: leafT, alphaTest: .5, side: T.DoubleSide, roughness: .85, envMapIntensity: .5 });
    const spots = [], palms = [];
    for (let i = 0; i < 135; i++) {
      const z = 16 - rnd() * (LAST + 2.6) * STEP, sd = i % 2 ? 1 : -1, x = roadX(z) + sd * (6.6 + rnd() * rnd() * 19);
      if (nearTrack(z) < 4) continue;
      const lift = Math.max(0, Math.abs(x - roadX(z)) - 10) * .16;
      (i % 5 === 0 ? palms : spots).push([x, lift, z, .85 + rnd() * .75, rnd() * 6]);
    }
    const tone = ['#4f8a3c', '#6ea045', '#3d7a45', '#e8792e', '#d8456b', '#7fae4a'].map(c => new T.Color(c).convertSRGBToLinear());
    many(merge(leaves), leafM, spots, scene, tone);
    const trunk = turned([[0, .3], [.35, .17], [1.4, .13], [2.6, .1]], 9, a => 1 + .15 * Math.sin(a * 4), 8);
    many(trunk, wood, spots, scene); many(core, mat('#fff', { roughness: 1 }), spots, scene, tone.map(c => c.clone().multiplyScalar(.35)));
    // Coconut palms
    const curve = new T.CatmullRomCurve3([V(0, 0, 0), V(.25, 1.7, 0), V(.35, 3.4, 0), V(.2, 5, 0)]);
    many(new T.TubeGeometry(curve, 16, .12, 8), mat('#8a6a4c', { roughness: 1 }), palms, scene);
    const frondT = tex(256, 64, (x) => {
      x.strokeStyle = '#d8dcae'; x.lineWidth = 3; x.beginPath(); x.moveTo(0, 32); x.lineTo(254, 32); x.stroke();
      for (let i = 0; i < 62; i++) { const px = 6 + i * 4, l = 30 * Math.sin(Math.PI * Math.min(1, .15 + i / 68)); x.strokeStyle = i % 2 ? '#c2dc8c' : '#9cc06a'; x.lineWidth = 2.6; for (const s of [-1, 1]) { x.beginPath(); x.moveTo(px, 32); x.lineTo(px + 9, 32 + s * l); x.stroke(); } }
    });
    const fr = [];
    for (let i = 0; i < 13; i++) {
      const g = new T.PlaneGeometry(2.5, .85, 8, 2), p = g.attributes.position, up = .5 - (i % 3) * .35; g.rotateX(-Math.PI / 2); g.translate(1.25, 0, 0);
      for (let k = 0; k < p.count; k++) { const x = p.getX(k), z = p.getZ(k); p.setY(k, x * up - x * x * .24 - Math.abs(z) * .35); }
      g.computeVertexNormals(); g.rotateY(i / 13 * TAU * 1.0); g.translate(.2, 5, 0); fr.push(g);
    }
    many(merge(fr), mat('#7fa83e', { map: frondT, alphaTest: .4, side: T.DoubleSide }), palms, scene);
    // Grass and wild flowers beside the road
    const bl = [];
    for (let i = 0; i < 7; i++) {
      const g = new T.BufferGeometry(), a = i * .9, h = .22 + rnd() * .22, c = Math.cos(a), s = Math.sin(a), e = .09;
      g.setAttribute('position', new T.Float32BufferAttribute([c * e - s * .025, 0, s * e + c * .025, c * e + s * .025, 0, s * e - c * .025, c * e * 2.4, h, s * e * 2.4], 3));
      g.setAttribute('normal', new T.Float32BufferAttribute([0, 1, 0, 0, 1, 0, 0, 1, 0], 3)); bl.push(g);
    }
    const gs = [], fs = [];
    for (let i = 0; i < 4200; i++) {
      const z = 18 - rnd() * (LAST + 1.6) * STEP, dx = (rnd() - .5) * 17, gap = gapAt(-z / STEP);
      if (Math.abs(Math.abs(dx) - gap) < .82 || (gap < .85 && Math.abs(dx) < 1.35) || nearTrack(z) < 1.7) continue;
      (i % 9 ? gs : fs).push([roadX(z) + dx, i % 9 ? 0 : .2, z, i % 9 ? .8 + rnd() * .9 : .055 + rnd() * .04, rnd() * 6]);
    }
    const G = many(merge(bl), mat('#7d9f45', { side: T.DoubleSide, roughness: 1, envMapIntensity: .5 }), gs, scene); G.castShadow = false;
    many(tiny, flowerM, fs, scene, ['#ff9a1f', '#ffd23f', '#ff5f8a', '#ffffff'].map(c => new T.Color(c).convertSRGBToLinear())).castShadow = false;
  }

  // ---------- Places ----------
  const places = [];
  function place(i, x = 0, dz = -6) {
    const g = new T.Group(), z = -i * STEP + dz; g.position.set(roadX(z) + x, 0, z); scene.add(g); places.push({ g, i }); return g;
  }
  const heartS = new T.Shape(); heartS.moveTo(0, -1); heartS.bezierCurveTo(-1.7, .1, -1.05, 1.35, 0, .55); heartS.bezierCurveTo(1.05, 1.35, 1.7, .1, 0, -1);
  const heartG = new T.ExtrudeGeometry(heartS, { depth: .25, bevelEnabled: true, bevelSize: .2, bevelThickness: .25, bevelSegments: 6, curveSegments: 16 }); heartG.translate(0, 0, -.12);
  const heartM = mat('#e0103f', { roughness: .18, metalness: .25 });

  // Rangoli under their feet
  const rangoliT = tex(1024, 1024, (x) => {
    x.translate(512, 512); const pal = ['#ff8a00', '#e3164f', '#ffffff', '#ffc928', '#0e9c8a', '#8e1b63'];
    const petal = (n, r, l, w, c, off = 0) => { x.fillStyle = c; for (let i = 0; i < n; i++) { x.save(); x.rotate((i + off) / n * TAU); x.beginPath(); x.moveTo(r, 0); x.quadraticCurveTo(r + l * .45, w, r + l, 0); x.quadraticCurveTo(r + l * .45, -w, r, 0); x.fill(); x.restore(); } };
    const ring = (r, w, c) => { x.strokeStyle = c; x.lineWidth = w; x.beginPath(); x.arc(0, 0, r, 0, TAU); x.stroke(); };
    const dots = (n, r, s, c) => { x.fillStyle = c; for (let i = 0; i < n; i++) { x.beginPath(); x.arc(Math.cos(i / n * TAU) * r, Math.sin(i / n * TAU) * r, s, 0, TAU); x.fill(); } };
    petal(24, 390, 105, 46, pal[1]); petal(24, 395, 70, 26, pal[3]); x.fillStyle = '#7a1b4f'; x.beginPath(); x.arc(0, 0, 398, 0, TAU); x.fill();
    ring(392, 10, pal[2]); petal(16, 235, 145, 62, pal[0]); petal(16, 250, 100, 34, pal[3]); dots(16, 0, 1, pal[2]); petal(16, 300, 75, 24, pal[2], .5);
    x.fillStyle = pal[4]; x.beginPath(); x.arc(0, 0, 238, 0, TAU); x.fill(); ring(236, 9, pal[2]); petal(12, 100, 128, 58, pal[1]); petal(12, 112, 88, 32, pal[2]);
    dots(12, 208, 11, pal[3]); x.fillStyle = pal[3]; x.beginPath(); x.arc(0, 0, 100, 0, TAU); x.fill(); petal(8, 14, 82, 36, pal[1]); dots(48, 372, 6, pal[2]); dots(1, 0, 20, pal[2]);
  });
  function rangoli(i, r = 2.2, dz = 0) {
    const e = mesh(new T.CircleGeometry(r, 48), mat('#fff', { map: rangoliT, transparent: true, alphaTest: .05, roughness: 1, polygonOffset: true, polygonOffsetFactor: -2 }), place(i, 0, dz), 0, .05); e.rotation.x = -Math.PI / 2; e.castShadow = false;
  }
  // Clay lamps along the road edge
  const diyaG = turned([[0, .05], [.02, .12], [.1, .2], [.13, .2], [.1, .16], [.07, .02]], 16, a => 1 + .28 * Math.pow(Math.max(0, Math.cos(a)), 8), 12);
  const flameG = turned([[0, .01], [.05, .04], [.12, .03], [.22, .002]], 8, null, 8), flameM = new T.MeshBasicMaterial({ color: '#ffe38a', toneMapped: false, fog: false });
  function diyas(i, from, to, step) {
    const g = place(i, 0, 0), s = []; g.position.x = 0;
    for (let z = from; z >= to; z -= step) for (const k of [-1, 1]) s.push([roadX(-i * STEP + z) + k * 1.5, .03, z, 1, 0]);
    many(diyaG, clay, s, g); many(flameG, flameM, s.map(p => [p[0], .13, p[2]]), g).castShadow = false;
    const m = new T.PointsMaterial({ map: dot, color: '#ff9a35', size: 1.1, transparent: true, blending: T.AdditiveBlending, depthWrite: false }), b = new T.BufferGeometry();
    b.setAttribute('position', new T.Float32BufferAttribute(s.flatMap(p => [p[0], .24, p[2]]), 3)); const e = new T.Points(b, m); e.frustumCulled = false; g.add(e); flick.push(m);
  }
  const flick = [];

  // Opening: a flower gate under the moon
  {
    const g = place(0, 0, -5);
    for (const s of [-1, 1]) {
      const p = turned([[0, .42], [.25, .42], [.35, .24], [2.9, .2], [3.1, .34], [3.3, .36]], 20, a => 1 + .06 * Math.cos(a * 10)); mesh(p, mat('#b8324a', { roughness: .5 }), g, s * 2.35);
      mesh(cyl(.27, .27, .12), gold, g, s * 2.35, .42); mesh(turned([[3.3, .3], [3.5, .34], [3.75, .2], [3.9, .05], [4.1, .02]], 20), gold, g, s * 2.35);
      const w = []; for (let i = 0; i < 46; i++) w.push([s * 2.35 + Math.cos(i * .62) * .3, .6 + i * .052, Math.sin(i * .62) * .3]); flowers(g, w, .085);
    }
    const arch = new T.CatmullRomCurve3([V(-2.35, 3.3, 0), V(-1.6, 3.75, 0), V(-.8, 3.95, 0), V(0, 4.5, 0), V(.8, 3.95, 0), V(1.6, 3.75, 0), V(2.35, 3.3, 0)]);
    mesh(new T.TubeGeometry(arch, 50, .12, 10), gold, g);
    flowers(g, arch.getPoints(38).map(p => [p.x, p.y + .14, p.z]), .15);
    const d = []; for (let i = 1; i < 12; i++) { const p = arch.getPoint(i / 12); for (let j = 1; j < 3 + Math.abs(i - 6) % 6; j++) d.push([p.x, p.y - j * .17, .05]); } flowers(g, d, .085);
    rangoli(0, 1.9); diyas(0, 5, -20, 1.7);
  }

  // 1: the birthday chat
  const flying = [];
  {
    const shape = (w, h, r) => { const s = new T.Shape(), a = w / 2, b = h / 2; s.moveTo(-a + r, -b); s.lineTo(a - r, -b); s.quadraticCurveTo(a, -b, a, -b + r); s.lineTo(a, b - r); s.quadraticCurveTo(a, b, a - r, b); s.lineTo(-a + r, b); s.quadraticCurveTo(-a, b, -a, b - r); s.lineTo(-a, -b + r); s.quadraticCurveTo(-a, -b, -a + r, -b); return s; };
    const g = place(1, 0, -6.5);
    for (const s of [-1, 1]) {
      const p = new T.Group(); p.position.set(s * 2.35, 2.45, 0); p.rotation.y = -s * .42; g.add(p);
      mesh(new T.ExtrudeGeometry(shape(2, 4, .32), { depth: .16, bevelEnabled: true, bevelSize: .05, bevelThickness: .05, bevelSegments: 4 }), mat('#20242c', { metalness: .8, roughness: .25 }), p);
      const t = tex(512, 1024, (x, W, H) => {
        const b = x.createLinearGradient(0, 0, 0, H); b.addColorStop(0, '#fff1e6'); b.addColorStop(1, '#ffd3dc'); x.fillStyle = b; x.fillRect(0, 0, W, H);
        x.fillStyle = '#b3123f'; x.fillRect(0, 0, W, 150); x.fillStyle = '#fff'; x.font = '700 58px Mukta, sans-serif'; x.fillText(s < 0 ? 'Gugu' : 'Santosh', 140, 100); x.beginPath(); x.arc(78, 80, 38, 0, TAU); x.fill();
        x.fillStyle = '#8b5a68'; x.font = '600 38px Mukta, sans-serif'; x.textAlign = 'center'; x.fillText('31 May 2024', W / 2, 215);
        [[1, 250, 300, 90], [0, 365, 250, 90], [1, 480, 360, 130], [0, 635, 330, 90], [1, 750, 210, 90], [0, 865, 280, 90]].forEach(([mine, y, w, h]) => {
          mine = s < 0 ? mine : !mine; x.fillStyle = mine ? '#e3164f' : '#fff'; const X = mine ? W - w - 28 : 28;
          x.beginPath(); x.moveTo(X + 34, y); x.arcTo(X + w, y, X + w, y + h, 34); x.arcTo(X + w, y + h, X, y + h, 34); x.arcTo(X, y + h, X, y, 34); x.arcTo(X, y, X + w, y, 34); x.fill();
          x.fillStyle = mine ? 'rgba(255,255,255,.8)' : '#e3a5b4'; for (let q = 0; q < h / 45 - 1; q++) x.fillRect(X + 36, y + 38 + q * 40, (w - 72) * (q ? .6 : 1), 14);
        });
      });
      const sc = mesh(new T.PlaneGeometry(1.84, 3.8), new T.MeshBasicMaterial({ map: t }), p, 0, 0, .225); sc.castShadow = false;
      mesh(cyl(.03, .03, .05), dark, p, 0, 1.78, .22).rotation.x = Math.PI / 2;
    }
    for (let i = 0; i < 8; i++) { const h = mesh(heartG, heartM, g); h.scale.setScalar(.17); flying.push(h); }
    // Birthday cake
    const c = place(1, 0, -4.3); mesh(cyl(.75, .6, .1, 32), gold, c, 0, .72); mesh(cyl(.09, .28, .7), gold, c, 0, .35);
    mesh(cyl(.6, .6, .42, 40), mat('#7b3a26', { roughness: .4 }), c, 0, .98); mesh(cyl(.42, .42, .36, 40), mat('#ffb0c3', { roughness: .4 }), c, 0, 1.37);
    const cream = []; for (let i = 0; i < 22; i++) cream.push([Math.cos(i / 22 * TAU) * .56, 1.2, Math.sin(i / 22 * TAU) * .56, .075]); for (let i = 0; i < 16; i++) cream.push([Math.cos(i / 16 * TAU) * .38, 1.56, Math.sin(i / 16 * TAU) * .38, .06]);
    many(marigold, mat('#fff6ea', { roughness: .4 }), cream, c);
    for (let i = 0; i < 5; i++) { const a = i / 5 * TAU, x = Math.cos(a) * .22, z = Math.sin(a) * .22; mesh(cyl(.022, .022, .26, 8), i % 2 ? white : red, c, x, 1.68, z); mesh(flameG, flameM, c, x, 1.81, z).scale.setScalar(.6); glow(c, x, 1.88, z, .45); }
  }

  // Charminar
  const stone = mat('#e6c795', { roughness: .85 }), stoneD = mat('#c79d68', { roughness: .9 });
  function charminar(g, sc) {
    const c = new T.Group(); c.scale.setScalar(sc); g.add(c);
    const wall = (w, h, aw, ah, d) => { const s = new T.Shape(); s.moveTo(-w / 2, 0); s.lineTo(-aw, 0); s.lineTo(-aw, ah * .55); s.quadraticCurveTo(-aw, ah * .85, 0, ah); s.quadraticCurveTo(aw, ah * .85, aw, ah * .55); s.lineTo(aw, 0); s.lineTo(w / 2, 0); s.lineTo(w / 2, h); s.lineTo(-w / 2, h); return new T.ExtrudeGeometry(s, { depth: d, bevelEnabled: false, curveSegments: 14 }); };
    for (let i = 0; i < 4; i++) {
      const f = new T.Group(); f.rotation.y = i * Math.PI / 2; c.add(f);
      mesh(wall(3, 2.7, .82, 2.15, .35), stone, f, 0, 0, 1.15); mesh(box(3.2, .16, .3), stoneD, f, 0, 2.75, 1.42); mesh(box(3, .1, .2), stoneD, f, 0, 3.5, 1.4);
      for (let k = 0; k < 7; k++) mesh(wall(.42, .7, .13, .52, .12), stone, f, -1.26 + k * .42, 2.83, 1.32);
      for (let k = 0; k < 11; k++) mesh(box(.14, .24, .08), stone, f, -1.25 + k * .25, 3.67, 1.4);
      const m = new T.Group(); m.position.set(1.42, 0, 1.42); f.add(m);
      mesh(turned([[0, .34], [.2, .32], [2.7, .27], [4, .23], [5.2, .19]], 16, a => 1 + .05 * Math.cos(a * 8)), stone, m);
      for (const [y, r] of [[1.4, .37], [2.75, .42], [3.6, .38], [4.45, .35]]) { mesh(cyl(r, r * .75, .14, 20), stoneD, m, 0, y); mesh(new T.TorusGeometry(r * .97, .025, 6, 24), stone, m, 0, y + .17).rotation.x = Math.PI / 2; }
      mesh(turned([[5.15, .2], [5.3, .3], [5.5, .3], [5.75, .16], [5.95, .03], [6.25, .015]], 20, a => 1 + .05 * Math.cos(a * 12)), stone, m); mesh(ball(.05), gold, m, 0, 6.25);
    }
    mesh(box(2.6, .1, 2.6), stoneD, c, 0, 3.4); mesh(box(2.3, .6, 2.3), mat('#5d4330'), c, 0, 3.05); return c;
  }
  // 2: Hyderabad on his side, an Odisha village on hers
  {
    const g = place(2, -3.35, -9.5); g.rotation.y = .3; charminar(g, .82); board(g, [['HYDERABAD']], 1.7, .42, '#0c6b4a', '#ffffff', .9, .95, 2.4, '#ffffff'); mesh(cyl(.04, .04, .8), steel, g, .9, .4, 2.4);
    const h = place(2, 3.3, -7.5); h.rotation.y = -.42;
    const mud = mat('#fff', { map: tex(512, 256, (x, w, hh) => {
      x.fillStyle = '#b5633b'; x.fillRect(0, 0, w, hh); for (let i = 0; i < 900; i++) { x.fillStyle = `rgba(${rnd() < .5 ? '80,30,10' : '255,200,150'},.07)`; x.fillRect(rnd() * w, rnd() * hh, 9, 4); }
      x.fillStyle = x.strokeStyle = '#fff4e2'; x.lineWidth = 5; // jhoti, the white rice-paste patterns of Odisha
      for (let i = 0; i < 9; i++) { const X = 30 + i * 57; x.beginPath(); x.moveTo(X - 22, hh - 14); x.lineTo(X, hh - 50); x.lineTo(X + 22, hh - 14); x.stroke(); for (let k = 0; k < 5; k++) { x.beginPath(); x.arc(X + Math.cos(k / 5 * TAU) * 11, 26 + Math.sin(k / 5 * TAU) * 11, 5, 0, TAU); x.fill(); } }
      x.fillRect(0, hh - 8, w, 5); x.fillRect(0, hh - 60, w, 4);
    }) });
    mesh(box(3, .22, 2.8), clay, h, 0, .11); mesh(box(2.6, 1.5, 2.1), mud, h, 0, .95);
    const thatch = mat('#c69a4e', { roughness: 1 }); mesh(turned([[1.55, 1.8], [1.68, 1.78], [2.3, 1.1], [3, .2], [3.08, .02]], 40, (a) => (1 + .02 * Math.sin(a * 40)) * (.92 + .1 * Math.pow(Math.sin(a * 2), 2))), thatch, h);
    mesh(box(.62, 1.15, .06), wood, h, 0, .78, 1.07); mesh(box(.4, .4, .06), wood, h, .85, 1.05, 1.07); mesh(box(.4, .4, .06), wood, h, -.85, 1.05, 1.07);
    flowers(h, toran(-.4, .4, 1.5, 1.14, 4, 1), .055);
    mesh(box(.4, .55, .4), white, h, -1.1, .27, 2); mesh(new T.IcosahedronGeometry(.27, 2), mat('#3f7a35', { flatShading: true }), h, -1.1, .75, 2);
    board(h, [['ODISHA']], 1.3, .42, '#0c6b4a', '#ffffff', .75, .95, 2.1, '#ffffff'); mesh(cyl(.04, .04, .8), steel, h, .75, .4, 2.1);
  }

  // The bus
  function makeBus(color, label) {
    const g = new T.Group(), body = mat(color, { roughness: .25, metalness: .2 });
    const s = new T.Shape(); s.moveTo(-3, .5); s.lineTo(3, .5); s.quadraticCurveTo(3.12, 1.4, 2.95, 2.3); s.quadraticCurveTo(2.9, 2.75, 2.45, 2.8); s.lineTo(-2.7, 2.8); s.quadraticCurveTo(-3.05, 2.8, -3.05, 2.4); s.lineTo(-3, .5);
    const e = new T.ExtrudeGeometry(s, { depth: 1.8, bevelEnabled: true, bevelSize: .1, bevelThickness: .1, bevelSegments: 5, curveSegments: 10 }); e.translate(0, 0, -.9); e.rotateY(-Math.PI / 2);
    mesh(e, body, g); // the front looks to +z
    for (const k of [-1, 1]) {
      mesh(box(.03, .72, 5.1), glass, g, k * 1.005, 2.05, -.1); mesh(box(.035, .16, 6), white, g, k * 1.005, 1.42, 0); mesh(box(.035, .08, 6), gold, g, k * 1.006, 1.22, 0);
      for (let i = 0; i < 6; i++) mesh(box(.05, .72, .07), body, g, k * 1.006, 2.05, -2.2 + i * .9);
      const lamp = mesh(cyl(.14, .14, .08, 20), lit, g, k * .7, .92, 3.13); lamp.rotation.x = Math.PI / 2; glow(g, k * .7, .92, 3.3, .8, '#ffdf9a');
      mesh(box(.06, .34, .16), dark, g, k * 1.22, 2.1, 3.05); mesh(box(.2, .04, .04), dark, g, k * 1.1, 2.3, 3);
    }
    const w = mesh(box(1.72, .85, .05), glass, g, 0, 1.92, 3.08); w.rotation.x = -.13; mesh(box(1.7, .22, .12), steel, g, 0, .6, 3.1);
    for (let i = 0; i < 4; i++) mesh(box(.9, .035, .05), steel, g, 0, .85 + i * .08, 3.14);
    board(g, [[label]], 1.6, .34, '#1b1208', '#ffb52e', 0, 2.56, 3.02); flowers(g, toran(-.85, .85, 1.5, 3.2, 6, 1), .065);
    g.wheels = []; for (const z of [-1.9, 1.95]) for (const k of [-1, 1]) { const q = new T.Group(); q.position.set(k * .92, .45, z); g.add(q); g.wheels.push(q); mesh(cyl(.45, .45, .28, 26), dark, q).rotation.z = Math.PI / 2; mesh(cyl(.2, .2, .3, 8), steel, q).rotation.z = Math.PI / 2; }
    mesh(box(1.5, .06, 3.6), steel, g, 0, 2.98, -.5);
    [['#8c2f39', -.3, -1.6], ['#2f6690', .3, -.7], ['#c9883b', -.25, .1]].forEach(([c, x, z]) => mesh(box(.75, .34, .62), mat(c), g, x, 3.18, z));
    return g;
  }
  function milestone(i, x, dz) {
    const g = place(i, x, dz), s = new T.Shape(); s.moveTo(-.5, 0); s.lineTo(.5, 0); s.lineTo(.5, .95); s.absarc(0, .95, .5, 0, Math.PI); s.lineTo(-.5, 0);
    const e = new T.ExtrudeGeometry(s, { depth: .28, bevelEnabled: true, bevelSize: .03, bevelThickness: .03 });
    mesh(e, mat('#f2c21c'), g); mesh(box(1.08, .9, .3), white, g, 0, .46, .15);
    board(g, [['ବାରିପଦା', 700, 'Nirmala UI, Noto Sans Oriya, sans-serif'], ['BARIPADA']], .98, .66, '#f6eee2', '#1c1418', 0, .56, .29); g.rotation.y = x < 0 ? .3 : -.3; return g;
  }
  const buses = [[3, 3.35, '#c2283a'], [4, 3.6, '#1d7a72'], [5, 3.6, '#d9731a']].map(([i, x, c]) => { const p = place(i, x, 0), b = makeBus(c, 'BARIPADA'); b.rotation.y = -.16; p.add(b); return { p, b, i }; });
  milestone(3, -2.5, -2.4);
  { // A tea stall
    const g = place(3, -3.9, -8); g.rotation.y = .4; mesh(box(2.3, .95, 1), mat('#2c7f86'), g, 0, .48); mesh(box(2.5, .08, 1.2), wood, g, 0, 1);
    for (const x of [-1.1, 1.1]) for (const z of [-.5, .5]) mesh(cyl(.04, .04, 2.6), wood, g, x, 1.3, z);
    for (let i = 0; i < 8; i++) { const r = mesh(box(.33, .05, 1.9), i % 2 ? white : red, g, -1.155 + i * .33, 2.6, .15); r.rotation.x = .22; }
    mesh(turned([[0, .16], [.16, .24], [.3, .16], [.36, .05]], 18), steel, g, -.5, 1.05); for (let i = 0; i < 4; i++) mesh(cyl(.06, .045, .13), clay, g, .1 + i * .2, 1.1, .2);
    board(g, [['CHAI']], 1.2, .4, '#f2c21c', '#8c1630', 0, 2.2, .65); glow(g, 0, 2, 0, 1.6);
  }

  // The railway
  for (const z of TRACKS) {
    const g = new T.Group(); g.position.z = z; scene.add(g); places.push({ g, i: z === TRACKS[0] ? 4 : 5 });
    const s = []; for (let x = -44; x < 44; x += .75) s.push([x, .06, 0]);
    const bed = mesh(box(100, .1, 2.6), mat('#8d8178', { roughness: 1 }), g, 0, 0); bed.castShadow = false;
    many(box(.28, .1, 2.1), wood, s, g); for (const k of [-.72, .72]) mesh(box(100, .12, .08), steel, g, 0, .17, k);
  }
  const train = new T.Group(); scene.add(train);
  {
    const blue = mat('#1c4f9c', { roughness: .3, metalness: .25 }), cr = mat('#e9dfc8', { roughness: .4 }), roof = mat('#9aa0a6', { metalness: .5, roughness: .4 });
    const car = (x, len, loco) => {
      const g = new T.Group(); g.position.x = x; train.add(g); const m = loco ? mat('#c23a20', { roughness: .28, metalness: .25 }) : blue;
      const s = new T.Shape(); s.moveTo(-.95, .75); s.lineTo(.95, .75); s.lineTo(.98, 2.7); s.quadraticCurveTo(.9, 3.25, 0, 3.3); s.quadraticCurveTo(-.9, 3.25, -.98, 2.7); s.lineTo(-.95, .75);
      const e = new T.ExtrudeGeometry(s, { depth: len, bevelEnabled: true, bevelSize: .04, bevelThickness: .08, curveSegments: 10 }); e.rotateY(Math.PI / 2); e.translate(-len / 2, 0, 0); mesh(e, m, g);
      mesh(box(len, .08, 1.2), roof, g, 0, 3.3); mesh(box(len * .96, .5, 1.6), dark, g, 0, .5);
      for (const k of [-1, 1]) {
        mesh(box(len, .16, .03), cr, g, 0, 1.45, k * 1.0); if (loco) mesh(box(len, .3, .03), cr, g, 0, 1.75, k * 1.0);
        const n = loco ? 3 : 8; for (let i = 0; i < n; i++) mesh(box(loco ? .8 : .5, .55, .04), loco ? glass : i % 3 ? glass : lit, g, (i - (n - 1) / 2) * (len / (n + .4)), 2.35, k * 1.02);
      }
      for (const q of [-1, 1]) for (const k of [-.45, .45]) for (const z of [-.72, .72]) { const w = mesh(cyl(.33, .33, .12, 20), steel, g, q * len * .32 + k, .5, z); w.rotation.x = Math.PI / 2; }
      if (loco) { mesh(box(.05, .75, 1.5), glass, g, len / 2 + .1, 2.4); for (const k of [-.5, .5]) { const l = mesh(cyl(.13, .13, .08), lit, g, len / 2 + .12, 1.5, k); l.rotation.z = Math.PI / 2; } glow(g, len / 2 + .3, 1.5, 0, 2.2, '#ffe6a8'); }
    };
    car(-3.2, 6, true); for (let i = 0; i < 4; i++) car(-10.2 - i * 7.5, 7.1, false);
  }
  const stationBoard = (i, l) => { const g = place(i, -3.3, -9.5); g.rotation.y = .28; board(g, l, 2.9, 1.35, '#f7c81e', '#16120c', 0, 1.75, 0, '#16120c'); for (const x of [-1.2, 1.2]) mesh(cyl(.06, .06, 1.4), dark, g, x, .7); };
  stationBoard(4, [['ଓଡ଼ିଶା', 700, 'Nirmala UI, Noto Sans Oriya, sans-serif'], ['ODISHA']]);
  milestone(4, -2.5, -2);

  // 5: Baripada, with an Odia temple on the hill side
  {
    const g = place(5, -3.7, -9), st = mat('#d9a273', { roughness: .85 }), sd = mat('#b97b4e', { roughness: .9 });
    const sq = a => { const c = Math.max(Math.abs(Math.cos(a)), Math.abs(Math.sin(a))); return Math.min(1.24, .9 / c) + (Math.abs(Math.sin(2 * a)) < .35 ? .09 : 0); };
    const tower = (h, r, G, x, z) => {
      const p = []; for (let i = 0; i <= 14; i++) { const k = i / 14; p.push([.6 + h * k, r * (1 - .52 * Math.pow(k, 2.6)) * (i === 14 ? .72 : 1)]); }
      const m = mesh(turned(p, 64, (a, k) => sq(a) * (1 + .025 * Math.sign(Math.sin(k * 90))), 90), st, G, x, 0, z);
      mesh(cyl(r * .3, r * .32, .25), sd, G, x, h + .7, z); mesh(turned([[-.16, .1], [-.1, .8], [0, 1], [.1, .8], [.16, .1]], 48, a => 1 + .07 * Math.cos(a * 24), 10), sd, G, x, h + .95, z).scale.setScalar(r * .62);
      mesh(turned([[0, .1], [.1, .2], [.25, .16], [.35, .05], [.6, .01]], 18), gold, G, x, h + 1.05, z); return m;
    };
    mesh(box(4, .35, 3.6), sd, g, .2, .17, .4); mesh(box(3.6, .3, 3.2), st, g, .2, .48, .4); tower(5, 1.02, g, 0, -.4);
    const j = new T.Group(); j.position.set(.55, 0, 1.25); g.add(j); mesh(box(1.5, 1.2, 1.3), st, j, 0, 1.2);
    for (let i = 0; i < 6; i++) mesh(box(1.7 - i * .24, .12, 1.5 - i * .22), i % 2 ? sd : st, j, 0, 1.86 + i * .15);
    mesh(box(.5, .85, .05), dark, j, 0, 1.05, .66); flowers(j, toran(-.4, .4, 1.62, .72, 4, 1), .06); mesh(turned([[0, .1], [.12, .2], [.3, .04], [.45, .01]], 16), gold, j, 0, 2.7);
    mesh(cyl(.02, .02, 1), steel, g, 0, 7, -.4); const f = new T.Shape(); f.moveTo(0, 0); f.lineTo(.9, .18); f.lineTo(0, .4); mesh(new T.ShapeGeometry(f), mat('#e0301e', { side: T.DoubleSide }), g, 0, 7.05, -.4);
    milestone(5, -2.3, -2.2);
  }

  // 6: 2027 as foil balloons
  const digits = place(6, 0, -10);
  {
    const strokes = { 2: [[[-.6, .65], [-.35, 1.1], [.3, 1.12], [.6, .65], [.35, .1], [-.6, -1.1]], [[-.6, -1.1], [.65, -1.1]]], 0: [[[0, 1.12], [.56, .6], [.56, -.6], [0, -1.12], [-.56, -.6], [-.56, .6], [0, 1.12]]], 7: [[[-.6, 1.1], [.65, 1.1]], [[.65, 1.1], [.15, .1], [-.15, -1.1]]] };
    const foil = [mat('#e8315f', { metalness: .75, roughness: .2, envMapIntensity: 1.6 }), mat('#f3b13a', { metalness: .9, roughness: .18, envMapIntensity: 1.6 })];
    [2, 0, 2, 7].forEach((d, i) => {
      const g = new T.Group(); g.position.x = (i - 1.5) * 2; digits.add(g);
      for (const st of strokes[d]) { const v = st.map(p => V(p[0], p[1], 0)); mesh(new T.TubeGeometry(new T.CatmullRomCurve3(v), 48, .29, 18), foil[i % 2], g); for (const p of [v[0], v[v.length - 1]]) mesh(ball(.29), foil[i % 2], g, p.x, p.y); }
      mesh(cyl(.012, .012, 5, 4), white, g, 0, -3.8);
    });
    rangoli(6, 2.1); diyas(6, 6, -18, 1.6);
    // Paper lanterns
    for (let i = 0; i < 6; i++) { const g = place(6, (i % 2 ? 1 : -1) * (2.6 + i * .25), -3 - i * 2.6), h = 2.6 + (i % 3) * .7; mesh(turned([[0, .16], [.12, .32], [.42, .36], [.65, .2]], 12), new T.MeshBasicMaterial({ color: ['#ff7a3d', '#ff5d78', '#ffc04a'][i % 3] }), g, 0, h); mesh(cyl(.02, .03, h), wood, g, 0, h / 2); glow(g, 0, h + .3, 0, 1.9, '#ff8a4a'); }
  }

  // 7: the wedding mandap
  const fires = [];
  {
    const g = place(7, 0, -1.4), P = [[-2.05, -1.5], [2.05, -1.5], [-2.05, 1.1], [2.05, 1.1]];
    mesh(box(5, .1, 3.6), mat('#8e1230'), g, 0, .0, -.2).castShadow = false;
    for (const [x, z] of P) {
      mesh(turned([[0, .3], [.25, .3], [.35, .17], [1, .15], [1.1, .2], [1.2, .15], [3, .13], [3.2, .26], [3.35, .28]], 22, a => 1 + .05 * Math.cos(a * 11)), gold, g, x, 0, z);
      const w = []; for (let i = 0; i < 46; i++) w.push([x + Math.cos(i * .7) * .2, .4 + i * .06, z + Math.sin(i * .7) * .2]); flowers(g, w, .08);
      const b = place(7, x * 1.32, -1.4 + z); // banana plants
      for (let k = 0; k < 6; k++) { const a = k / 6 * TAU, q = new T.Group(); q.rotation.y = a; b.add(q); const l = cloth([[0, .9, 0], [0, 1.6, .15], [0, 2, .5], [0, 1.75, .95]], .3, mat('#5f9a3a', { side: T.DoubleSide, roughness: .5 }), q); l.castShadow = true; }
      mesh(cyl(.07, .11, 1.1), mat('#9db45a'), b, 0, .55);
    }
    const roofM = mat('#c01030', { roughness: .5, side: T.DoubleSide });
    mesh(box(4.7, .22, 3.1), gold, g, 0, 3.42, -.2); mesh(turned([[3.5, 1.7], [3.75, 1.62], [4.3, 1.15], [4.9, .5], [5.2, .14], [5.3, .1]], 48, a => 1.05 * Math.min(1.3, 1 / Math.max(Math.abs(Math.cos(a)), Math.abs(Math.sin(a)))) * (1 + .025 * Math.cos(a * 24))), roofM, g, 0, 0, -.2).scale.set(1.28, 1, .85);
    mesh(turned([[5.2, .12], [5.35, .24], [5.55, .16], [5.7, .06], [6, .01]], 20), gold, g, 0, 0, -.2);
    const f = toran(-2.05, 2.05, 3.3, 1.42, 16, 2); for (const s of [-1, 1]) f.push(...line([s * 2.05, 3.2, 1.45], [s * .25, 3.25, 1.45], .55, 14)); flowers(g, f, .09);
    for (const s of [-1, 1]) cloth([[s * 1.85, 3.3, 1.2], [s * 1.7, 2.4, 1.28], [s * 1.95, 1.5, 1.2], [s * 1.88, .3, 1.25]], .5, roofM, g);
    board(g, [['Abhilipsa weds Santosh', 400, '"Rozha One", Georgia, serif']], 3.4, .5, '#7a0c28', '#ffd36b', 0, 3.78, 1.62, '#e9a92c');
    const back = []; for (let i = 0; i < 15; i++) for (let k = 0; k < 14; k++) back.push([-1.9 + i * .27, 3.2 - k * .2, -1.55]); flowers(g, back, .1);
    // Holy fire
    for (const s of [-1, 1]) {
      const h = place(7, s * 1.45, 1.2); mesh(box(.62, .14, .62), clay, h, 0, .07); mesh(box(.5, .14, .5), clay, h, 0, .2); mesh(box(.36, .1, .36), dark, h, 0, .28);
      if (s < 0) { for (let i = 0; i < 3; i++) { const q = mesh(turned([[0, .12], [.14, .15], [.4, .07], [.65, .005]], 10), new T.MeshBasicMaterial({ color: ['#ff6a1a', '#ff9a2a', '#ffd86b'][i], transparent: true, opacity: .85 }), h, (i - 1) * .06, .3, 0); q.scale.setScalar(1.1 - i * .25); q.castShadow = false; fires.push(q); } glow(h, 0, .55, .1, 2.4, '#ff7a22'); }
      else { mesh(turned([[.3, .1], [.4, .22], [.6, .2], [.7, .1], [.78, .14]], 20), gold, h); mesh(ball(.13), mat('#7a9a3a'), h, 0, .86); }
    }
    rangoli(7, 1.75, .3); diyas(7, 7, 2, 1.1); diyas(7, -5, -14, 1.5);
  }

  // 8: their home, with Charminar beyond
  {
    const c = place(8, -7.5, -27); charminar(c, 1.7);
    const g = place(8, 0, -10.5), w = mat('#f4dcb8', { roughness: .8 }), w2 = mat('#d9694a', { roughness: .7 });
    mesh(box(5, .3, 4), stoneD, g, 0, .15); mesh(box(4.4, 2.1, 3), w, g, 0, 1.3, -.2); mesh(box(4.8, .16, 3.5), w2, g, 0, 2.42, 0); mesh(box(3.4, 1.7, 2.5), w, g, 0, 3.3, -.4); mesh(box(3.9, .16, 3), w2, g, 0, 4.2, -.4);
    for (let i = 0; i < 15; i++) mesh(cyl(.04, .04, .45), white, g, -2.2 + i * .315, 2.75, 1.6); mesh(box(4.6, .07, .12), w2, g, 0, 3, 1.6);
    for (const x of [-2.15, 2.15]) mesh(turned([[0, .16], [.2, .16], [.3, .1], [1.7, .09], [1.9, .15], [2.1, .16]], 16), white, g, x, .28, 1.55);
    mesh(box(1.05, 1.7, .08), wood, g, 0, 1.13, 1.33); mesh(box(.04, 1.6, .1), gold, g, 0, 1.13, 1.34); for (const x of [-.12, .12]) mesh(ball(.04), gold, g, x, 1.1, 1.42);
    for (const [x, y, z] of [[-1.45, 1.4, 1.31], [1.45, 1.4, 1.31], [-1, 3.35, .86], [1, 3.35, .86]]) { mesh(box(.8, .85, .05), wood, g, x, y, z); mesh(box(.66, .7, .07), lit, g, x, y, z); mesh(box(.05, .7, .09), wood, g, x, y, z); glow(g, x, y, z + .2, 1.6, '#ffb45a'); }
    board(g, [['Gugu & Santosh', 400, '"Rozha One", Georgia, serif']], 2.3, .4, '#7a0c28', '#ffd36b', 0, 2.42, 1.85, '#e9a92c');
    flowers(g, [...toran(-.6, .6, 2.05, 1.48, 6, 2), ...line([-2.4, 2.35, 1.82], [0, 2.2, 1.85], .22, 14), ...line([0, 2.2, 1.85], [2.4, 2.35, 1.82], .22, 14)], .08);
    const bulbs = []; for (const s of [-1, 1]) bulbs.push(...line([s * 1.95, 4.3, 1.1], [0, 4.1, 1.15], .35, 12)); many(ball(.045, 8), lit, bulbs.map(p => [...p, 1]), g);
    for (const x of [-2.9, 2.9]) { mesh(turned([[0, .22], [.4, .32], [.5, .34]], 16), clay, g, x, 0, 1.9); mesh(new T.IcosahedronGeometry(.45, 2), mat('#4d8a3b', { flatShading: true }), g, x, .85, 1.9); }
    diyas(8, 6, -7, 1.5); rangoli(8, 1.1, -6.2);
  }

  // ---------- The two of them ----------
  const skin = [mat('#b9764f', { roughness: .55 }), mat('#cf9068', { roughness: .55 })], hair = mat('#140c0e', { roughness: .38 });
  const kurta = mat('#1d4f8f', { roughness: .65 }), saree = mat('#0d8a80', { roughness: .42 }), blouse = mat('#d6275c', { roughness: .45 });
  const border = mat('#fff', { side: T.DoubleSide, roughness: .4, map: tex(128, 128, (x) => { x.fillStyle = '#fff'; x.fillRect(0, 0, 128, 128); x.fillStyle = '#e8b13a'; x.fillRect(0, 0, 18, 128); x.fillRect(110, 0, 18, 128); for (let i = 0; i < 3; i++) for (let j = 0; j < 4; j++) { x.beginPath(); x.arc(38 + i * 26, 16 + j * 32, 4, 0, TAU); x.fill(); } }) });
  function person(her) {
    const g = new T.Group(), b = new T.Group(), sk = skin[her ? 1 : 0]; g.add(b); scene.add(g);
    const add = (geo, m, x, y, z, p = b) => mesh(geo, m, p, x, y, z), legs = [];
    for (const s of [-1, 1]) {
      const l = new T.Group(); l.position.set(s * .1, her ? .5 : .92, 0); b.add(l); legs.push(l);
      if (her) add(ball(.07, 14), sk, 0, -.45, -.04, l).scale.set(.8, .55, 1.6);
      else { add(turned([[-.86, .075], [-.4, .09], [0, .12]], 14), mat('#efe6d6'), 0, 0, 0, l); add(ball(.085, 16), wood, 0, -.87, -.05, l).scale.set(.85, .6, 1.7); }
    }
    let top;
    if (her) {
      top = add(turned([[.04, .37], [.3, .33], [.7, .27], [.95, .235], [1.08, .18], [1.13, .165]], 60, (a, k) => 1 + (1 - k) * .055 * Math.sin(a * 15), 20), saree); top.scale.z = .84;
      add(turned([[.035, .375], [.08, .372], [.14, .362]], 60, a => 1.012 + .055 * Math.sin(a * 15), 4), gold).scale.z = .84;
      add(turned([[1.08, .17], [1.2, .175], [1.36, .205], [1.48, .195], [1.56, .12], [1.6, .07]], 28), blouse).scale.z = .72;
      cloth([[.17, 1.02, -.19], [.03, 1.22, -.2], [-.12, 1.42, -.165], [-.17, 1.575, 0], [-.15, 1.4, .17], [-.12, 1, .235], [-.11, .55, .3]], .23, border, b);
      add(new T.TorusGeometry(.1, .014, 8, 28), gold, 0, 1.55, -.03).rotation.x = 1.25;
    } else {
      top = add(turned([[.55, .27], [.8, .25], [1.05, .215], [1.3, .235], [1.45, .245], [1.55, .17], [1.62, .075]], 32), kurta); top.scale.z = .72;
      add(box(.035, .42, .02), gold, 0, 1.34, -.168); add(cyl(.082, .09, .07, 18), kurta, 0, 1.62, 0);
      add(turned([[.545, .272], [.58, .27], [.61, .268]], 32, null, 3), gold).scale.z = .72;
    }
    add(cyl(.062, .068, .16), sk, 0, 1.66, 0);
    const H = new T.Group(); H.position.y = 1.87; b.add(H);
    const hd = (geo, m, x, y, z) => add(geo, m, x, y, z, H);
    hd(turned([[-.215, .02], [-.19, .085], [-.1, .152], [.02, .178], [.12, .165], [.2, .1], [.225, .01]], 32), sk).scale.z = 1.08;
    const cap = hd(new T.SphereGeometry(.2, 32, 20, 0, TAU, 0, 1.72), hair, 0, .035, .012); cap.rotation.x = .62; cap.scale.set(1, 1.05, 1.08);
    for (const s of [-1, 1]) {
      hd(ball(.032, 12), sk, s * .178, -.01, .01).scale.set(.5, 1.2, .8);
      hd(ball(.031, 14), white, s * .066, .008, -.163).scale.set(1.15, .72, .5); hd(ball(.018, 12), dark, s * .064, .008, -.177).scale.set(1, 1.05, .5);
      const br = hd(new T.TorusGeometry(.045, .007, 6, 12, 1.7), hair, s * .068, .022, -.172); br.rotation.z = .72;
      if (her) { hd(ball(.018, 10), gold, s * .186, -.065, 0); hd(ball(.012, 8), gold, s * .186, -.1, 0); }
    }
    hd(ball(.024, 12), sk, 0, -.035, -.188).scale.set(.85, 1.25, .8);
    const lips = mat(her ? '#b5273f' : '#8c4238'), sm = hd(new T.TorusGeometry(.05, .0095, 8, 18, 2.2), lips, 0, -.062, -.166); sm.rotation.z = Math.PI + .47;
    const wed = new T.Group(); b.add(wed);
    if (her) {
      // Her glasses: two rims, a gold bridge and arms back to the ears
      const rim = mat('#4a2418', { metalness: .5, roughness: .25 });
      for (const k of [-1, 1]) {
        const g1 = hd(new T.TorusGeometry(.056, .0075, 10, 32), rim, k * .068, -.002, -.196); g1.scale.set(1.08, .94, 1); g1.rotation.y = k * .16;
        const arm = hd(cyl(.0055, .0055, .19, 8), gold, k * .158, .012, -.1); arm.rotation.set(Math.PI / 2, 0, k * -.3);
      }
      hd(cyl(.0055, .0055, .03, 8), gold, 0, .012, -.203).rotation.z = Math.PI / 2;
      hd(ball(.013, 10), red, 0, .066, -.181); hd(ball(.09), hair, 0, -.02, .215); // bindi and bun with jasmine
      many(marigold, white, Array.from({ length: 16 }, (_, i) => [Math.cos(i / 16 * TAU) * .095, -.02 + Math.sin(i / 16 * TAU) * .095, .2, .026]), H);
      const br = add(turned([[.95, .012], [1.05, .035], [1.35, .05], [1.7, .055]], 12, (a, k) => 1 + .16 * Math.sin(k * 45), 40), hair, .02, .05, .235); br.rotation.x = -.02;
      const veil = cloth([[0, 2.14, -.06], [0, 2.13, .12], [0, 1.95, .29], [0, 1.5, .32], [0, .85, .36]], .5, border, wed); veil.position.y = 0;
    } else {
      hd(ball(.075, 16), hair, .05, .175, -.105).scale.set(1.7, .6, 1); cloth([[.17, .75, -.24], [.17, 1.3, -.2], [.17, 1.585, 0], [.17, 1.3, .2], [.17, .7, .24]], .13, mat('#c01030', { side: T.DoubleSide }), wed);
      add(new T.TorusGeometry(.105, .008, 6, 40, 3.6), lips, 0, -9);
    }
    // Wedding crown and flower garland
    const crown = add(turned(her ? [[0, .13], [.06, .15], [.14, .1], [.2, .02]] : [[0, .175], [.08, .19], [.2, .13], [.34, .06], [.44, .01]], 28, a => 1 + .07 * Math.cos(a * 14)), gold, 0, her ? 2.05 : 2.02, -.02, wed); crown.rotation.x = .05;
    add(ball(.03), mat('#fff'), 0, her ? 2.27 : 2.48, -.02, wed);
    flowers(wed, Array.from({ length: 34 }, (_, i) => { const a = i / 34 * TAU, f = Math.max(0, Math.sin(a)); return [Math.cos(a) * (.15 - f * .02), 1.57 - f * .52, -Math.sin(a) * .15 - f * .075]; }), .042);
    if (!her) flowers(wed, Array.from({ length: 40 }, (_, i) => { const a = i * .9, k = i / 40; return [Math.cos(a) * .185 * (1 - k * .8), 2.05 + k * .36, -.02 + Math.sin(a) * .185 * (1 - k * .8)]; }), .022);
    else flowers(wed, Array.from({ length: 18 }, (_, i) => [Math.cos(i / 18 * TAU) * .16, 2.07, -.02 + Math.sin(i / 18 * TAU) * .16]), .024);
    // Arms
    const arms = [-1, 1].map(s => {
      const a = new T.Group(); a.position.set(s * (her ? .195 : .235), 1.49, 0); b.add(a);
      add(ball(her ? .068 : .08, 16), her ? blouse : kurta, 0, 0, 0, a);
      if (her) { add(turned([[-.17, .055], [0, .066]], 14, null, 4), blouse, 0, 0, 0, a); add(turned([[-.56, .032], [-.3, .044], [-.1, .05]], 14, null, 8), sk, 0, 0, 0, a); for (let i = 0; i < 4; i++) add(new T.TorusGeometry(.04, .008, 6, 18), i % 2 ? red : gold, 0, -.46 - i * .02, 0, a).rotation.x = Math.PI / 2; }
      else { add(turned([[-.52, .052], [-.3, .06], [0, .077]], 14, null, 8), kurta, 0, 0, 0, a); }
      add(ball(.045, 14), sk, 0, -.59, 0, a).scale.set(.75, 1.25, 1); return { a, s };
    });
    bake(H); bake(wed); legs.forEach(l => bake(l)); arms.forEach(a => bake(a.a)); bake(b, [H, wed, ...legs, ...arms.map(a => a.a)]);
    return { g, b, H, legs, arms, wed };
  }
  const him = person(false), she = person(true), pairHeart = mesh(heartG, heartM, scene); pairHeart.castShadow = false;

  for (const b of buses) { b.b.wheels.forEach(q => bake(q)); bake(b.b, b.b.wheels); }
  digits.children.forEach(g => bake(g)); bake(train);
  for (const p of places) if (p.g !== digits && !buses.some(b => b.p === p.g)) bake(p.g, [...flying, ...fires]);

  // ---------- Petals and fireworks ----------
  const PN = 90, pg = new T.CircleGeometry(.075, 7); pg.scale(1, 1.5, 1);
  const petals = new T.InstancedMesh(pg, new T.MeshStandardMaterial({ color: '#fff', side: T.DoubleSide, roughness: .8 }), PN), pd = [];
  for (let i = 0; i < PN; i++) { pd.push([rnd() * 13 - 6.5, rnd() * 9, rnd() * 16, rnd() * 6]); petals.setColorAt(i, new T.Color(['#ff8a00', '#f2476f', '#ffc21f', '#ffd9de'][i % 4]).convertSRGBToLinear()); }
  petals.frustumCulled = false; scene.add(petals); let shower = 0;
  const SP = 130, sparks = ['#ffcf4d', '#ff5f86', '#6fe6d8', '#ffffff', '#ff8f3d', '#b9a2ff'], bursts = Array.from({ length: 10 }, () => {
    const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(new Float32Array(SP * 6), 3));
    const p = new T.LineSegments(g, new T.LineBasicMaterial({ transparent: true, fog: false, depthWrite: false, blending: T.AdditiveBlending, toneMapped: false }));
    const g2 = new T.BufferGeometry(); g2.setAttribute('position', new T.Float32BufferAttribute(new Float32Array(SP * 3), 3));
    const q = new T.Points(g2, new T.PointsMaterial({ map: dot, size: 7 * ratio, sizeAttenuation: false, transparent: true, fog: false, depthWrite: false, blending: T.AdditiveBlending, toneMapped: false }));
    p.frustumCulled = q.frustumCulled = p.visible = false; p.add(q); scene.add(p);
    const l = new T.Sprite(new T.SpriteMaterial({ map: dot, transparent: true, fog: false, depthWrite: false, blending: T.AdditiveBlending, toneMapped: false })); p.add(l);
    return { p, q, l, age: 9, v: Array.from({ length: SP }, () => V(0, 0, 0)) };
  });
  let next = 0;
  function burst() {
    const b = bursts[next++ % bursts.length], c = sparks[Math.random() * 6 | 0]; b.age = 0; b.p.visible = true;
    for (const m of [b.p, b.q, b.l]) m.material.color.set(c);
    b.p.position.set(cam.position.x + (Math.random() - .5) * 15, 11 + Math.random() * 9, cam.position.z - 38);
    const pow = 4.5 + Math.random() * 2; b.v.forEach((v, i) => { const y = 1 - 2 * (i + .5) / SP, a = i * 2.4, r = Math.sqrt(1 - y * y); v.set(Math.cos(a) * r, y, Math.sin(a) * r).multiplyScalar(pow * (.86 + Math.random() * .22)); });
  }

  // ---------- Each frame ----------
  let W = 0, H = 0;
  function size() { W = canvas.clientWidth; H = canvas.clientHeight; gl.setSize(W, H, false); cam.aspect = W / H; cam.fov = W < H ? 53 : 40; onSize(); }
  addEventListener('resize', size); size();
  // How far they turn: 0 looks down the road, 3.14 looks at us
  const turn = [0, 2.35, 2.3, 2.15, 0, 2.75, 0, 2.85, 0];
  const ctop = skyU.top.value, chor = skyU.hor.value, cgr = new T.Color(), cA = new T.Color(), cB = new T.Color();
  const mix = (m, a, b, k) => m.color.copy(cA.set(a).convertSRGBToLinear()).lerp(cB.set(b).convertSRGBToLinear(), k);
  let t = chapterNow(), prev = 0, walk = 0, wait = 0, slow = 0, frames = 0;
  function frame(ms) {
    requestAnimationFrame(frame);
    const raw = (ms - prev) / 1000 || 0, dt = Math.min(.05, raw), now = calm ? 0 : ms / 1000; prev = ms;
    // On a slower phone, draw fewer pixels
    if (++frames > 20 && raw < .3) { slow = slow * .95 + raw * .05; if (slow > .042 && ratio > 1.1) { ratio = Math.max(1, ratio - .35); gl.setPixelRatio(ratio); size(); slow = 0; frames = 0; } }
    const goal = chapterNow(), old = t; t = calm ? goal : t + (goal - t) * (1 - Math.exp(-Math.min(raw, .3) * 6));
    const moved = t - old, speed = Math.min(1, Math.abs(moved) / (dt || 1) * 3); walk += moved * 36;
    const near = 1 - ease(Math.abs(t - Math.round(t)), .1, .34), st = Math.round(t), swing = Math.sin(walk) * .6 * speed;

    const i = Math.min(hours.length - 2, Math.floor(t)), f = ease(t - i, 0, 1), A = hours[i], B = hours[i + 1];
    ctop.lerpColors(A[0], B[0], f); chor.lerpColors(A[1], B[1], f); cgr.lerpColors(A[2], B[2], f);
    scene.fog.color.copy(chor); groundM.color.copy(cgr).convertSRGBToLinear().multiplyScalar(1.5);
    sun.color.lerpColors(A[3], B[3], f); sun.intensity = lerp(A[4], B[4], f);
    const night = Math.max(1 - ease(t, .2, 1.1), ease(t, 5.4, 5.95) * (1 - ease(t, 6.1, 6.7)));
    skyU.night.value = night; starM.opacity = night; cloudM.opacity = .75 * (1 - night); gl.toneMappingExposure = lerp(1.0, .95, night); hemi.intensity = lerp(.3, .42, night);

    const z = -t * STEP, gap = gapAt(t), cx = roadX(z), hold = 1 - ease(gap, .5, .75);
    const u = turn[st] * near, w = ease(t, 6.35, 6.7);
    mix(kurta, '#1d4f8f', '#f3dfb4', w); mix(saree, '#0d8a80', '#b80d2c', w); mix(border, '#17a598', '#d3122f', w); mix(blouse, '#d6275c', '#a00a28', w);
    [[him, -1], [she, 1]].forEach(([p, s]) => {
      p.g.position.set(cx + s * gap * lerp(1, .84, hold), .035, z); p.g.scale.setScalar(s > 0 ? 1.12 : 1.2); p.g.rotation.y = s * u;
      p.b.position.y = Math.abs(swing) * .05 + Math.sin(now * 1.8 + s) * .006; p.b.rotation.z = swing * .04; p.wed.visible = w > .5;
      const k = s > 0 ? .3 : 1; p.legs[0].rotation.x = swing * k; p.legs[1].rotation.x = -swing * k;
      p.H.rotation.y = -s * .22 * hold * near * (u < 1 ? 1 : -1) + Math.sin(now * .7 + s) * .05; p.H.rotation.z = Math.sin(now * .9 + s * 2) * .03;
      const phone = near * (st === 1 ? 1 : 0);
      for (const a of p.arms) {
        const inner = a.s * -s * Math.cos(p.g.rotation.y) > 0, h = inner ? hold : 0;
        a.a.rotation.z = a.s * lerp(.13, .33, h) * (phone && a.s * s > 0 ? .3 : 1);
        a.a.rotation.x = lerp(swing * a.s * .8, 0, h) + (a.s > 0 ? phone * 1.25 : 0);
      }
    });
    pairHeart.visible = hold > .05; pairHeart.position.set(cx, 3.02 + Math.sin(now * 2) * .06, z); pairHeart.rotation.y = Math.sin(now * 1.2) * .5; pairHeart.scale.setScalar((.15 + Math.pow(Math.max(0, Math.sin(now * 3.2)), 8) * .02) * hold * (w > .5 ? .001 : 1) + .0001);

    for (const p of places) p.g.visible = p.i > t - 1.25 && p.i < t + 2.7;
    digits.visible = t > 5.15 && t < 7;
    // Buses roll in, the train passes
    for (const b of buses) { const k = ease(t, b.i - .75, b.i - .02), dz = lerp(-21, -6.2, k); b.p.position.z = -b.i * STEP + dz; b.p.position.x = roadX(b.p.position.z) + (b.i === 3 ? 3.3 : 3.5); for (const q of b.b.wheels) q.rotation.x = dz * 2.2; }
    { const n = t < 4.56 ? 0 : 1; train.visible = t > 2.4 && t < 5.56; train.position.set(lerp(-26, 46, clamp((t - (n ? 4.62 : 3.55)) / (n ? .92 : .98))), 0, TRACKS[n]); }
    flying.forEach((h, k) => { const q = (now * .16 + k / 8) % 1, d = k % 2 ? 1 : -1; h.position.set(d * lerp(-1.7, 1.7, q), 3.2 + Math.sin(q * Math.PI) * 1.5 + (k % 3) * .25, .5); h.rotation.y = Math.sin(now * 2 + k) * .5; h.scale.setScalar(.17 * Math.sin(q * Math.PI) + .001); });
    digits.position.y = 6.3 + (1 - ease(t, 5.3, 5.95)) * 13 + ease(t, 6.15, 6.8) * 16 + Math.sin(now * 1.1) * .1;
    digits.children.forEach((g, k) => { g.rotation.y = Math.sin(now * .8 + k) * .2; g.rotation.z = Math.sin(now + k * 1.7) * .04; });
    for (const g of glows) g.e.scale.setScalar(g.s * (1 + .09 * Math.sin(now * 9 + g.k) + .06 * Math.sin(now * 23 + g.k * 3)));
    flick.forEach((m, k) => m.size = 1.1 + .1 * Math.sin(now * 11 + k)); fires.forEach((q, k) => { q.scale.y = 1.15 + .28 * Math.sin(now * (9 + k * 3) + k); q.rotation.y = now * 2; });

    // Camera: behind them, moving closer when they face us
    const close = near * hold * (turn[st] > 1 ? 1 : 0), dist = lerp(11.2, 8.6, close), tall = W < H;
    cam.position.set(roadX(z + 10) * .6 + cx * .4 + Math.sin(now * .25) * .15, lerp(3.5, 2.6, close), z + dist); cam.lookAt(cx, lerp(2.6, 2.15, close), z - 4);
    cam.setViewOffset(W, H, 0, ease(t, .1, .8) * H * (tall ? .17 : .1), W, H);
    dome.position.copy(cam.position); stars.position.set(cam.position.x, 0, cam.position.z); clouds.position.set(cam.position.x + Math.sin(now * .01) * 8, 0, cam.position.z);
    sun.target.position.set(cx, 0, z - 4); sun.position.set(cx - 9, 17, z + 9);

    shower = Math.max(0, shower - dt * .16); const fall = 1 + shower;
    pd.forEach((p, k) => {
      const on = k < 34 + shower * 80 || Math.abs(t - 7) < .3;
      p[1] -= dt * .75 * fall * (calm ? 0 : 1); if (p[1] < 0) p[1] += 9;
      o.position.set(cam.position.x + p[0] + Math.sin(now + p[3]) * .5, on ? p[1] : -5, cam.position.z - 3.5 - ((p[2] - cam.position.z) % 16 + 16) % 16);
      o.rotation.set(now * 1.3 + p[3], now * .9 + p[3], 0); o.scale.setScalar(1 + (k % 3) * .2); o.updateMatrix(); petals.setMatrixAt(k, o.matrix);
    });
    petals.instanceMatrix.needsUpdate = true;
    wait -= dt; if (!calm && wait < 0 && t > 5.75 && t < 6.35) { burst(); wait = .5 + Math.random() * .3; }
    for (const b of bursts) {
      if (!b.p.visible) continue;
      b.age += dt; const a = b.p.geometry.attributes.position, q = b.q.geometry.attributes.position, e = s => 1 - Math.exp(-Math.max(0, s) * 2.2), r = e(b.age), r0 = e(b.age - .16), g = b.age * b.age * .8, g0 = Math.pow(Math.max(0, b.age - .16), 2) * .8;
      b.v.forEach((v, k) => { a.setXYZ(k * 2, v.x * r, v.y * r - g, v.z * r); a.setXYZ(k * 2 + 1, v.x * r0, v.y * r0 - g0, v.z * r0); q.setXYZ(k, v.x * r, v.y * r - g, v.z * r); });
      a.needsUpdate = q.needsUpdate = true; const op = Math.max(0, 1 - Math.pow(b.age / 2.3, 2)); b.p.material.opacity = op * .7; b.q.material.opacity = op; b.l.material.opacity = Math.max(0, 1 - b.age * 2) * .8; b.l.scale.setScalar(13); if (b.age > 2.3) b.p.visible = false;
    }
    gl.shadowMap.needsUpdate = frames % 3 === 0;
    gl.render(scene, cam);
  }
  requestAnimationFrame(frame);
  return { fireworks() { for (let i = 0; i < 8; i++) setTimeout(burst, i * 150); }, flowers() { shower = 1; } };
}
