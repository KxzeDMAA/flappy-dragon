'use strict';
/* ==============================================================
   FLAPPY DRAGON — jeu rétro fantasy en pixel art
   ---------------------------------------------------------------
   Tout est dessiné dans un PETIT canvas (ex. 180 x 256 pixels),
   puis le CSS l'agrandit avec "image-rendering: pixelated".
   Chaque pixel logique devient donc un gros pixel bien net.
   ============================================================== */

/* ---------- 1. Réglages du jeu ---------- */
const CFG = {
  BASE_H: 256,          // hauteur logique minimale (en pixels "jeu")
  MIN_W: 180,           // largeur logique minimale (écrans en portrait)
  GROUND_H: 24,         // hauteur du sol
  GRAVITY: 640,         // gravité (px/s²)
  FLAP: -200,           // vitesse verticale donnée par un battement d'ailes
  MAX_FALL: 290,        // vitesse de chute maximale
  TOWER_W: 26,          // largeur d'une tour
  TOWER_SPACING: 120,   // distance horizontale entre deux tours
  SPEED_START: 62,      // vitesse de défilement au départ
  SPEED_MAX: 105,       // vitesse maximale
  GAP_START: 86,        // écart vertical entre les tours au départ
  GAP_MIN: 60,          // écart minimal
  GEM_CHANCE: 0.6,      // chance d'avoir une gemme entre deux tours
  SHIELD_CHANCE: 0.07,  // chance (rare) d'avoir un bouclier à la place
};

// Médailles, de la meilleure à la moins bonne
const MEDALS = [
  { min: 100, name: 'LEGENDAIRE', color: '#b86cff', dark: '#4a1f80' },
  { min: 60,  name: 'OR',         color: '#ffd23f', dark: '#9a6b00' },
  { min: 30,  name: 'ARGENT',     color: '#d8dce8', dark: '#6f7490' },
  { min: 10,  name: 'BRONZE',     color: '#d98a4a', dark: '#6e3a1a' },
];

/* ---------- 2. Petits utilitaires ---------- */
const rand  = (a, b) => a + Math.random() * (b - a);
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const pick  = arr => arr[Math.floor(Math.random() * arr.length)];

// Crée un canvas hors-écran (pour pré-dessiner des éléments une seule fois)
function makeCanvas(w, h) {
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  const g = c.getContext('2d');
  g.imageSmoothingEnabled = false;
  return [c, g];
}

// Disque "pixel" (sans anti-aliasing) : une ligne horizontale par rangée
function pixelCircle(g, cx, cy, r, color) {
  g.fillStyle = color;
  for (let dy = -r; dy <= r; dy++) {
    const w = Math.floor(Math.sqrt(r * r - dy * dy));
    g.fillRect(cx - w, cy + dy, w * 2 + 1, 1);
  }
}

// Cercle "pixel" en pointillés (pour les auras / bulles)
function pixelRing(g, cx, cy, r, color, phase = 0) {
  g.fillStyle = color;
  const n = Math.round(r * 5);
  for (let i = 0; i < n; i++) {
    if ((i + Math.floor(phase)) % 5 === 0) continue; // petits trous qui tournent
    const a = (i / n) * Math.PI * 2;
    g.fillRect(Math.round(cx + Math.cos(a) * r), Math.round(cy + Math.sin(a) * r), 1, 1);
  }
}

// Dessine un sprite décrit par des lignes de caractères + une palette
function drawPixels(g, rows, x, y, palette) {
  rows.forEach((row, j) => {
    for (let i = 0; i < row.length; i++) {
      const col = palette[row[i]];
      if (col) { g.fillStyle = col; g.fillRect(x + i, y + j, 1, 1); }
    }
  });
}
function spriteCanvas(rows, palette) {
  const [c, g] = makeCanvas(rows[0].length, rows.length);
  drawPixels(g, rows, 0, 0, palette);
  return c;
}

// Somme de sinus "bouclante" sur LAYER_W pixels (pour des décors qui se répètent)
const LAYER_W = 512;
function tileWave(x, waves) {
  return waves.reduce((s, [amp, k, ph]) => s + amp * Math.sin((x / LAYER_W) * Math.PI * 2 * k + ph), 0);
}

// Mélange de couleurs hex (pour le dégradé du ciel)
function hexToRgb(h) { const n = parseInt(h.slice(1), 16); return [n >> 16, (n >> 8) & 255, n & 255]; }
function mixColor(a, b, t) {
  const A = hexToRgb(a), B = hexToRgb(b);
  return `rgb(${A.map((v, i) => Math.round(v + (B[i] - v) * t)).join(',')})`;
}

/* ---------- 3. Sprites en pixel art ---------- */
// Corps du dragon (20 x 16). d=contour, g=vert, b=ventre, e=oeil, k=pupille, h=corne
const DRAGON_BODY = [
  '....................',
  '....................',
  '....................',
  '....................',
  '.............hh.....',
  '............dggd....',
  '...........dgggggd..',
  '...........dggekgggd',
  '......dddddggggggggd',
  '....dggggggggbbbbbbd',
  'd..dggggggggbbbbdd..',
  'dddgggggggbbbbbd....',
  '.ddggggggbbbbbd.....',
  '...ddgggbbbbdd......',
  '.....dd...dd........',
  '....dd...dd.........',
];
// Trois positions d'ailes (w = membrane), posées par-dessus le corps
const WING_UP = [
  '...d................',
  '...dd...............',
  '...dwd..............',
  '...dwwd.............',
  '...dwwwd............',
  '...dwwwwd...........',
  '....dwwwwd..........',
  '.....dddddd.........',
];
const WING_MID = [
  '..dddd..............',
  '.dwwwwdd............',
  '..dwwwwwd...........',
  '...ddddd............',
];
const WING_DOWN = [
  '.....dddddd.........',
  '.....dwwwwd.........',
  '......dwwwd.........',
  '......dwwd..........',
  '.......dwd..........',
  '.......dd...........',
  '........d...........',
];
const DRAGON_PAL = { d: '#1c4a2a', g: '#4fb35a', b: '#f2c14e', w: '#a6e39a', e: '#ffffff', k: '#120a1f', h: '#f3e7c4' };

// Superpose une aile sur le corps à partir de la ligne "start"
function withWing(body, wing, start) {
  return body.map((row, j) => {
    const w = wing[j - start];
    if (!w) return row;
    return row.split('').map((ch, i) => (w[i] !== '.' ? w[i] : ch)).join('');
  });
}
// Les 3 images (ailes en haut / au milieu / en bas) d'un dragon, pour une palette donnée
function buildDragonFrames(pal) {
  return [
    spriteCanvas(withWing(DRAGON_BODY, WING_UP, 0), pal),
    spriteCanvas(withWing(DRAGON_BODY, WING_MID, 6), pal),
    spriteCanvas(withWing(DRAGON_BODY, WING_DOWN, 8), pal),
  ];
}

/* Dragons de la boutique : même dessin, couleurs différentes.
   price = prix en gemmes ; trail = laisse une traînée d'étincelles */
const SKINS = [
  { id: 'vert',   name: 'DRAGON VERT', price: 0,   pal: DRAGON_PAL },
  { id: 'braise', name: 'BRAISE',      price: 30,  pal: { d: '#5a1010', g: '#d8402f', b: '#ffb347', w: '#ff8a65', e: '#ffffff', k: '#120a1f', h: '#3b2b2b' } },
  { id: 'givre',  name: 'GIVRE',       price: 75,  pal: { d: '#123a5c', g: '#4aa3df', b: '#d6f3ff', w: '#9fe0ff', e: '#ffffff', k: '#120a1f', h: '#ffffff' } },
  { id: 'ombre',  name: 'OMBRE',       price: 150, pal: { d: '#120626', g: '#4b2a7a', b: '#b388ff', w: '#7c4dff', e: '#ff3df0', k: '#120626', h: '#d1c4e9' } },
  { id: 'roi',    name: "ROI D'OR",    price: 300, pal: { d: '#6b4a00', g: '#f5c518', b: '#fff3b0', w: '#ffe066', e: '#ffffff', k: '#120a1f', h: '#ffffff' }, trail: true },
];
for (const s of SKINS) s.frames = buildDragonFrames(s.pal); // pré-dessine chaque dragon une fois

// Gemmes (7 x 7)
const GEM_ROWS = ['..ddd..', '.dlwld.', 'dlwllcd', 'dlllccd', '.dlccd.', '..dcd..', '...d...'];
const GEMS = {
  ruby:     { value: 2, colors: ['#ff4d6d', '#ffffff'], img: spriteCanvas(GEM_ROWS, { d: '#5a0f2a', l: '#ff4d6d', w: '#ffffff', c: '#c9184a' }) },
  sapphire: { value: 5, colors: ['#4dc3ff', '#ffffff'], img: spriteCanvas(GEM_ROWS, { d: '#0b2a5a', l: '#4dc3ff', w: '#ffffff', c: '#1f6fd1' }) },
};

// Petit blason pour le power-up bouclier (7 x 8)
const SHIELD_IMG = spriteCanvas(
  ['ddddddd', 'dsswssd', 'dswsssd', 'dsssssd', 'dsssssd', '.dsssd.', '..dsd..', '...d...'],
  { d: '#0d3b4f', s: '#6fe3ff', w: '#ffffff' }
);

// Étoile au centre des médailles (7 x 7)
const STAR_ROWS = ['...d...', '...d...', 'ddddddd', '.ddddd.', '..ddd..', '.dd.dd.', 'd.....d'];

/* ---------- 4. Les mondes et leurs décors pré-dessinés ----------
   Le décor change au fil des tours passées. Chaque monde a sa palette
   de couleurs ; les décors sont dessinés une fois par monde au démarrage.
   "at" = nombre de tours passées pour entrer dans ce monde.            */
const BIOMES = [
  { name: 'NUIT VIOLETTE', at: 0,
    sky: ['#0f0424', '#2a0d52', '#4b1a7a', '#7b2f8f', '#c4577f'], star: '#d9ccff',
    moon: ['#f6ecc9', '#ddd0a5'], mountain: ['#3a1f5e', '#5e3b8a', '#d9cbef'],
    castle: '#2a1346', trees: '#170a29', flag: '#e8483b', light: '#ffcf5a',
    ground: ['#3b2547', '#4e3560', '#2c1a38', '#2f6b42', '#4a9a5c', '#7fd08a'],
    stone: ['#2b2540', '#7d77a0', '#6d6688', '#9a94bd', '#5c5578', '#140f22', '#8a84ad'],
    ambient: null },
  { name: 'FORET EN FLAMMES', at: 15,
    sky: ['#1a0505', '#3d0a0a', '#7a1c0c', '#c2410c', '#f59e0b'], star: '#ffd0a0',
    moon: ['#ff6b4a', '#c23a22'], mountain: ['#3a0f0f', '#7a2a1a', '#ff8a3d'],
    castle: '#2a0808', trees: '#140303', flag: '#ffb347', light: '#ff6b2a',
    ground: ['#2a1010', '#4a1a10', '#1a0808', '#5a1a0a', '#c2410c', '#ffb347'],
    stone: ['#1a0a08', '#6b3a2e', '#5a2e24', '#8f5040', '#40201a', '#0a0404', '#7a4535'],
    ambient: 'embers' },
  { name: 'MONTAGNES DE GLACE', at: 30,
    sky: ['#030b1f', '#0b2a4a', '#1d5a80', '#4a9cc0', '#bfe6f5'], star: '#e0f4ff',
    moon: ['#f0faff', '#b8d8e8'], mountain: ['#1e4466', '#5a8fb5', '#ffffff'],
    castle: '#14304a', trees: '#0a1c2e', flag: '#9fe0ff', light: '#9fe0ff',
    ground: ['#2a4a66', '#3d6688', '#1c3550', '#a8d8ef', '#ffffff', '#ffffff'],
    stone: ['#1c3550', '#8fb8d8', '#7aa5c8', '#c8e4f5', '#5a85a8', '#0a1c2e', '#a8cce5'],
    ambient: 'snow' },
  { name: 'ROYAUME DES OMBRES', at: 50,
    sky: ['#000000', '#0a0014', '#1a0033', '#2e0a4a', '#4a1060'], star: '#b388ff',
    moon: ['#3dffa0', '#20a868'], mountain: ['#12061f', '#3d1a5c', '#7c4dff'],
    castle: '#0a0314', trees: '#050108', flag: '#3dffa0', light: '#3dffa0',
    ground: ['#120820', '#2a1040', '#080210', '#2a0a40', '#7c4dff', '#b388ff'],
    stone: ['#08030f', '#2e2440', '#251c35', '#4a3a66', '#1a1228', '#000000', '#3a2e52'],
    ambient: 'wisps' },
];
// Quel monde pour un nombre de tours donné ?
function biomeIndexFor(towersPassed) {
  let idx = 0;
  BIOMES.forEach((b, i) => { if (towersPassed >= b.at) idx = i; });
  return idx;
}

// Petit générateur aléatoire "à graine" : mêmes formes pour chaque monde
// (seules les couleurs changent, donc le fondu entre deux mondes est propre)
function makeRng(seed) {
  return (a = 0, b = 1) => { seed = (seed * 16807) % 2147483647; return a + (seed / 2147483647) * (b - a); };
}

// Montagnes lointaines (couleur, liseré, sommets)
function buildMountains(b) {
  const h = 160, [c, g] = makeCanvas(LAYER_W, h), [fill, rim, snow] = b.mountain;
  for (let x = 0; x < LAYER_W; x++) {
    const top = Math.round(70 + tileWave(x, [[26, 2, 0.5], [12, 5, 1.3], [6, 11, 2.1], [3, 23, 0.7]]));
    g.fillStyle = fill; g.fillRect(x, top, 1, h - top);
    g.fillStyle = rim; g.fillRect(x, top, 1, 1);                       // liseré éclairé
    if (top < 46) { g.fillStyle = snow; g.fillRect(x, top, 1, Math.min(46 - top, 5) + (x % 3)); } // sommets
  }
  return c;
}

// Un château en silhouette (rempart + 3 tours à toit pointu, fenêtres allumées)
function drawCastle(g, cx, base, s, b) {
  const R = Math.round, col = b.castle;
  const tower = (x, w, th) => {
    x = R(x); w = R(w); th = R(th);
    g.fillStyle = col; g.fillRect(x, base - th, w, th + 6);
    const rh = R(w * 1.3);                              // toit conique
    for (let i = 0; i < rh; i++) {
      const rw = Math.max(1, R((w + 2) * (i + 1) / rh));
      g.fillRect(x + R((w - rw) / 2), base - th - rh + i, rw, 1);
    }
    g.fillRect(x + R(w / 2), base - th - rh - 5, 1, 5); // mât
    g.fillStyle = b.flag; g.fillRect(x + R(w / 2) + 1, base - th - rh - 5, 3, 2);   // drapeau
    g.fillStyle = b.light; g.fillRect(x + R(w / 2) - 1, base - th + 5, 2, 3);       // fenêtre
  };
  const kw = R(40 * s), kh = R(26 * s), left = cx - R(kw / 2);
  g.fillStyle = col; g.fillRect(left, base - kh, kw, kh + 6);           // rempart
  for (let x = left; x < left + kw; x += 4) g.fillRect(x, base - kh - 3, 2, 3); // créneaux
  g.fillStyle = b.light;
  for (let i = 0; i < 3; i++) g.fillRect(R(left + 6 + i * kw / 3), base - kh + 8, 2, 2);
  g.fillStyle = '#000000'; g.globalAlpha = 0.5;                         // porte
  g.fillRect(cx - 3, base - 8, 6, 14); g.fillRect(cx - 2, base - 9, 4, 1); g.globalAlpha = 1;
  tower(left - 8, 10 * s, 40 * s);
  tower(left + kw - 2, 10 * s, 40 * s);
  tower(cx - R(6 * s), 12 * s, 58 * s);
}

// Collines + châteaux
function buildCastles(b) {
  const h = 120, [c, g] = makeCanvas(LAYER_W, h);
  const hill = x => Math.round(96 + tileWave(x, [[7, 3, 0.4], [4, 7, 1.9], [2, 13, 0.3]]));
  g.fillStyle = b.castle;
  for (let x = 0; x < LAYER_W; x++) g.fillRect(x, hill(x), 1, h);
  drawCastle(g, 110, hill(110) + 2, 1, b);
  drawCastle(g, 360, hill(360) + 2, 0.75, b);
  return c;
}

// Forêt de sapins au premier plan
function buildTrees(b) {
  const h = 70, [c, g] = makeCanvas(LAYER_W, h), r = makeRng(42);
  const hill = x => Math.round(48 + tileWave(x, [[5, 4, 0.3], [3, 9, 1.1]]));
  g.fillStyle = b.trees;
  for (let x = 0; x < LAYER_W; x++) g.fillRect(x, hill(x), 1, h);
  const pine = (x, base, th) => {
    g.fillRect(x, base - 3, 1, 4); // tronc
    for (let i = 0; i < th; i++) {
      const w = Math.floor(i * 0.4) - (i % 5 === 4 ? 1 : 0); // petits étages
      g.fillRect(x - Math.max(0, w), base - 3 - th + i, Math.max(0, w) * 2 + 1, 1);
    }
  };
  for (let x = 4; x < LAYER_W; x += Math.round(r(9, 18))) {
    const th = Math.round(r(12, 26));
    // dessiné aussi décalé de ±LAYER_W pour que la couche boucle sans coupure
    for (const ox of [0, LAYER_W, -LAYER_W]) pine(x + ox, hill(x) + 3, th);
  }
  return c;
}

// Remplit une zone de briques de pierre (utilisé pour les tours)
// s = couleurs : [mortier, brique, brique foncée, reflet, ombre, contour, merlon]
function brickFill(g, x0, y0, w, h, s, r) {
  g.save();
  g.beginPath(); g.rect(x0, y0, w, h); g.clip();
  g.fillStyle = s[0]; g.fillRect(x0, y0, w, h); // mortier
  for (let row = 0; row * 6 < h; row++) {
    const y = y0 + row * 6, shift = row % 2 ? -5 : 0;
    for (let x = x0 + shift; x < x0 + w; x += 10) {
      g.fillStyle = r() < 0.2 ? s[2] : s[1]; g.fillRect(x + 1, y + 1, 9, 5);
      g.fillStyle = s[3]; g.fillRect(x + 1, y + 1, 9, 1); // reflet
      g.fillStyle = s[4]; g.fillRect(x + 1, y + 5, 9, 1); // ombre
    }
  }
  // volume "cylindrique" : bord gauche éclairé, bord droit dans l'ombre
  g.fillStyle = 'rgba(255,255,255,0.10)'; g.fillRect(x0, y0, 3, h);
  g.fillStyle = 'rgba(0,0,0,0.25)'; g.fillRect(x0 + w - 7, y0, 7, h);
  g.fillStyle = 'rgba(0,0,0,0.20)'; g.fillRect(x0 + w - 3, y0, 3, h);
  g.fillStyle = s[5]; g.fillRect(x0, y0, 1, h); g.fillRect(x0 + w - 1, y0, 1, h); // contour
  g.restore();
}

// Corps des tours (texture verticale) et chapiteau à créneaux
const TW = CFG.TOWER_W, CAP_W = TW + 8, CAP_H = 12;
function buildTowerBody(b) { const [c, g] = makeCanvas(TW, 1024); brickFill(g, 0, 0, TW, 1024, b.stone, makeRng(7)); return c; }
function buildTowerCap(b) {
  const [c, g] = makeCanvas(CAP_W, CAP_H), s = b.stone;
  for (let x = 0; x < CAP_W; x += 6) {           // créneaux (merlons)
    g.fillStyle = s[5]; g.fillRect(x, 0, 4, 5);
    g.fillStyle = s[6]; g.fillRect(x + 1, 1, 2, 4);
  }
  brickFill(g, 0, 4, CAP_W, CAP_H - 4, s, makeRng(11));
  g.fillStyle = s[5]; g.fillRect(0, 4, CAP_W, 1); g.fillRect(0, CAP_H - 1, CAP_W, 1);
  return c;
}

// Tuile de sol, 32 px de large, se répète
// couleurs : [terre, caillou clair, caillou foncé, herbe foncée, herbe, pointes]
function buildGround(b) {
  const [c, g] = makeCanvas(32, CFG.GROUND_H), [dirt, p1, p2, grassDark, grass, tip] = b.ground, r = makeRng(3);
  g.fillStyle = dirt; g.fillRect(0, 0, 32, CFG.GROUND_H);
  for (let i = 0; i < 14; i++) { g.fillStyle = r() < 0.5 ? p1 : p2; g.fillRect(Math.floor(r(0, 31)), Math.floor(r(6, CFG.GROUND_H - 1)), 2, 1); }
  g.fillStyle = grassDark; g.fillRect(0, 0, 32, 5);
  g.fillStyle = grass; g.fillRect(0, 0, 32, 2);
  for (let x = 0; x < 32; x += 4) { g.fillStyle = grassDark; g.fillRect(x + 1, 5, 2, 1 + (x % 8 === 0 ? 1 : 0)); } // herbe qui pend
  g.fillStyle = tip; for (let x = 2; x < 32; x += 7) g.fillRect(x, 0, 1, 1);
  return c;
}

// Lune avec cratères
function buildMoon(b) {
  const [c, g] = makeCanvas(30, 30), [col, crater] = b.moon;
  pixelCircle(g, 15, 15, 12, col);
  pixelCircle(g, 11, 12, 2, crater);
  pixelCircle(g, 19, 18, 3, crater);
  pixelCircle(g, 18, 9, 1, crater);
  pixelCircle(g, 10, 20, 1, crater);
  return c;
}

// On pré-dessine tous les décors de chaque monde
for (const b of BIOMES) {
  b.layers = { mountains: buildMountains(b), castles: buildCastles(b), trees: buildTrees(b) };
  b.towerBody = buildTowerBody(b);
  b.towerCap = buildTowerCap(b);
  b.groundTile = buildGround(b);
  b.moonImg = buildMoon(b);
}

/* ---------- 5. Sons 8-bit (Web Audio, générés à la volée) ---------- */
const Sound = {
  ac: null,
  muted: false,
  // Le navigateur exige un geste de l'utilisateur avant de jouer du son
  init() {
    if (!this.ac) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (AC) this.ac = new AC();
    }
    if (this.ac && this.ac.state === 'suspended') this.ac.resume();
    if (this.ac) Music.start(); // la musique démarre au premier clic / toucher
  },
  // Un "bip" : oscillateur + enveloppe de volume, avec glissement de fréquence optionnel
  tone(freq, dur, { type = 'square', to = null, vol = 0.12, delay = 0 } = {}) {
    if (this.muted || !this.ac) return;
    const t = this.ac.currentTime + delay;
    const o = this.ac.createOscillator(), gn = this.ac.createGain();
    o.type = type;
    o.frequency.setValueAtTime(freq, t);
    if (to) o.frequency.exponentialRampToValueAtTime(to, t + dur);
    gn.gain.setValueAtTime(vol, t);
    gn.gain.exponentialRampToValueAtTime(0.001, t + dur);
    o.connect(gn).connect(this.ac.destination);
    o.start(t); o.stop(t + dur + 0.02);
  },
  // Bruit blanc (explosions, chocs)
  noise(dur, vol = 0.2, delay = 0) {
    if (this.muted || !this.ac) return;
    const t = this.ac.currentTime + delay;
    const buf = this.ac.createBuffer(1, Math.floor(this.ac.sampleRate * dur), this.ac.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
    const src = this.ac.createBufferSource(), gn = this.ac.createGain();
    src.buffer = buf;
    gn.gain.setValueAtTime(vol, t);
    gn.gain.exponentialRampToValueAtTime(0.001, t + dur);
    src.connect(gn).connect(this.ac.destination);
    src.start(t);
  },
  flap()   { this.tone(240, 0.09, { to: 480, vol: 0.06 }); },
  point()  { this.tone(988, 0.07, { vol: 0.08 }); this.tone(1319, 0.12, { vol: 0.08, delay: 0.07 }); },
  gem()    { [1047, 1319, 1568, 2093].forEach((f, i) => this.tone(f, 0.09, { type: 'triangle', vol: 0.16, delay: i * 0.05 })); },
  shield() { [523, 659, 784, 1047, 1319].forEach((f, i) => this.tone(f, 0.1, { vol: 0.07, delay: i * 0.06 })); },
  shieldBreak() { this.noise(0.25, 0.18); this.tone(900, 0.3, { to: 150, vol: 0.08 }); },
  // Petit jingle mystérieux quand on entre dans un nouveau monde
  biome()  { [392, 466, 587, 784, 932].forEach((f, i) => this.tone(f, 0.35, { type: 'triangle', vol: 0.1, delay: i * 0.09 })); },
  // Petite fanfare quand on débloque un trophée
  trophy() { [523, 659, 784, 1047, 784, 1047].forEach((f, i) => this.tone(f, 0.12, { type: 'square', vol: 0.06, delay: i * 0.07 })); },
  death()  { this.noise(0.45, 0.28); this.tone(440, 0.7, { type: 'sawtooth', to: 40, vol: 0.12, delay: 0.05 }); },
};

/* ---------- 5 bis. Musique "dark fantasy chill" générée en direct ----------
   Une boucle de 4 accords en ré mineur, jouée par 4 "instruments" :
   - une nappe sombre et douce (pad) qui tient chaque accord
   - une basse lente
   - un arpège qui égrène les notes de l'accord
   - une petite cloche de temps en temps
   Le tout passe dans un écho pour une ambiance rêveuse.               */
const midiToFreq = m => 440 * Math.pow(2, (m - 69) / 12);

const Music = {
  BPM: 70,
  VOLUME: 0.55,
  // Accords (notes MIDI) : Rém - Sib - Solm - La
  CHORDS: [[50, 53, 57], [46, 50, 53], [43, 46, 50], [45, 49, 52]],
  // Ordre des notes de l'arpège (indice dans l'accord ; -1 = silence)
  ARP: [0, 1, 2, 1, 0, 2, 1, -1],
  playing: false, step: 0, nextTime: 0, bus: null,

  start() {
    if (this.playing) return;
    const ac = Sound.ac;
    this.playing = true;
    // Bus de la musique : volume général -> sortie, + un écho (delay) qui se répète
    this.bus = ac.createGain();
    this.bus.gain.value = Sound.muted ? 0 : this.VOLUME;
    const echo = ac.createDelay(), feedback = ac.createGain(), wet = ac.createGain();
    echo.delayTime.value = (60 / this.BPM) * 0.75; // écho calé sur le tempo
    feedback.gain.value = 0.35;
    wet.gain.value = 0.3;
    this.bus.connect(ac.destination);
    this.bus.connect(echo); echo.connect(feedback); feedback.connect(echo); echo.connect(wet); wet.connect(ac.destination);
    this.nextTime = ac.currentTime + 0.1;
    // Programmateur : toutes les 100 ms, on prépare les notes des 0,4 prochaines secondes
    setInterval(() => this.schedule(), 100);
  },

  schedule() {
    const ac = Sound.ac, stepDur = 60 / this.BPM / 2; // une croche
    if (this.nextTime < ac.currentTime) this.nextTime = ac.currentTime + 0.05; // rattrapage après une pause
    while (this.nextTime < ac.currentTime + 0.4) {
      this.playStep(this.step, this.nextTime, stepDur);
      this.nextTime += stepDur;
      this.step++;
    }
  },

  // Joue une note : forme d'onde, fréquence, début, durée, volume, attaque, filtre
  note(type, freq, t, dur, vol, attack = 0.01, cutoff = 4000) {
    const ac = Sound.ac;
    const o = ac.createOscillator(), g = ac.createGain(), f = ac.createBiquadFilter();
    o.type = type; o.frequency.value = freq;
    f.type = 'lowpass'; f.frequency.value = cutoff;      // adoucit le son
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(vol, t + attack); // montée
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur); // extinction
    o.connect(f).connect(g).connect(this.bus);
    o.start(t); o.stop(t + dur + 0.05);
  },

  playStep(step, t, stepDur) {
    const barLen = 8;                                     // 8 croches par accord
    const chord = this.CHORDS[Math.floor(step / barLen) % this.CHORDS.length];
    const inBar = step % barLen;
    if (inBar === 0) {
      // Nappe : 2 oscillateurs légèrement désaccordés par note, très filtrés
      for (const n of chord) {
        this.note('sawtooth', midiToFreq(n) * 0.997, t, stepDur * barLen + 0.6, 0.025, 1.2, 700);
        this.note('sawtooth', midiToFreq(n) * 1.003, t, stepDur * barLen + 0.6, 0.025, 1.2, 700);
      }
    }
    if (inBar === 0 || inBar === 4) {                    // basse lente
      this.note('triangle', midiToFreq(chord[0] - 12), t, stepDur * 4, 0.12, 0.05, 600);
    }
    const a = this.ARP[inBar];                            // arpège
    if (a >= 0) this.note('triangle', midiToFreq(chord[a] + 12), t, 0.6, 0.045, 0.01, 2500);
    if (step % 16 === 0) {                                // cloche toutes les 2 mesures
      this.note('sine', midiToFreq(chord[2] + 24), t, 2.5, 0.035, 0.01, 6000);
    }
  },

  // Coupe / remet la musique en douceur (bouton SON)
  setMuted(m) {
    if (!this.bus) return;
    const t = Sound.ac.currentTime;
    this.bus.gain.cancelScheduledValues(t);
    this.bus.gain.setTargetAtTime(m ? 0 : this.VOLUME, t, 0.1);
  },
};

// Onglet caché = on met le son en pause (évite que la musique s'emballe au retour)
document.addEventListener('visibilitychange', () => {
  if (!Sound.ac) return;
  if (document.hidden) Sound.ac.suspend(); else Sound.ac.resume();
});

/* ---------- 6. Sauvegarde (localStorage, protégée par try/catch) ---------- */
function loadNum(key) { try { return parseInt(localStorage.getItem(key), 10) || 0; } catch (e) { return 0; } }
function save(key, v) { try { localStorage.setItem(key, String(v)); } catch (e) { /* stockage indisponible */ } }
function loadStr(key, def) { try { return localStorage.getItem(key) || def; } catch (e) { return def; } }
function loadList(key, def) {
  try { const v = JSON.parse(localStorage.getItem(key)); return Array.isArray(v) ? v : def; } catch (e) { return def; }
}
function loadObj(key) {
  try { const v = JSON.parse(localStorage.getItem(key)); return v && typeof v === 'object' ? v : {}; } catch (e) { return {}; }
}

/* ---------- 7. État du jeu ---------- */
const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
let W = 180, H = 256, groundY = 232;
let stars = [];

const dragon = { x: 60, y: 120, vy: 0, angle: 0, anim: 0, flapT: 0, shield: false, invuln: 0 };
let state = 'title';          // 'title' | 'play' | 'dying' | 'over' | 'shop' | 'trophies'
let stateTime = 0, time = 0;
let towers = [], pickups = [], particles = [], floaters = [];
let score = 0, passed = 0, best = loadNum('flappyDragonBest'), newBest = false, medal = null;
let scroll = 0, speed = CFG.SPEED_START, shake = 0, flash = 0, scorePop = 0;

// Monde actuel : le décor passe en fondu de "prevBiome" à "curBiome" (biomeBlend 0 -> 1)
let curBiome = 0, prevBiome = 0, biomeBlend = 1;
let bannerT = 0;      // temps restant d'affichage du nom du nouveau monde
let towerCount = 0;   // nombre de tours créées pendant la partie
let ambient = [];     // particules d'ambiance : braises, neige, feux follets

// Boutique : gemmes en poche, dragons achetés, dragon équipé (tout est sauvegardé)
let wallet = loadNum('flappyDragonGems');
let owned = loadList('flappyDragonOwned', ['vert']);
if (!owned.includes('vert')) owned.push('vert');
let skinId = loadStr('flappyDragonSkin', 'vert');
if (!owned.includes(skinId)) skinId = 'vert';
let shopIndex = 0;   // dragon affiché dans la boutique
let runGems = 0;     // gemmes gagnées pendant la partie en cours
let buttons = [];    // boutons cliquables à l'écran (recalculés à chaque image)
const currentSkin = () => SKINS.find(s => s.id === skinId) || SKINS[0];

/* ---------- Trophées (succès à débloquer) ---------- */
// Statistiques gardées d'une partie à l'autre : nombre de parties et gemmes gagnées au total.
// Pour les anciens joueurs, on estime les gemmes déjà gagnées (cagnotte + dragons achetés).
let stats = Object.assign(
  { games: 0, gems: wallet + SKINS.filter(s => owned.includes(s.id)).reduce((t, s) => t + s.price, 0) },
  loadObj('flappyDragonStats')
);
let trophies = loadList('flappyDragonTrophies', []); // identifiants des trophées débloqués
let runSapphires = 0, runShieldBreaks = 0;           // compteurs de la partie en cours
let trophyPage = 0;                                  // page affichée dans l'écran des trophées
let toasts = [];                                     // trophées à annoncer à l'écran (file d'attente)
const TROPHY_REWARD = 10;                            // gemmes offertes par trophée

// Chaque trophée : un nom, une phrase courte (max 18 lettres pour tenir à l'écran)
// et une condition "test" vérifiée en permanence.
const TROPHIES = [
  { id: 'envol',      name: 'PREMIER ENVOL',     desc: 'PASSE UNE TOUR',     test: () => passed >= 1 },
  { id: 'chevalier',  name: 'CHEVALIER',         desc: 'SCORE DE 30',        test: () => score >= 30 },
  { id: 'champion',   name: 'CHAMPION',          desc: 'SCORE DE 60',        test: () => score >= 60 },
  { id: 'legende',    name: 'LEGENDE',           desc: 'SCORE DE 100',       test: () => score >= 100 },
  { id: 'feu',        name: 'CRACHE-FEU',        desc: 'FORET EN FLAMMES',   test: () => curBiome >= 1 },
  { id: 'glace',      name: 'BRISE-GLACE',       desc: 'MONTAGNES DE GLACE', test: () => curBiome >= 2 },
  { id: 'ombres',     name: 'SEIGNEUR NOIR',     desc: 'ROYAUME DES OMBRES', test: () => curBiome >= 3 },
  { id: 'lynx',       name: 'OEIL DE LYNX',      desc: '3 SAPHIRS/PARTIE',   test: () => runSapphires >= 3 },
  { id: 'tresor',     name: 'TRESOR',            desc: 'GAGNE 200 GEMMES',   test: () => stats.gems >= 200 },
  { id: 'justesse',   name: 'SAUVE DE JUSTESSE', desc: 'BOUCLIER BRISE',     test: () => runShieldBreaks >= 1 },
  { id: 'collection', name: 'COLLECTIONNEUR',    desc: 'ACHETE UN DRAGON',   test: () => owned.length >= 2 },
  { id: 'perseverant',name: 'PERSEVERANT',       desc: 'JOUE 25 PARTIES',    test: () => stats.games >= 25 },
];
const TROPHIES_PER_PAGE = 4;
const trophyPages = () => Math.ceil(TROPHIES.length / TROPHIES_PER_PAGE);

// Petite coupe en pixel art : dorée si débloquée, grise sinon
const CUP_ROWS = ['.yyyyyyy.', 'yylyyyydy', 'y.lyyyd.y', '.ylyyyyd.', '..lyyyd..', '...yyd...', '....d....', '..yyyyd..', '.ddddddd.'];
const CUP_GOLD = spriteCanvas(CUP_ROWS, { y: '#ffd23f', l: '#fff3a0', d: '#b8860b' });
const CUP_LOCK = spriteCanvas(CUP_ROWS, { y: '#4a3a66', l: '#5a4a78', d: '#2e2244' });

function saveStats() { save('flappyDragonStats', JSON.stringify(stats)); }

// Vérifie tous les trophées pas encore obtenus (appelée à chaque image, c'est très léger)
function checkTrophies() {
  for (const t of TROPHIES) {
    if (trophies.includes(t.id) || !t.test()) continue;
    trophies.push(t.id);                                   // débloqué !
    save('flappyDragonTrophies', JSON.stringify(trophies));
    wallet += TROPHY_REWARD; save('flappyDragonGems', wallet); // petite récompense
    toasts.push({ trophy: t, life: 3 });                   // on l'annonce à l'écran
    Sound.trophy();
  }
}

/* ---------- 8. Adaptation à la taille de l'écran ---------- */
function resize() {
  // On choisit une échelle pour avoir au moins 256 px de haut ET 180 px de large
  const scale = Math.min(innerHeight / CFG.BASE_H, innerWidth / CFG.MIN_W);
  W = Math.ceil(innerWidth / scale);
  H = Math.ceil(innerHeight / scale);
  canvas.width = W; canvas.height = H;
  ctx.imageSmoothingEnabled = false;
  groundY = H - CFG.GROUND_H;
  dragon.x = clamp(Math.round(W * 0.28), 48, 140);
  if (state === 'title') dragon.y = Math.round(H * 0.42);

  // Étoiles réparties dans le haut du ciel
  stars = [];
  const n = Math.floor((W * groundY) / 220);
  for (let i = 0; i < n; i++) {
    stars.push({ x: rand(0, W), y: rand(0, groundY * 0.7), p: rand(0, 6.3), s: rand(1, 4), big: Math.random() < 0.08 });
  }
}
window.addEventListener('resize', resize);
resize();

/* ---------- 9. Effets : particules et textes flottants ---------- */
function emit(x, y, n, colors, { speed: sp = [30, 90], angle = [0, Math.PI * 2], life = [0.3, 0.7], grav = 0, size = [1, 2] } = {}) {
  for (let i = 0; i < n; i++) {
    const a = rand(angle[0], angle[1]), v = rand(sp[0], sp[1]), l = rand(life[0], life[1]);
    particles.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, life: l, max: l, grav,
                     color: pick(colors), size: Math.round(rand(size[0], size[1])) });
  }
}
function floatText(x, y, str, color) { floaters.push({ x, y, str, color, life: 0.9 }); }

/* ---------- 10. Logique de jeu ---------- */
// Retour au premier monde (nouvelle partie ou menu)
function resetBiome() {
  curBiome = prevBiome = 0; biomeBlend = 1; bannerT = 0; towerCount = 0; ambient = [];
}
// Entrée dans un nouveau monde : fondu du décor + nom affiché + petit jingle
function enterBiome(i) {
  prevBiome = curBiome; curBiome = i; biomeBlend = 0; bannerT = 2.6;
  Sound.biome();
}

function startGame() {
  towers = []; pickups = []; particles = []; floaters = [];
  resetBiome();
  score = 0; passed = 0; newBest = false; medal = null; runGems = 0;
  runSapphires = 0; runShieldBreaks = 0;
  stats.games++; saveStats();               // une partie de plus au compteur
  speed = CFG.SPEED_START;
  Object.assign(dragon, { y: Math.round(H * 0.42), vy: 0, angle: 0, shield: false, invuln: 0 });
  state = 'play'; stateTime = 0;
}

function flap() {
  dragon.vy = CFG.FLAP;
  dragon.flapT = 0.25;
  Sound.flap();
  // petit nuage de poussière magique sous les ailes
  emit(dragon.x - 5, dragon.y + 3, 5, ['#e9d8ff', '#b39ddb', '#ffffff'],
       { speed: [15, 45], angle: [Math.PI * 0.5, Math.PI * 1.0], life: [0.25, 0.45] });
}

// Entrée unique : clic, toucher, espace… (x, y = position du clic en pixels "jeu")
function press(x, y) {
  Sound.init();
  // D'abord : a-t-on cliqué sur un bouton dessiné à l'écran ?
  if (x !== undefined) {
    for (const b of buttons) {
      if (x >= b.x && x < b.x + b.w && y >= b.y && y < b.y + b.h) { b.action(); return; }
    }
  }
  if (state === 'title') { startGame(); flap(); }
  else if (state === 'play') flap();
  else if (state === 'over' && stateTime > 0.7) { startGame(); flap(); }
}

// Écart actuel entre les tours (diminue doucement avec le score)
const currentGap = () => Math.max(CFG.GAP_MIN, CFG.GAP_START - passed * 0.7);

function spawnTower() {
  const last = towers[towers.length - 1];
  const gap = currentGap();
  const minY = gap / 2 + 18, maxY = groundY - gap / 2 - 14;
  // le passage ne bouge pas trop d'une tour à l'autre (reste jouable)
  const gapY = last ? clamp(last.gapY + rand(-70, 70), minY, maxY) : rand(minY, maxY);
  const x = last ? last.x + CFG.TOWER_SPACING : W + 30;
  // biome = monde de la tour : les tours du monde suivant arrivent déjà avec leur nouveau style
  towers.push({ x, gapY: Math.round(gapY), gap: Math.round(gap), passed: false, win: Math.random() < 0.6,
                biome: biomeIndexFor(towerCount++) });

  // Bonus entre la tour précédente et celle-ci
  if (last) {
    const px = x - CFG.TOWER_SPACING / 2 + TW / 2;
    const py = (last.gapY + gapY) / 2 + rand(-10, 10);
    const shieldOnScreen = pickups.some(p => p.type === 'shield');
    if (!dragon.shield && !shieldOnScreen && passed >= 3 && Math.random() < CFG.SHIELD_CHANCE) {
      pickups.push({ type: 'shield', x: px, y: py, ph: rand(0, 6) });
    } else if (Math.random() < CFG.GEM_CHANCE) {
      pickups.push({ type: Math.random() < 0.2 ? 'sapphire' : 'ruby', x: px, y: py, ph: rand(0, 6) });
    }
  }
}

// Collision boîte du dragon / tours
function hitsTower() {
  const l = dragon.x - 6, r = dragon.x + 6, t = dragon.y - 5, b = dragon.y + 5;
  for (const tw of towers) {
    if (r > tw.x - 4 && l < tw.x + TW + 4) {
      if (t < tw.gapY - tw.gap / 2 || b > tw.gapY + tw.gap / 2) return true;
    }
  }
  return false;
}

function addScore(n) { score += n; scorePop = 1; }

// Le bouclier absorbe un choc
function breakShield() {
  dragon.shield = false;
  dragon.invuln = 1.2;
  runShieldBreaks++;                        // pour le trophée "SAUVE DE JUSTESSE"
  dragon.vy = CFG.FLAP * 0.8;
  shake = 3;
  Sound.shieldBreak();
  emit(dragon.x, dragon.y, 22, ['#7df9ff', '#ffffff', '#3cc8e8'], { speed: [40, 120], life: [0.3, 0.7] });
  floatText(dragon.x, dragon.y - 14, 'OUF !', '#7df9ff');
}

function die() {
  state = 'dying'; stateTime = 0;
  shake = 7; flash = 1;
  Sound.death();
  const pal = currentSkin().pal; // les débris ont la couleur du dragon équipé
  emit(dragon.x, dragon.y, 28, [pal.g, pal.w, pal.b, '#ff9f1c', '#ffffff'],
       { speed: [40, 150], life: [0.5, 1.1], grav: 300, size: [1, 3] });
  medal = MEDALS.find(m => score >= m.min) || null;
  if (score > best) { best = score; newBest = true; save('flappyDragonBest', best); }
}

/* ---------- Boutique de dragons ---------- */
const shopDragonY = () => Math.round(H * 0.4); // hauteur du grand dragon dans la boutique

function openShop() {
  state = 'shop'; stateTime = 0;
  shopIndex = SKINS.findIndex(s => s.id === skinId); // on commence sur le dragon équipé
  Sound.tone(660, 0.06, { vol: 0.06 });
}
// Retour au menu principal (écran titre) : on vide le terrain
function goMenu() {
  towers = []; pickups = []; particles = []; floaters = [];
  resetBiome();
  dragon.vy = 0; dragon.shield = false; dragon.invuln = 0;
  state = 'title'; stateTime = 0;
  Sound.tone(440, 0.06, { vol: 0.06 });
}
function closeShop() {
  state = 'title'; stateTime = 0;
  Sound.tone(440, 0.06, { vol: 0.06 });
}
// Écran des trophées
function openTrophies() {
  state = 'trophies'; stateTime = 0; trophyPage = 0;
  Sound.tone(660, 0.06, { vol: 0.06 });
}
function trophyMove(dir) {
  trophyPage = (trophyPage + dir + trophyPages()) % trophyPages();
  Sound.tone(520, 0.05, { vol: 0.06 });
}
// Passer au dragon précédent (-1) ou suivant (+1), en boucle
function shopMove(dir) {
  shopIndex = (shopIndex + dir + SKINS.length) % SKINS.length;
  Sound.tone(520, 0.05, { vol: 0.06 });
}
// Bouton principal : choisir un dragon déjà acheté, ou l'acheter
function shopAction() {
  const s = SKINS[shopIndex];
  if (owned.includes(s.id)) {                 // déjà acheté : on l'équipe
    skinId = s.id; save('flappyDragonSkin', skinId);
    Sound.point();
    return;
  }
  if (wallet < s.price) {                     // pas assez de gemmes : son d'erreur
    Sound.tone(150, 0.2, { type: 'sawtooth', vol: 0.08 });
    shake = 2;
    return;
  }
  wallet -= s.price;                          // achat !
  owned.push(s.id);
  skinId = s.id;
  save('flappyDragonGems', wallet);
  save('flappyDragonOwned', JSON.stringify(owned));
  save('flappyDragonSkin', skinId);
  Sound.shield();
  emit(W / 2, shopDragonY(), 30, [s.pal.g, s.pal.w, s.pal.b, '#ffffff'], { speed: [40, 120], life: [0.4, 0.9] });
  floatText(W / 2, shopDragonY() - 44, 'ACHETE !', '#ffe680');
}

function updatePlay(dt) {
  // Difficulté qui augmente doucement
  speed = Math.min(CFG.SPEED_MAX, CFG.SPEED_START + passed * 1.1);
  scroll += speed * dt;

  // Physique du dragon
  dragon.vy = Math.min(CFG.MAX_FALL, dragon.vy + CFG.GRAVITY * dt);
  dragon.y += dragon.vy * dt;
  if (dragon.y < 4) { dragon.y = 4; dragon.vy = Math.max(0, dragon.vy); } // plafond
  dragon.invuln = Math.max(0, dragon.invuln - dt);

  // Tours : déplacement, apparition, suppression
  for (const t of towers) t.x -= speed * dt;
  if (!towers.length || towers[towers.length - 1].x < W + 30 - CFG.TOWER_SPACING) spawnTower();
  towers = towers.filter(t => t.x > -CAP_W - 10);

  // +1 point par tour passée
  for (const t of towers) {
    if (!t.passed && t.x + TW / 2 < dragon.x) {
      t.passed = true; passed++;
      addScore(1);
      Sound.point();
      const b = biomeIndexFor(passed);
      if (b !== curBiome) enterBiome(b);   // on change de monde !
    }
  }

  // Gemmes et bouclier
  for (const p of pickups) {
    p.x -= speed * dt;
    const py = p.y + Math.sin(time * 4 + p.ph) * 2;
    const dx = p.x - dragon.x, dy = py - dragon.y;
    if (dx * dx + dy * dy < 100) {
      p.dead = true;
      if (p.type === 'shield') {
        dragon.shield = true;
        Sound.shield();
        emit(p.x, py, 16, ['#7df9ff', '#ffffff'], { speed: [30, 80] });
        floatText(p.x, py - 10, 'BOUCLIER', '#7df9ff');
      } else {
        const gem = GEMS[p.type];
        addScore(gem.value);
        wallet += gem.value; runGems += gem.value;   // les gemmes vont aussi dans la cagnotte
        save('flappyDragonGems', wallet);
        stats.gems += gem.value; saveStats();        // total de gemmes gagnées (trophée TRESOR)
        if (p.type === 'sapphire') runSapphires++;
        Sound.gem();
        emit(p.x, py, 16, gem.colors, { speed: [30, 95], life: [0.3, 0.6] });
        floatText(p.x, py - 10, '+' + gem.value, gem.colors[0]);
      }
    }
  }
  pickups = pickups.filter(p => !p.dead && p.x > -10);

  // Collisions
  if (dragon.invuln <= 0) {
    const hitGround = dragon.y + 6 >= groundY;
    if (hitsTower() || hitGround) {
      if (dragon.shield) {
        breakShield();
        if (hitGround) dragon.y = groundY - 7;
      } else {
        if (hitGround) dragon.y = groundY - 6;
        die();
      }
    }
  } else if (dragon.y + 6 >= groundY) {  // invulnérable : on rebondit sur le sol
    dragon.y = groundY - 7; dragon.vy = CFG.FLAP * 0.8;
  }

  // Inclinaison du dragon selon sa vitesse
  const target = clamp(dragon.vy / 320, -0.45, 1.1);
  dragon.angle += (target - dragon.angle) * Math.min(1, dt * 10);
}

function updateDying(dt) {
  // Le dragon tombe jusqu'au sol, puis l'écran de fin apparaît
  if (dragon.y + 6 < groundY) {
    dragon.vy = Math.min(CFG.MAX_FALL * 1.3, dragon.vy + CFG.GRAVITY * dt);
    dragon.y = Math.min(groundY - 6, dragon.y + dragon.vy * dt);
  }
  dragon.angle += (1.4 - dragon.angle) * Math.min(1, dt * 6);
  if (stateTime > 0.9) { state = 'over'; stateTime = 0; }
}

function update(dt) {
  time += dt; stateTime += dt;
  shake = Math.max(0, shake - dt * 18);
  flash = Math.max(0, flash - dt * 3);
  scorePop = Math.max(0, scorePop - dt * 5);

  // Animation des ailes : plus rapide juste après un battement
  dragon.flapT -= dt;
  if (state === 'title' || state === 'play') dragon.anim += dt * (dragon.flapT > 0 ? 20 : 9);

  // Traînée d'étincelles dorées pour le dragon "Roi d'Or"
  if ((state === 'title' || state === 'play') && currentSkin().trail && Math.random() < 0.35) {
    emit(dragon.x - 8, dragon.y + rand(-3, 3), 1, ['#ffe066', '#ffffff', '#f5c518'],
         { speed: [5, 20], angle: [Math.PI * 0.8, Math.PI * 1.2], life: [0.3, 0.6] });
  }

  if (state === 'shop' || state === 'trophies') scroll += 20 * dt; // le décor défile doucement derrière la boutique
  else if (state === 'title') {
    scroll += 30 * dt;
    dragon.y = Math.round(H * 0.42) + Math.sin(time * 3) * 5;
    dragon.angle = Math.sin(time * 3 + 1) * 0.08;
  } else if (state === 'play') updatePlay(dt);
  else if (state === 'dying') updateDying(dt);

  // Trophées : on vérifie les conditions, puis on fait vieillir les annonces
  checkTrophies();
  if (toasts.length && !menuScreen()) {    // en pause dans la boutique et les trophées
    toasts[0].life -= dt;                   // une seule annonce à la fois
    if (toasts[0].life <= 0) toasts.shift();
  }

  // Particules
  for (const p of particles) {
    p.vy += p.grav * dt;
    p.vx *= 1 - 2 * dt; p.vy *= 1 - (p.grav ? 0 : 2 * dt);
    p.x += p.vx * dt; p.y += p.vy * dt;
    p.life -= dt;
  }
  particles = particles.filter(p => p.life > 0);

  // Textes flottants
  for (const f of floaters) { f.y -= 22 * dt; f.life -= dt; }
  floaters = floaters.filter(f => f.life > 0);

  // Changement de monde : fondu du décor (1,5 s) et bannière
  biomeBlend = Math.min(1, biomeBlend + dt / 1.5);
  bannerT = Math.max(0, bannerT - dt);
  updateAmbient(dt);
}

// Particules d'ambiance du monde actuel (elles ne bougent pas avec le jeu)
function updateAmbient(dt) {
  const kind = BIOMES[curBiome].ambient;
  if (kind && ambient.length < 60 && Math.random() < dt * 25) {
    if (kind === 'embers')      // braises qui montent du sol
      ambient.push({ x: rand(0, W), y: groundY, vx: rand(-6, 6), vy: rand(-35, -18), life: rand(3, 5), size: pick([1, 1, 2]),
                     color: pick(['#ff9f1c', '#ff6b2a', '#ffd23f']) });
    else if (kind === 'snow')   // flocons qui tombent en biais
      ambient.push({ x: rand(0, W + 40), y: -2, vx: rand(-14, -6), vy: rand(14, 28), life: 12, size: pick([1, 1, 2]),
                     color: pick(['#ffffff', '#e0f4ff']) });
    else if (kind === 'wisps')  // feux follets qui flottent
      ambient.push({ x: rand(0, W), y: rand(groundY * 0.3, groundY), vx: rand(-8, 8), vy: rand(-10, -3), life: rand(2, 4), size: 1,
                     color: pick(['#3dffa0', '#b388ff', '#7c4dff']) });
  }
  for (const p of ambient) {
    p.x += (p.vx + Math.sin(time * 2 + p.y * 0.05) * 6) * dt;  // léger zigzag
    p.y += p.vy * dt;
    p.life -= dt;
  }
  ambient = ambient.filter(p => p.life > 0 && p.y < groundY + 2 && p.x > -4);
}

/* ---------- 11. Rendu ---------- */
// Couleur du ciel d'un monde à une hauteur t (0 = haut, 1 = horizon), en [r, g, b]
function skyRgb(b, t) {
  const sky = b.sky, s = t * (sky.length - 1), k = Math.min(Math.floor(s), sky.length - 2);
  const A = hexToRgb(sky[k]), B = hexToRgb(sky[k + 1]), f = s - k;
  return A.map((v, i) => v + (B[i] - v) * f);
}

function drawSky() {
  // Dégradé en bandes, façon palette rétro, avec fondu entre l'ancien et le nouveau monde
  const bands = 16, bh = Math.ceil(groundY / bands);
  const from = BIOMES[prevBiome], to = BIOMES[curBiome];
  for (let i = 0; i < bands; i++) {
    const t = i / (bands - 1), A = skyRgb(from, t), B = skyRgb(to, t);
    ctx.fillStyle = `rgb(${A.map((v, j) => Math.round(v + (B[j] - v) * biomeBlend)).join(',')})`;
    ctx.fillRect(-10, i * bh - (i === 0 ? 10 : 0), W + 20, bh + (i === 0 ? 10 : 0));
  }
}

// Dessine "draw(biome)" pour l'ancien monde puis le nouveau par-dessus en fondu
function withBiomeFade(draw) {
  if (biomeBlend < 1) { draw(BIOMES[prevBiome]); ctx.globalAlpha = biomeBlend; }
  draw(BIOMES[curBiome]);
  ctx.globalAlpha = 1;
}

// Particules d'ambiance (braises, neige, feux follets)
function drawAmbient() {
  for (const p of ambient) {
    ctx.globalAlpha = clamp(p.life, 0, 1) * (BIOMES[curBiome].ambient === 'wisps' ? 0.5 + 0.5 * Math.sin(time * 6 + p.x) : 1);
    ctx.fillStyle = p.color;
    ctx.fillRect(Math.round(p.x), Math.round(p.y), p.size, p.size);
  }
  ctx.globalAlpha = 1;
}

// Nom du nouveau monde, en gros au milieu de l'écran pendant quelques secondes
function drawBanner() {
  if (bannerT <= 0) return;
  const b = BIOMES[curBiome];
  ctx.globalAlpha = clamp(Math.min(bannerT, 2.6 - bannerT) * 3, 0, 1); // apparaît puis disparaît
  const y0 = Math.round(H * 0.24);
  text('NOUVEAU MONDE', W / 2, y0, 8, '#ffffff');
  // On coupe le nom en lignes qui tiennent dans l'écran (lettres de 16 px)
  const maxChars = Math.floor((W - 8) / 16), lines = [];
  for (const word of b.name.split(' ')) {
    const last = lines[lines.length - 1];
    if (last && (last + ' ' + word).length <= maxChars) lines[lines.length - 1] = last + ' ' + word;
    else lines.push(word);
  }
  lines.forEach((l, i) => text(l, W / 2, y0 + 14 + i * 20, 16, b.light));
  ctx.globalAlpha = 1;
}

function drawStars() {
  for (const s of stars) {
    const a = 0.5 + 0.5 * Math.sin(time * s.s + s.p); // scintillement
    if (a < 0.15) continue;
    const x = Math.round((((s.x - scroll * 0.02) % W) + W) % W), y = Math.round(s.y);
    ctx.globalAlpha = a;
    ctx.fillStyle = s.big ? '#fff6d0' : BIOMES[curBiome].star;
    ctx.fillRect(x, y, 1, 1);
    if (s.big && a > 0.7) { ctx.fillRect(x - 1, y, 3, 1); ctx.fillRect(x, y - 1, 1, 3); } // étoile en croix
  }
  ctx.globalAlpha = 1;
}

function drawMoon() {
  const mx = Math.round(W * 0.74), my = Math.round(Math.min(H * 0.15, 46));
  const glow = BIOMES[curBiome].moon[0];
  ctx.globalAlpha = 0.06; pixelCircle(ctx, mx, my, 26, glow);
  ctx.globalAlpha = 0.08; pixelCircle(ctx, mx, my, 18, glow);
  ctx.globalAlpha = 1;
  withBiomeFade(b => ctx.drawImage(b.moonImg, mx - 15, my - 15));
}

// Couche de décor qui défile à "factor" fois la vitesse du jeu (parallaxe)
// key = 'mountains', 'castles' ou 'trees'
function drawLayer(key, factor) {
  const off = Math.floor((scroll * factor) % LAYER_W);
  withBiomeFade(b => {
    const img = b.layers[key], y = groundY - img.height;
    for (let x = -off; x < W; x += LAYER_W) ctx.drawImage(img, x, y);
  });
}

function drawTowers() {
  for (const t of towers) {
    const x = Math.round(t.x), b = BIOMES[t.biome || 0]; // chaque tour a le style de son monde
    const top = t.gapY - t.gap / 2, bot = t.gapY + t.gap / 2;
    // Tour du haut (le chapiteau est retourné, créneaux vers le bas)
    if (top > 0) ctx.drawImage(b.towerBody, 0, 0, TW, top, x, 0, TW, top);
    ctx.save(); ctx.translate(x - 4, top); ctx.scale(1, -1); ctx.drawImage(b.towerCap, 0, 0); ctx.restore();
    // Tour du bas
    const bh = groundY - bot;
    ctx.drawImage(b.towerBody, 0, 0, TW, bh, x, bot, TW, bh);
    ctx.drawImage(b.towerCap, x - 4, bot);
    // Fenêtre allumée qui vacille
    if (t.win && bh > 40) {
      const wx = x + TW / 2 - 2, wy = bot + 20;
      ctx.fillStyle = b.stone[5]; ctx.fillRect(wx, wy, 4, 8); ctx.fillRect(wx + 1, wy - 1, 2, 1);
      ctx.fillStyle = b.light; ctx.globalAlpha = Math.sin(time * 9 + t.gapY) > -0.6 ? 1 : 0.7;
      ctx.fillRect(wx + 1, wy + 1, 2, 6);
      ctx.globalAlpha = 1;
    }
  }
}

function drawPickups() {
  for (const p of pickups) {
    const x = Math.round(p.x), y = Math.round(p.y + Math.sin(time * 4 + p.ph) * 2);
    if (p.type === 'shield') {
      ctx.globalAlpha = 0.25; pixelCircle(ctx, x, y, 8, '#7df9ff'); ctx.globalAlpha = 1;
      pixelRing(ctx, x, y, 9, '#bff8ff', time * 12);
      ctx.drawImage(SHIELD_IMG, x - 3, y - 4);
    } else {
      ctx.drawImage(GEMS[p.type].img, x - 3, y - 3);
      if (Math.sin(time * 5 + p.ph) > 0.8) { // petit éclat brillant
        ctx.fillStyle = '#ffffff'; ctx.fillRect(x + 3, y - 5, 1, 3); ctx.fillRect(x + 2, y - 4, 3, 1);
      }
    }
  }
}

function drawGround() {
  const off = Math.floor(scroll % 32);
  withBiomeFade(b => {
    for (let x = -off - 32; x < W + 32; x += 32) ctx.drawImage(b.groundTile, x, groundY);
  });
}

function drawDragon() {
  const blink = dragon.invuln > 0 && Math.floor(time * 16) % 2 === 0;
  if (!blink) {
    const seq = [0, 1, 2, 1];
    const f = state === 'dying' || state === 'over' ? 1 : seq[Math.floor(dragon.anim) % 4];
    ctx.save();
    ctx.translate(Math.round(dragon.x), Math.round(dragon.y));
    ctx.rotate(dragon.angle);
    ctx.drawImage(currentSkin().frames[f], -10, -9); // le dragon équipé
    ctx.restore();
  }
  if (dragon.shield) { // aura du bouclier
    const x = Math.round(dragon.x), y = Math.round(dragon.y);
    ctx.globalAlpha = 0.15 + 0.05 * Math.sin(time * 6); pixelCircle(ctx, x, y, 12, '#7df9ff'); ctx.globalAlpha = 1;
    pixelRing(ctx, x, y, 13, '#7df9ff', time * 20);
  }
}

function drawParticles() {
  for (const p of particles) {
    ctx.globalAlpha = clamp(p.life / p.max, 0, 1);
    ctx.fillStyle = p.color;
    ctx.fillRect(Math.round(p.x), Math.round(p.y), p.size, p.size);
  }
  ctx.globalAlpha = 1;
}

// Texte avec contour sombre (lisible sur tous les fonds)
function text(str, x, y, size = 8, color = '#fff', align = 'center') {
  ctx.font = `${size}px "Press Start 2P", monospace`;
  ctx.textAlign = align; ctx.textBaseline = 'top';
  x = Math.round(x); y = Math.round(y);
  ctx.fillStyle = '#140a24';
  for (const [ox, oy] of [[-1, 0], [1, 0], [0, -1], [0, 1], [1, 1], [2, 2]]) ctx.fillText(str, x + ox, y + oy);
  ctx.fillStyle = color;
  ctx.fillText(str, x, y);
}

function drawFloaters() {
  for (const f of floaters) {
    ctx.globalAlpha = clamp(f.life * 2, 0, 1);
    text(f.str, f.x, f.y, 8, f.color);
  }
  ctx.globalAlpha = 1;
}

// Score en haut, avec un "pop" quand il augmente
function drawScore() {
  const s = 1 + scorePop * 0.5;
  ctx.save();
  ctx.translate(Math.round(W / 2), 22);
  ctx.scale(s, s);
  text(String(score), 0, -8, 16, scorePop > 0.05 ? '#ffe680' : '#ffffff');
  ctx.restore();
}

// Bouton pixel cliquable. action = fonction appelée au clic (null = pas cliquable)
function drawButton(label, x, y, w, h, action, { color = '#ffd23f', disabled = false } = {}) {
  x = Math.round(x); y = Math.round(y);
  ctx.fillStyle = '#140a24'; ctx.fillRect(x - 1, y - 1, w + 2, h + 3);          // contour + ombre
  ctx.fillStyle = disabled ? '#6a5a88' : '#d9b56b'; ctx.fillRect(x, y, w, h);    // bordure
  ctx.fillStyle = disabled ? '#2a2238' : '#2a1645'; ctx.fillRect(x + 2, y + 2, w - 4, h - 4);
  text(label, x + w / 2, y + Math.round((h - 8) / 2), 8, disabled ? '#8a7aa8' : color);
  if (action) buttons.push({ x, y, w, h, action }); // on retient la zone pour les clics
}

// Cagnotte : petite gemme + nombre de gemmes
function drawWallet(x, y) {
  ctx.drawImage(GEMS.ruby.img, Math.round(x), Math.round(y));
  text(String(wallet), x + 10, y, 8, '#ffb3c1', 'left');
}

function drawShop() {
  ctx.fillStyle = 'rgba(15,4,36,0.55)'; ctx.fillRect(0, 0, W, H); // assombrit le décor
  text('BOUTIQUE', W / 2, 14, 16, '#ffd23f');
  drawWallet(W / 2 - (10 + String(wallet).length * 8) / 2, 38);

  const s = SKINS[shopIndex], cy = shopDragonY(), cx = Math.round(W / 2);
  const isOwned = owned.includes(s.id);

  // Halo + dragon en grand (x4) qui bat des ailes
  ctx.globalAlpha = 0.18; pixelCircle(ctx, cx, cy, 40, s.pal.w); ctx.globalAlpha = 1;
  const f = [0, 1, 2, 1][Math.floor(time * 8) % 4];
  const bob = Math.round(Math.sin(time * 3) * 3);
  ctx.drawImage(s.frames[f], cx - 40, cy - 32 + bob, 80, 64);

  // Flèches pour changer de dragon
  drawButton('<', 6, cy - 12, 24, 24, () => shopMove(-1));
  drawButton('>', W - 30, cy - 12, 24, 24, () => shopMove(1));

  text(s.name, cx, cy + 40, 8, s.pal.w);
  text((shopIndex + 1) + '/' + SKINS.length, cx, cy + 54, 8, '#8a7aa8');

  // Bouton principal selon la situation
  const bw = 120, bx = cx - bw / 2, by = cy + 70;
  if (s.id === skinId) drawButton('EQUIPE', bx, by, bw, 20, null, { disabled: true });
  else if (isOwned) drawButton('CHOISIR', bx, by, bw, 20, shopAction, { color: '#7df9ff' });
  else if (wallet >= s.price) drawButton('ACHETER ' + s.price, bx, by, bw, 20, shopAction, { color: '#7dff9a' });
  else {
    drawButton('ACHETER ' + s.price, bx, by, bw, 20, shopAction, { disabled: true });
    text('IL MANQUE ' + (s.price - wallet), cx, by + 25, 8, '#ff5d73');
  }

  drawButton('RETOUR', cx - 44, groundY - 21, 88, 18, closeShop);
}

// Écran des trophées : 4 trophées par page, flèches pour changer de page
function drawTrophies() {
  ctx.fillStyle = 'rgba(15,4,36,0.6)'; ctx.fillRect(0, 0, W, H); // assombrit le décor
  text('TROPHEES', W / 2, 12, 16, '#ffd23f');
  text(trophies.length + '/' + TROPHIES.length + ' DEBLOQUES', W / 2, 32, 8, '#c9b6ff');
  text('+' + TROPHY_REWARD + ' GEMMES CHACUN', W / 2, 44, 8, '#ffb3c1');

  const x0 = Math.round(W / 2 - 84); // colonne de 168 pixels centrée
  const start = trophyPage * TROPHIES_PER_PAGE;
  TROPHIES.slice(start, start + TROPHIES_PER_PAGE).forEach((t, i) => {
    const y = 60 + i * 30, got = trophies.includes(t.id);
    ctx.drawImage(got ? CUP_GOLD : CUP_LOCK, x0, y + 3);
    text(t.name, x0 + 14, y, 8, got ? '#ffd23f' : '#8a7aa8', 'left');
    text(t.desc, x0 + 14, y + 11, 8, got ? '#ffffff' : '#5e4f7a', 'left');
  });

  // Changement de page
  const ny = 60 + TROPHIES_PER_PAGE * 30;
  drawButton('<', W / 2 - 50, ny, 24, 18, () => trophyMove(-1));
  text((trophyPage + 1) + '/' + trophyPages(), W / 2, ny + 5, 8, '#c9b6ff');
  drawButton('>', W / 2 + 26, ny, 24, 18, () => trophyMove(1));

  drawButton('RETOUR', W / 2 - 44, groundY - 21, 88, 18, closeShop);
}

// Boutique et trophées : écrans où l'annonce attend qu'on en sorte (pour ne pas cacher les boutons)
const menuScreen = () => state === 'shop' || state === 'trophies';

// Annonce "NOUVEAU TROPHEE" : en bas pendant la partie, en haut sur les autres écrans
function drawToast() {
  const t = toasts[0];
  if (!t || menuScreen()) return;
  const appear = Math.min(1, (3 - t.life) / 0.25, t.life / 0.25); // entrée et sortie en glissant
  const w = Math.min(W - 12, 168), h = 22; // assez fin pour passer au-dessus de GAME OVER
  const x = Math.round((W - w) / 2);
  const playing = state === 'play' || state === 'dying';
  const y = Math.round(playing ? groundY - 28 + (1 - appear) * 36 : 2 - (1 - appear) * 30);
  drawPanel(x, y, w, h);
  ctx.drawImage(CUP_GOLD, x + 6, y + 7);
  text('NOUVEAU TROPHEE', x + 20, y + 3, 8, '#ffb3c1', 'left');
  text(t.trophy.name, x + 20, y + 12, 8, '#ffd23f', 'left');
}

function drawTitle() {
  drawWallet(8, 8);
  const ty = Math.round(H * 0.15 + Math.sin(time * 2) * 2);
  text('FLAPPY', W / 2, ty, 16, '#ffd23f');
  text('DRAGON', W / 2, ty + 22, 16, '#ff7b54');
  text('V1.3', W / 2, ty + 44, 8, '#c9b6ff'); // numéro de version
  const py = Math.round(H * 0.62);
  if (Math.floor(time * 2) % 2 === 0) text('APPUIE POUR JOUER', W / 2, py, 8, '#ffffff');
  if (best > 0) text('MEILLEUR: ' + best, W / 2, py + 16, 8, '#c9b6ff');
  // Deux boutons côte à côte : boutique et trophées
  drawButton('BOUTIQUE', W / 2 - 80, py + 30, 76, 18, openShop);
  drawButton('TROPHEES', W / 2 + 4, py + 30, 76, 18, openTrophies);
  text('(C) 2026 KXZEDMAA', W / 2, groundY - 14, 8, '#ffd23f'); // signature de l'auteur
  text('CLIC/ESPACE/TOUCHER', W / 2, groundY + 10, 8, '#e0d4ff');
}

// Cadre style "parchemin pixel"
function drawPanel(x, y, w, h) {
  ctx.fillStyle = '#140a24'; ctx.fillRect(x - 2, y - 2, w + 4, h + 4);
  ctx.fillStyle = '#d9b56b'; ctx.fillRect(x, y, w, h);
  ctx.fillStyle = '#2a1645'; ctx.fillRect(x + 2, y + 2, w - 4, h - 4);
  ctx.fillStyle = '#3a2260'; ctx.fillRect(x + 2, y + 2, w - 4, 2);
  ctx.fillStyle = '#fff3c4';
  for (const [a, b] of [[x + 4, y + 4], [x + w - 6, y + 4], [x + 4, y + h - 6], [x + w - 6, y + h - 6]]) ctx.fillRect(a, b, 2, 2);
}

const medalColor = m => (m.name === 'LEGENDAIRE' ? `hsl(${(time * 140) % 360}, 90%, 72%)` : m.color);

function drawMedal(cx, cy, m) {
  cx = Math.round(cx); cy = Math.round(cy);
  // ruban
  ctx.fillStyle = '#c0392b'; ctx.fillRect(cx - 7, cy - 22, 5, 10);
  ctx.fillStyle = '#3d7be0'; ctx.fillRect(cx + 2, cy - 22, 5, 10);
  if (!m) { // pas de médaille
    pixelCircle(ctx, cx, cy, 13, '#1d1030');
    pixelCircle(ctx, cx, cy, 11, '#3d2c55');
    text('?', cx + 1, cy - 3, 8, '#8a7aa8');
    return;
  }
  const col = medalColor(m), legend = m.name === 'LEGENDAIRE';
  if (legend) { ctx.globalAlpha = 0.25 + 0.15 * Math.sin(time * 4); pixelCircle(ctx, cx, cy, 18, col); ctx.globalAlpha = 1; }
  pixelCircle(ctx, cx, cy, 13, m.dark);
  pixelCircle(ctx, cx, cy, 11, col);
  ctx.globalAlpha = 0.4; pixelCircle(ctx, cx - 4, cy - 4, 3, '#ffffff'); ctx.globalAlpha = 1; // reflet
  drawPixels(ctx, STAR_ROWS, cx - 3, cy - 3, { d: m.dark });
  if (legend) { // étincelles qui tournent autour
    ctx.fillStyle = '#ffffff';
    for (let i = 0; i < 4; i++) {
      const a = time * 2 + (i * Math.PI) / 2;
      const sx = Math.round(cx + Math.cos(a) * 19), sy = Math.round(cy + Math.sin(a) * 19);
      ctx.fillRect(sx - 1, sy, 3, 1); ctx.fillRect(sx, sy - 1, 1, 3);
    }
  }
}

function drawGameOver() {
  const e = Math.min(1, stateTime / 0.45), slide = Math.pow(1 - e, 3) * H; // le panneau glisse
  const pw = Math.min(W - 16, 172), ph = 128;
  const px = Math.round((W - pw) / 2), py = Math.round(H * 0.5 - ph / 2 - 10 + slide);
  text('GAME OVER', W / 2, py - 28, 16, '#ff5d73');
  drawPanel(px, py, pw, ph);
  drawMedal(px + 30, py + 44, medal);
  const rx = px + pw - 10;
  text('SCORE', rx, py + 12, 8, '#c9b6ff', 'right');
  text(String(score), rx, py + 24, 16, '#ffffff', 'right');
  text('MEILLEUR', rx, py + 46, 8, '#c9b6ff', 'right');
  text(String(best), rx, py + 58, 16, newBest ? '#ffe680' : '#ffffff', 'right');
  text(medal ? medal.name : 'AUCUNE MEDAILLE', px + pw / 2, py + 84, 8, medal ? medalColor(medal) : '#8a7aa8');
  text('GEMMES +' + runGems, px + pw / 2, py + 98, 8, '#ffb3c1');
  if (newBest && Math.floor(time * 4) % 2 === 0) text('NOUVEAU RECORD !', px + pw / 2, py + 112, 8, '#ffe680');
  if (stateTime > 0.7) {
    if (Math.floor(time * 2) % 2 === 0) text('APPUIE POUR REJOUER', W / 2, py + ph + 12, 8, '#ffffff');
    // Deux boutons côte à côte sous le panneau : menu principal et boutique
    const bw = 76, gap = 8, bx = Math.round(W / 2 - bw - gap / 2), by = py + ph + 26;
    drawButton('MENU', bx, by, bw, 18, goMenu);
    drawButton('BOUTIQUE', bx + bw + gap, by, bw, 18, openShop);
  }
}

function draw() {
  ctx.fillStyle = '#0f0424'; ctx.fillRect(0, 0, W, H);

  // Tremblement d'écran : on décale tout le monde
  ctx.save();
  if (shake > 0) ctx.translate(Math.round(rand(-shake, shake)), Math.round(rand(-shake, shake)));

  drawSky();
  drawStars();
  drawMoon();
  drawLayer('mountains', 0.1);  // très lent (loin)
  drawLayer('castles', 0.25);
  drawLayer('trees', 0.5);      // plus rapide (proche)
  drawAmbient();
  drawTowers();
  drawPickups();
  drawGround();
  if (state !== 'shop' && state !== 'trophies') drawDragon(); // dans la boutique, on montre le grand dragon à la place
  drawParticles();
  drawFloaters();
  ctx.restore();

  // Interface (ne tremble pas). Les boutons sont redessinés -> on vide la liste
  buttons = [];
  if (state === 'play' || state === 'dying') { drawScore(); drawBanner(); }
  else if (state === 'title') drawTitle();
  else if (state === 'over') drawGameOver();
  else if (state === 'shop') drawShop();
  else if (state === 'trophies') drawTrophies();
  drawToast();

  // Flash blanc à la mort
  if (flash > 0) { ctx.fillStyle = `rgba(255,255,255,${flash * 0.8})`; ctx.fillRect(0, 0, W, H); }
}

/* ---------- 12. Boucle principale (pas de temps fixe = même vitesse partout) ---------- */
const STEP = 1 / 60;
let last = performance.now(), acc = 0;
function frame(now) {
  acc += Math.min(0.1, (now - last) / 1000); // évite un saut énorme après une pause d'onglet
  last = now;
  while (acc >= STEP) { update(STEP); acc -= STEP; }
  draw();
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);

/* ---------- 13. Contrôles ---------- */
canvas.addEventListener('pointerdown', e => {
  e.preventDefault();
  // Convertit la position du doigt / de la souris en pixels "jeu"
  const r = canvas.getBoundingClientRect();
  press((e.clientX - r.left) * W / r.width, (e.clientY - r.top) * H / r.height);
});
window.addEventListener('keydown', e => {
  if (e.code === 'KeyM') { toggleMute(); return; }
  // Clavier dans la boutique : flèches pour choisir, Espace/Entrée pour acheter, Échap/B pour sortir
  if (state === 'shop') {
    if (e.code === 'ArrowLeft') shopMove(-1);
    else if (e.code === 'ArrowRight') shopMove(1);
    else if (e.code === 'Space' || e.code === 'Enter') { e.preventDefault(); if (!e.repeat) shopAction(); }
    else if (e.code === 'Escape' || e.code === 'KeyB') closeShop();
    return;
  }
  // Clavier dans les trophées : flèches pour changer de page, Échap/T pour sortir
  if (state === 'trophies') {
    if (e.code === 'ArrowLeft') trophyMove(-1);
    else if (e.code === 'ArrowRight') trophyMove(1);
    else if (e.code === 'Escape' || e.code === 'KeyT') closeShop();
    return;
  }
  if (e.code === 'KeyT' && state === 'title') { Sound.init(); openTrophies(); return; } // touche T = trophées
  if (e.code === 'Space' || e.code === 'ArrowUp' || e.code === 'KeyW') {
    e.preventDefault();
    if (!e.repeat) press();
  } else if (e.code === 'KeyB' && (state === 'title' || (state === 'over' && stateTime > 0.7))) {
    Sound.init(); openShop();   // touche B = boutique
  } else if (e.code === 'Escape' && state === 'over' && stateTime > 0.7) {
    goMenu();                   // touche Échap = menu principal
  }
});

// Bouton son
const muteBtn = document.getElementById('mute');
function refreshMute() {
  muteBtn.textContent = Sound.muted ? 'SON OFF' : 'SON ON';
  muteBtn.classList.toggle('off', Sound.muted);
  muteBtn.setAttribute('aria-label', Sound.muted ? 'Remettre le son' : 'Couper le son');
}
function toggleMute() {
  Sound.muted = !Sound.muted;
  Music.setMuted(Sound.muted);
  save('flappyDragonMuted', Sound.muted ? 1 : 0);
  refreshMute();
}
muteBtn.addEventListener('click', () => { Sound.init(); toggleMute(); muteBtn.blur(); });
Sound.muted = loadNum('flappyDragonMuted') === 1;
refreshMute();

/* ---------- 14. Plein écran ---------- */
const fsBtn = document.getElementById('fullscreen');
const iosTip = document.getElementById('ios-tip');
const root = document.documentElement;
// Le navigateur sait-il mettre une page en plein écran ? (non sur iPhone)
const canFullscreen = !!(root.requestFullscreen || root.webkitRequestFullscreen);
const isFullscreen = () => !!(document.fullscreenElement || document.webkitFullscreenElement);
// Déjà lancé comme une appli depuis l'écran d'accueil ? Alors le bouton est inutile
const isInstalledApp = window.matchMedia('(display-mode: fullscreen), (display-mode: standalone)').matches
  || window.navigator.standalone === true;

function refreshFullscreen() {
  fsBtn.textContent = isFullscreen() ? 'QUITTER' : 'PLEIN ECRAN';
  fsBtn.setAttribute('aria-label', isFullscreen() ? 'Quitter le plein écran' : 'Plein écran');
}
function toggleFullscreen() {
  if (!canFullscreen) { iosTip.classList.remove('hidden'); return; } // iPhone : on montre l'astuce
  if (isFullscreen()) {
    (document.exitFullscreen || document.webkitExitFullscreen).call(document);
  } else {
    const req = root.requestFullscreen || root.webkitRequestFullscreen;
    const p = req.call(root);
    if (p && p.catch) p.catch(() => {}); // refusé par le navigateur : on ne fait rien
  }
}
if (isInstalledApp) fsBtn.classList.add('hidden');
fsBtn.addEventListener('click', () => { Sound.init(); toggleFullscreen(); fsBtn.blur(); });
document.getElementById('ios-tip-close').addEventListener('click', () => iosTip.classList.add('hidden'));
document.addEventListener('fullscreenchange', refreshFullscreen);
document.addEventListener('webkitfullscreenchange', refreshFullscreen);
window.addEventListener('keydown', e => { if (e.code === 'KeyF') toggleFullscreen(); }); // touche F
refreshFullscreen();

// Pré-charge la police pour que le texte du canvas l'utilise vite
if (document.fonts && document.fonts.load) document.fonts.load('16px "Press Start 2P"');
