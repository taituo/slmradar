// slmradar sky: a smoggy city at dusk, ordered-dithered (Bayer 8×8) on a low-res canvas.
// Haze, a far ziggurat, towers with a few lit windows, two slow searchlights and rain.
// ~12 fps, stops when the tab is hidden, one still frame for prefers-reduced-motion.
(() => {
  const MOODS = {
    rain: { jp: '酸性雨', en: 'Acid rain', win: '#e8b66a',
      ramp: ['#040608', '#090e12', '#0f181d', '#172429', '#243437', '#414a45', '#86714f', '#d9a35b'] },
    dusk: { jp: '夕霧', en: 'Dusk fog', win: '#f0b070',
      ramp: ['#060406', '#10090b', '#1c0e0f', '#2c1412', '#461b15', '#762c1b', '#bd522b', '#eda066'] },
    dawn: { jp: '夜明け', en: 'Dawn', win: '#f2e3c0',
      ramp: ['#05070a', '#0b1117', '#131c25', '#1e2a35', '#33434c', '#5b686a', '#a6a291', '#e7dfcd'] }
  };
  const ORDER = Object.keys(MOODS);
  const B8 = [0, 32, 8, 40, 2, 34, 10, 42, 48, 16, 56, 24, 50, 18, 58, 26, 12, 44, 4, 36, 14, 46, 6, 38, 60, 28, 52, 20, 62, 30, 54, 22,
    3, 35, 11, 43, 1, 33, 9, 41, 51, 19, 59, 27, 49, 17, 57, 25, 15, 47, 7, 39, 13, 45, 5, 37, 63, 31, 55, 23, 61, 29, 53, 21].map(v => (v + .5) / 64);
  const SCALE = 3; // CSS px per dither pixel

  const h32 = (x, y) => { let h = (x * 374761393 + y * 668265263) | 0; h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };
  const sm = t => t * t * (3 - 2 * t);
  function noise(x, y) {
    const xi = Math.floor(x), yi = Math.floor(y), xf = sm(x - xi), yf = sm(y - yi);
    const a = h32(xi, yi), b = h32(xi + 1, yi), c = h32(xi, yi + 1), d = h32(xi + 1, yi + 1);
    return a + (b - a) * xf + (c - a) * yf + (a - b - c + d) * xf * yf;
  }
  const rgb = h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16));
  const u32 = h => { const [r, g, b] = rgb(h); return (255 << 24) | (b << 16) | (g << 8) | r; };

  function init() {
    const cv = document.querySelector('canvas.haze');
    if (!cv) return;
    const ctx = cv.getContext('2d');
    const root = document.documentElement;
    const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
    let W = 0, H = 0, img, px, layer, win, mood, P, WIN, timer = 0;

    function setMood(name) {
      mood = MOODS[name] ? name : 'rain';
      root.dataset.mood = mood;
      P = MOODS[mood].ramp.map(u32); WIN = u32(MOODS[mood].win);
      const b = document.querySelector('.mood');
      if (b) { b.querySelector('.mood-jp').textContent = MOODS[mood].jp; b.querySelector('.mood-en').textContent = MOODS[mood].en; }
      try { localStorage.setItem('slm-mood', mood); } catch (e) {}
    }

    // Static city: for each pixel, which layer (0 sky, 1 far, 2 ziggurat, 3 mid, 4 near) and window mask.
    function build() {
      W = Math.max(80, Math.ceil(innerWidth / SCALE)); H = Math.max(60, Math.ceil(innerHeight / SCALE));
      cv.width = W; cv.height = H;
      img = ctx.createImageData(W, H); px = new Uint32Array(img.data.buffer);
      layer = new Uint8Array(W * H); win = new Uint8Array(W * H);
      const tops = (seed, base, spread, minW, maxW) => {
        const t = new Float32Array(W); let x = 0, k = 0;
        while (x < W) {
          const w = minW + Math.floor(h32(seed, k) * (maxW - minW)), top = base - h32(k, seed) * spread;
          const spire = h32(seed + 7, k) > .82;
          for (let i = 0; i < w && x < W; i++, x++) t[x] = top + (spire && Math.abs(i - w / 2) > 1 ? 6 : 0);
          k++;
        }
        return t;
      };
      const far = tops(11, H * .70, H * .16, 3, 9), mid = tops(23, H * .80, H * .26, 5, 14), near = tops(37, H * .93, H * .30, 8, 22);
      const zx = W * .70, zw = W * .30, ztop = H * .44, zbase = H * .74, steps = 7;
      for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
        const i = y * W + x;
        let L = 0;
        if (y > far[x]) L = 1;
        const zs = (y - ztop) / (zbase - ztop);
        if (zs > 0 && zs < 1) { const half = zw * (.16 + .84 * Math.ceil(zs * steps) / steps) / 2; if (Math.abs(x - zx) < half) L = 2; }
        if (y > mid[x]) L = 3;
        if (y > near[x]) L = 4;
        layer[i] = L;
        if ((L === 3 || L === 4) && (x & 1) === 0 && y % 3 === 0 && h32(x >> 1, y) > (L === 4 ? .955 : .972)) win[i] = 1;
        if (L === 2 && y % 4 === 0 && h32(x, y >> 2) > .55) win[i] = 2;
      }
      cv.style.width = W * SCALE + 'px'; cv.style.height = H * SCALE + 'px';
    }

    function frame(t) {
      const hz = .70 * H, beams = [[W * .24, -.9 + Math.sin(t * .11) * .45], [W * .58, -2.1 + Math.sin(t * .07 + 2) * .4]];
      const rainV = t * 55;
      for (let y = 0; y < H; y++) {
        const u = (y - hz) / H;
        const glow = .62 * Math.exp(-(u / .16) * (u / .16)) + .05 * (y / H);
        for (let x = 0; x < W; x++) {
          const i = y * W + x, L = layer[i];
          let v;
          const fog = noise(x * .018 + t * .025, y * .06) * .55 + noise(x * .05 - t * .04, y * .12) * .25;
          if (L === 0) v = glow * (.7 + .5 * fog);
          else if (L === 1) v = .20 + .12 * fog;
          else if (L === 2) v = .14 + .06 * fog;
          else if (L === 3) v = .07 + .05 * fog * (1 - y / H);
          else v = .015;
          if (L < 3) for (const [ox, a] of beams) {
            const dx = x - ox, dy = y - H, ang = Math.atan2(dy, dx), d = Math.hypot(dx, dy);
            const off = Math.abs(ang - a);
            if (off < .07) v += (1 - off / .07) * .22 * Math.max(0, 1 - d / (H * 1.1));
          }
          const col = x + ((y * .35) | 0), seed = h32(col, 3);
          const ry = y + rainV * (.8 + seed * .4) + seed * 997;
          if (h32(col, (ry / 11) | 0) > .975 && ry % 11 < 3) v += L === 4 ? .05 : .09;
          const n = P.length, q = Math.min(1, Math.max(0, v)) * (n - 1), k = q | 0;
          let c = P[(q - k > B8[(y & 7) * 8 + (x & 7)]) ? Math.min(k + 1, n - 1) : k];
          const w = win[i];
          if (w === 1 && h32(i, (t * .3 + h32(i, 9) * 40) | 0) > .04) c = WIN;
          else if (w === 2 && B8[(y & 7) * 8 + (x & 7)] < .35) c = P[5];
          px[i] = c;
        }
      }
      ctx.putImageData(img, 0, 0);
    }

    let t0 = performance.now();
    function loop() {
      if (document.hidden) { timer = 0; return; }
      frame((performance.now() - t0) / 1000);
      timer = setTimeout(() => requestAnimationFrame(loop), 1000 / 12);
    }
    function start() { if (still) { frame(4); return; } if (!timer) loop(); }

    let saved = 'rain';
    try { saved = localStorage.getItem('slm-mood') || root.dataset.mood || 'rain'; } catch (e) {}
    setMood(saved);
    build(); start();
    let rt;
    addEventListener('resize', () => { clearTimeout(rt); rt = setTimeout(() => { build(); if (still) frame(4); }, 200); });
    document.addEventListener('visibilitychange', () => { if (!document.hidden) start(); });
    const btn = document.querySelector('.mood');
    btn && btn.addEventListener('click', () => { setMood(ORDER[(ORDER.indexOf(mood) + 1) % ORDER.length]); if (still) frame(4); });
  }
  document.readyState === 'loading' ? document.addEventListener('DOMContentLoaded', init) : init();
})();
