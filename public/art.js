import { plans, gallery, lookFor, pets } from './floors.js';
// Original sprites and room tiles. All drawing happens on an integer pixel grid.
const ink = '#382741',
  wood = '#955047',
  light = '#ffd28c';
let g,
  seed = 17;
const rand = (n) => (seed = (seed * 16807) % 2147483647) % n;
function r(x, y, w, h, c) {
  g.fillStyle = c;
  g.fillRect(x, y, w, h);
}
function box(x, y, w, h, c, b = ink, t = 1) {
  r(x, y, w, h, b);
  r(x + t, y + t, w - t * 2, h - t * 2, c);
}
function round(x, y, w, h, c, k = 2) {
  r(x + k, y, w - 2 * k, h, c);
  r(x, y + k, w, h - 2 * k, c);
  if (k > 1) r(x + 1, y + 1, w - 2, h - 2, c);
}
function oval(x, y, w, h, c) {
  for (let dy = -h; dy <= h; dy++) {
    const l = Math.round(w * Math.sqrt(1 - (dy * dy) / (h * h)));
    r(x - l, y + dy, l * 2 + 1, 1, c);
  }
}
function at(x, y, draw, scale = 1) {
  g.save();
  g.translate(x, y);
  g.scale(scale, Math.abs(scale));
  draw();
  g.restore();
}
const hair = [
  ['#41213b', '#763449', '#b7544e'],
  ['#222039', '#393251', '#59597a'],
  ['#813828', '#d86433', '#ffb04e'],
  ['#342540', '#663e73', '#ae70aa'],
  ['#845337', '#e29a42', '#ffdc74'],
  ['#24304a', '#294c62', '#368685'],
  ['#673534', '#945039', '#c67748'],
  ['#504662', '#888499', '#dddce0'],
];
const skins = [
  ['#ffca94', '#df815c'],
  ['#ffdbab', '#ed9369'],
  ['#aa5c47', '#804038'],
  ['#e89b64', '#b85c44'],
  ['#c77c50', '#98453c'],
];
const coats = [
  ['#6346bc', '#a07aff'],
  ['#207982', '#51c2bc'],
  ['#bc4952', '#ff8175'],
  ['#2761b6', '#68a9ff'],
  ['#bd6726', '#ffbd40'],
  ['#963e73', '#f688ae'],
  ['#446946', '#91bc60'],
];
export function outfit(n) {
  return ['#e4dbff', '#caf1ec', '#ffe3d0', '#dfe9ff', '#fff1bf', '#fadaed', '#e2f3d4'][n % 7];
}
function person(n, blink = false, typing = 0) {
  const style = n % 6,
    glasses = style === 1 || style === 4,
    bun = style === 0;
  const [dark, mid, shine] = hair[n % hair.length];
  const [skin, shade] = skins[n % skins.length],
    [coat, lapel] = coats[n % 7];
  if (bun) {
    round(5, 0, 11, 9, ink);
    round(6, 1, 9, 7, mid);
    r(8, 1, 5, 1, shine);
    r(6, 5, 9, 2, lapel);
  }
  const top = bun ? 4 : 3;
  round(2, top + 2, 18, style % 2 ? 13 : 20, ink, 3);
  round(3, top + 2, 16, style % 2 ? 12 : 19, dark);
  round(2, 20, 18, 10, ink, 3);
  round(3, 21, 16, 9, coat);
  r(4, 22, 14, 2, lapel);
  r(8, 20, 6, 6, '#fffae6');
  r(9, 20, 4, 3, shade);
  r(10, 25, 2, 4, '#fff1cf');
  for (let i = 0; i < 4; i++) {
    r(6 + i, 22 + i, 2, 2, lapel);
    r(14 - i, 22 + i, 2, 2, lapel);
  }
  r(6, 27, 1, 3, ink);
  r(15, 27, 1, 3, ink);
  round(4, 7, 14, 15, ink, 3);
  round(3, 13, 16, 5, ink);
  r(4, 14, 14, 3, shade);
  round(5, 9, 12, 12, shade, 3);
  round(5, 9, 12, 11, skin, 3);
  r(6, 11, 10, 1, shade);
  for (const i of [7, 13]) {
    r(i, 13, 2, 1, dark);
    r(i, 15, 2, blink ? 1 : 2, ink);
    if (!blink) r(i, 15, 1, 1, '#fff9de');
    r(i + (i === 7 ? -1 : 1), 17, 2, 1, '#ee866b');
    if (glasses) {
      r(i - 2, 14, 6, 1, ink);
      r(i - 1, 17, 4, 1, ink);
      r(i - 2, 15, 1, 2, ink);
      r(i + 3, 15, 1, 2, ink);
    }
  }
  if (glasses) r(10, 14, 2, 1, ink);
  r(10, 18, 2, 1, '#913e48');
  round(3, top, 16, 8, ink, 3);
  round(4, top + 1, 14, 6, mid, 2);
  r(5, top + 3, 12, 4, mid);
  r(4, top + 4, 2, 6, mid);
  r(7, top + 2, 5, 1, shine);
  r(5, top + 3, 3, 1, shine);
  if (style === 1 || style === 3 || style === 5) {
    r(3, 5, 3, 4, mid);
    r(6, 3, 4, 2, ink);
    r(13, 4, 5, 2, ink);
    r(6, 5, 10, 2, mid);
    r(5, 7, 4, 5, dark);
    r(8, 8, 3, 3, dark);
    r(13, 9, 4, 2, dark);
    r(16, 9, 2, 5, dark);
    if (style === 3) {
      r(2, 7, 18, 3, coat);
      r(3, 6, 15, 2, lapel);
      r(14, 8, 7, 2, ink);
    }
    if (style === 5) r(9, 19, 4, 2, mid);
  } else {
    for (let i = 0; i < 4; i++) {
      r(5 + 2 * i, 11 - i, 3, 2, dark);
      r(14 + i, 9 + i, 2, 2, dark);
    }
    r(4, 11, 1, 8, mid);
    r(17, 12, 1, 7, mid);
    r(4, 17, 1, 2, '#ffe582');
    r(17, 17, 1, 2, '#ffe582');
    if (style === 2) {
      r(5, 9, 12, 3, mid);
      r(7, 11, 1, 2, dark);
      r(13, 11, 1, 2, dark);
    }
    if (style === 4) {
      round(0, 9, 4, 10, dark);
      round(18, 9, 4, 10, dark);
    }
  }
  if (typing)
    for (const x of [5, 14]) round(x, 26 - (typing === (x === 5 ? 1 : 2) ? 1 : 0), 4, 3, skin, 1);
}
export function avatar(canvas, n) {
  canvas.width = 30;
  canvas.height = 30;
  g = canvas.getContext('2d');
  r(0, 0, 30, 30, outfit(n));
  at(4, 2, () => person(n));
}
const pot = document.createElement('canvas');
pot.width = 32;
pot.height = 36;
function plant(x, y, s = 1, flower = false) {
  // Scale the whole sprite with nearest-neighbor sampling to keep the edges crisp.
  const target = g;
  g = pot.getContext('2d');
  g.clearRect(0, 0, 32, 36);
  at(16, 32, () => {
    oval(0, 0, 10, 2, '#60384744');
    box(-6, -11, 13, 12, '#d47753', '#613947');
    r(-5, -9, 3, 8, '#ffb36d');
    r(4, -8, 2, 8, '#b65342');
    box(-8, -12, 17, 4, '#ffac69', '#613947');
    r(-6, -11, 9, 1, '#ffe29c');
    for (let i = 0; i < 8; i++) {
      const a = rand(19) - 9,
        b = -14 - rand(12);
      for (let j = -11; j > b; j--) r(Math.round((a * (j + 11)) / (b + 11)), j, 1, 1, '#336253');
      oval(a, b, 4, 3, '#234446');
      oval(a, b - 1, 3, 2, i % 2 ? '#409960' : '#67b951');
      r(a - 2, b - 2, 3, 1, '#b7e56f');
      if (flower && i % 2) {
        round(a - 2, b - 4, 5, 5, '#e85563', 1);
        r(a, b - 2, 2, 2, '#fff38c');
      }
    }
  });
  g = target;
  g.imageSmoothingEnabled = false;
  g.drawImage(
    pot,
    x - Math.round(16 * s),
    y - Math.round(32 * s),
    Math.round(32 * s),
    Math.round(36 * s),
  );
}
const skies = [
  ['#80cefa', '#9fc3e6', '#c3dff4', '#fffceb'],
  ['#ffa881', '#b78099', '#ffdea3', '#fff1c7'],
  ['#393b77', '#404374', '#ffdf87', '#907caf'],
  ['#5ed6cc', '#6194a7', '#bdeed7', '#fffceb'],
  ['#b699ec', '#9083be', '#ffcebd', '#fee1ea'],
];
function windowPane(x, sky) {
  at(x, 0, () => {
    box(-2, -3, 108, 67, '#d59169', '#905247', 2);
    const [air, city, lights, cloud] = skies[sky];
    box(1, -2, 102, 64, air, '#6f4860', 2);
    for (let y = 3; y < 55; y += 6)
      r(3, y, 98, 6, 'rgba(255,255,255,' + y / (sky === 2 ? 340 : 90) + ')');
    for (let i = 0; i < 7; i++) {
      if (sky === 2) {
        r(5 + rand(90), 13 + rand(22), 2, 2, '#fff6de');
        continue;
      }
      const a = 8 + rand(69),
        b = 7 + rand(25);
      r(a, b, 20, 3, cloud);
      r(a + 4, b - 3, 11, 4, cloud);
      r(a + 6, b - 5, 5, 3, cloud);
    }
    for (let i = 3; i < 99; i += 10) {
      const h = 9 + rand(22);
      r(i, 59 - h, 8, h, city);
      r(i + 2, 56 - h, 4, 4, city);
      for (let j = 61 - h; j < 55; j += 4) r(i + 1, j, 5, 2, lights);
    }
    for (let i = 5; i < 100; i += 6) {
      oval(i, 54, 5, rand(7) + 2, '#72b598');
      oval(i, 57, 5, rand(7) + 1, '#439b85');
    }
    for (let i = 0; i < 28; i++) {
      r(4 + i, 37 - i, 7, 1, '#ffffff40');
      r(56 + i, 43 - i, 3, 1, '#ffffff55');
    }
    for (let i of [33, 68]) {
      r(i, 0, 5, 60, '#a96953');
      r(i, 0, 3, 60, '#ffdfac');
    }
    r(2, 22, 100, 3, '#bb805f');
    r(2, 22, 100, 2, '#ffe6bd');
    for (let i = 0; i < 3; i++) {
      r(-3, 4 * i, 110, 4, '#ae654f');
      r(-3, 4 * i, 110, 3, '#ffc884');
      r(-2, 4 * i, 108, 1, '#ffe3a2');
    }
    box(-5, 59, 114, 7, '#d38459', '#744352');
    r(-4, 60, 112, 3, '#ffcd83');
    for (let i = 0; i < 7; i++) {
      const a = rand(12) - 3;
      for (let j = 0; j < rand(6) + 3; j++) {
        const b = j * 4,
          q = a + rand(4);
        round(q, b, 5, 5, '#287059', 1);
        r(q, b, 3, 2, '#91cd57');
      }
    }
  });
}
function shelf(x, y, w) {
  box(x, y, w, 6, '#be704b', '#69404a');
  r(x + 1, y + 1, w - 2, 2, '#ffd08a');
  for (let i of [x + 3, x + w - 7]) r(i, y + 6, 4, 4, '#945648');
}
const spines = ['#ed7461', '#5c83c4', '#ffbc44', '#45a69d', '#955b94', '#ebe0bc'];
function books(x, y, n) {
  for (let i = 0; i < n; i++) {
    const h = 10 + rand(8);
    box(x + i * 5, y - h, 6, h, spines[rand(6)], '#694050');
    r(x + i * 5 + 1, y - 4, 4, 1, '#fff4c5');
  }
}
function cabinet(x, y) {
  box(x, y, 48, 53, '#a85e48', '#643746', 2);
  for (const j of [y + 3, y + 25]) {
    box(x + 3, j, 42, 22, '#623f4b', '#6d3c41');
    books(x + 5, j + 20, 7);
    shelf(x - 1, j + 20, 50);
  }
  shelf(x - 2, y - 2, 52);
  plant(x + 12, y - 2);
}
const themes = [
  ['#f6c99a', '#edb98d', '#ffdaa6', '#df7562', '#ff9a73'],
  ['#b6ded4', '#97cabb', '#d8efe0', '#3c8d91', '#69bbba'],
  ['#ddccf6', '#c3aee9', '#eee4ff', '#805eb1', '#b599dc'],
  ['#b8d3f2', '#9cb9e6', '#d9eaff', '#456bb1', '#799edf'],
  ['#f5c1bd', '#e7a39e', '#ffdfce', '#aa5363', '#e7898f'],
  ['#f9e397', '#e2b459', '#fff0c0', '#966036', '#df9050'],
  ['#accaca', '#8ba4ae', '#e9f1d6', '#35665e', '#6fb489'],
  ['#e7bcce', '#c495b0', '#fff2ef', '#733d67', '#ce80b2'],
];
function painting(x, scene, theme) {
  at(x, 10, () => {
    r(-7, 0, 86, 51, '#42244035');
    box(-7, -6, 86, 54, '#ffdd9f', ink, 2);
    box(-4, -3, 80, 48, '#fff4d8', wood, 1);
    r(
      0,
      0,
      72,
      42,
      ['#8f91e8', '#323068', '#66bdd4', '#ffaf74', '#97e2de', '#563b88', '#77c7eb', '#81ccf5'][
        scene
      ],
    );
    if (scene === 0 || scene === 3 || scene === 4) {
      const desert = scene === 3,
        lake = scene === 4;
      r(0, 11, 72, 31, lake ? '#ffefb6' : desert ? '#ff8659' : '#ffb69f');
      oval(desert ? 19 : 51, 14, 8, 8, '#ffec9a');
      for (let i = 0; i < 72; i++) {
        const h = desert
          ? i > 29 && i < 53
            ? 20
            : i > 24 && i < 62
              ? 14
              : 8
          : Math.max(
              4,
              22 - Math.floor(Math.abs(i - 21) * 0.84),
              16 - Math.floor(Math.abs(i - 60) * 0.74),
            );
        r(i, 32 - h, 1, h, lake ? '#4a939b' : desert ? '#c95342' : '#855493');
        if (!lake && !desert && h > 17) r(i, 32 - h, 1, Math.floor((h - 15) / 2), '#fff4e2');
        r(
          i,
          29 - Math.floor(4 * Math.cos(i / 9)),
          1,
          9,
          lake ? '#26567d' : desert ? '#8e383a' : '#483877',
        );
      }
      r(0, 32, 72, 10, lake ? '#46baba' : desert ? '#ed9957' : '#574483');
      for (let i = 0; i < 15; i++) r(rand(66), 33 + rand(8), rand(5) + 1, 1, '#ffeaa282');
      if (desert) {
        for (const a of [8, 60]) {
          r(a, 18, 4, 24, '#543249');
          r(a - 5, 23, 3, 8, '#543249');
          r(a - 4, 28, 13, 3, '#543249');
          r(a + 6, 20, 3, 10, '#543249');
        }
      } else if (lake)
        for (const a of [6, 16, 56, 64]) {
          for (let j = 0; j < 5; j++) r(a - j - 1, 16 + j * 3, 3 + j * 2, 4, '#164c4a');
          r(a, 27, 2, 9, '#164c4a');
        }
    } else if (scene === 1 || scene === 5) {
      for (let i = 0; i < 24; i++) r(1 + rand(69), rand(21), 1 + rand(2), 1, '#ffe8c4');
      oval(50, 11, 8, 8, '#fff4b4');
      oval(47, 8, 7, 7, scene === 1 ? '#323068' : '#563b88');
      r(0, 26, 72, 16, '#2378a5');
      for (let i = 0; i < 10; i++) r(49 - rand(9), 26 + i * 2, 5 + rand(8), 1, '#ffdb88');
      if (scene === 1) {
        for (let i = 0; i < 31; i++) r(i, 30 + Math.floor(i / 4), 1, 12, '#1d3351');
        r(9, 11, 8, 23, '#fff0cd');
        r(9, 19, 8, 6, '#eb6751');
        r(7, 10, 12, 3, '#1d223d');
        r(10, 6, 6, 4, '#ffe564');
        r(8, 4, 10, 2, '#ef7956');
        for (let i = 0; i < 26; i++)
          r(16 + i, 8 - Math.floor(i / 7), 1, 1 + Math.floor(i / 3), '#fff69973');
      } else
        for (let i = 0; i < 72; i += 8) {
          const y = 11 + rand(17);
          r(i, y, 8, 42 - y, i % 3 ? '#22244a' : '#312858');
          for (let j = y + 2; j < 40; j += 4)
            for (const a of [1, 5]) if (rand(3)) r(i + a, j, 2, 2, rand(2) ? '#fe9683' : '#6be3ee');
        }
    } else if (scene === 2) {
      r(0, 30, 72, 12, '#28715e');
      for (const [a, b] of [
        [13, 15],
        [55, 14],
        [33, 25],
        [58, 32],
      ]) {
        r(a - 1, b, 3, 42 - b, '#265d53');
        oval(a - 5, Math.min(39, b + 8), 5, 2, '#509352');
        for (const [dx, dy] of [
          [6, 0],
          [4, -4],
          [0, -6],
          [-4, -4],
          [-6, 0],
          [-4, 4],
          [0, 6],
          [4, 4],
        ])
          oval(a + dx, b + dy, 3, 3, '#ffd236');
        oval(a, b, 5, 5, '#713734');
        r(a - 3, b - 3, 5, 2, '#b86828');
      }
    } else if (scene === 6) {
      oval(14, 11, 7, 7, '#fff2a0');
      r(0, 22, 72, 20, '#2373a0');
      for (let i = 0; i < 40; i++) r(rand(67), 22 + rand(20), 5, 1, '#6edce1');
      for (const [a, b, h] of [
        [46, 34, 26],
        [20, 29, 13],
      ]) {
        for (let i = 0; i < h; i++)
          r(
            a - Math.floor(i / 2),
            b - h + i,
            1 + Math.floor(i * 0.87),
            1,
            i % 6 === 0 ? '#ffd6a6' : '#fff2d1',
          );
        r(a, b - h - 1, 2, h + 1, ink);
        round(a - 10, b, 22, 5, '#c34f42');
      }
    } else {
      for (let i = 0; i < 8; i++) oval(8 + rand(56), 6 + rand(30), 8, 3, '#fff2da');
      for (const [a, b, c] of [
        [17, 12, '#dc4b66'],
        [50, 22, '#7950b5'],
      ]) {
        oval(a, b, 10, 10, c);
        oval(a, b, 5, 10, '#ffbb41');
        r(a - 2, b - 10, 4, 20, c);
        r(a - 4, b + 9, 1, 5, ink);
        r(a + 4, b + 9, 1, 5, ink);
        box(a - 4, b + 13, 9, 5, wood);
      }
    }
    shelf(-10, 50, 92);
    plant(-7, 50, 0.6, scene % 2 === 0);
    books(63, 50, 3);
  });
}
function wall(theme, look, windows) {
  r(0, 0, 560, 86, theme[0]);
  for (let x = 0; x < 560; x += 16 + look.palette * 2) {
    r(x, 0, 1, 76, theme[1]);
    r(x + 1, 0, 1, 76, theme[2]);
    if (look.palette % 2) for (let y = 8; y < 64; y += 15) round(x + 7, y, 5, 5, theme[1], 1);
  }
  r(0, 66, 560, 19, theme[3]);
  r(0, 68, 560, 2, theme[2]);
  r(0, 72, 560, 2, theme[1]);
  r(0, 81, 560, 5, wood);
  for (let x = 0; x < 560; x += 9) r(x, 74, 1, 7, '#60374355');
  let x = 80;
  for (const part of gallery[look.wall]) {
    if (part === 'W') {
      windows.push(x + 6);
      windowPane(x + 6, look.sky);
      x += 116;
    } else if (part === 'A') {
      painting(x + 20, look.scene, theme);
      x += 112;
    } else {
      const cx = x + 28;
      oval(cx, 18, 13, 13, ink);
      oval(cx, 18, 11, 11, '#fff5d5');
      r(cx - 1, 10, 2, 9, ink);
      r(cx, 18, 6, 2, ink);
      r(cx - 1, 17, 2, 2, '#fa7057');
      x += 56;
    }
  }
}
function floor(style, windows, sky) {
  const woodcolors =
    style === 1
      ? ['#ebdbaf', '#ebd7a7', '#e7d5a1', '#efdbb0', '#ead5a4']
      : style === 4
        ? ['#bf8680', '#c78478', '#d8947d', '#d48d7b', '#d28a70']
        : ['#f1b775', '#efac70', '#f7bb7c', '#ecac75', '#ffca88'];
  r(0, 85, 560, 265, '#c28262');
  for (let y = 86; y < 350; y += 12) {
    for (let x = -rand(54); x < 560; x += 54) {
      r(x, y, 53, 11, woodcolors[rand(5)]);
      r(x, y, 53, 1, '#ffda98');
      for (let k = 0; k < 6; k++)
        r(x + rand(40), y + 2 + rand(8), rand(14), 1, k % 2 ? '#cf855344' : '#fffab34d');
    }
  }
  if (style === 3 || style === 2 || style === 5)
    for (let y = 86; y < 350; y += 25)
      for (let x = 0; x < 560; x += 25) {
        r(x, y, 25, 25, style === 3 ? '#7083aa' : '#976451');
        r(
          x,
          y,
          24,
          24,
          style === 3
            ? ['#a6bcd5', '#b3c7dd'][rand(2)]
            : style === 5
              ? ['#a1c6b1', '#b5d5bb'][(x / 25 + (y - 86) / 25) % 2]
              : ['#f1c297', '#ebac89'][rand(2)],
        );
        r(x + 1, y, 22, 1, '#ffffff48');
      }
  r(0, 85, 560, 7, '#9c525635');
  for (let i = 0; i < 120; i++)
    for (let x of windows)
      for (let j = 0; j < 3; j++) {
        r(
          x + 34 * j - Math.floor(i / 2),
          86 + i,
          29,
          1,
          (sky === 2 ? 'rgba(182,206,255,' : 'rgba(255,255,181,') + (1 - i / 120) * 0.38 + ')',
        );
      }
}
function mug(x, y, c) {
  box(x + 6, y - 8, 6, 6, c);
  r(x + 7, y - 6, 3, 3, '#ffd496');
  box(x, y - 9, 9, 10, c);
  r(x + 1, y - 8, 7, 2, '#733d42');
  r(x + 1, y - 5, 2, 4, '#fffbdd');
}
function couch(theme) {
  at(14, 171, () => {
    round(1, 25, 107, 28, '#88344950', 6);
    for (const x of [9, 91]) box(x, 41, 8, 9, wood);
    round(4, 0, 98, 44, ink, 4);
    round(6, 2, 94, 40, '#2d6c70', 3);
    for (const x of [9, 39, 69]) {
      round(x, 2, 29, 24, '#60c6b6', 3);
      r(x + 2, 3, 25, 2, '#91e6bc');
      r(x + 14, 14, 2, 2, '#438689');
      round(x, 26, 29, 10, '#73d4bc');
      r(x + 1, 34, 27, 2, '#3fa094');
    }
    for (const x of [0, 94]) {
      round(x, 21, 13, 24, ink);
      round(x + 2, 23, 9, 20, '#47a79c');
      r(x + 2, 23, 9, 4, '#8ce3c0');
    }
    for (const x of [15, 73]) {
      round(x, 13, 16, 16, '#94575a');
      round(x + 1, 14, 14, 14, '#ffb649');
      r(x + 3, 15, 10, 2, '#ffe081');
    }
  });
  round(88, 201, 118, 38, '#ae6959', 7);
  round(90, 201, 114, 36, '#fff3c6', 7);
  round(93, 204, 108, 30, theme[3], 6);
  round(95, 206, 104, 26, theme[4], 6);
  for (let i = 0; i < 11; i++) {
    r(101 + 9 * i, 209, 3, 3, '#fdd995');
    r(101 + 9 * i, 227, 3, 3, '#fdd995');
  }
  oval(145, 221, 30, 8, '#7d374550');
  box(132, 204, 6, 16, wood);
  box(155, 204, 6, 16, wood);
  round(119, 192, 52, 22, ink, 5);
  round(121, 194, 48, 18, '#bb6350', 4);
  round(121, 194, 48, 15, '#ffcd80', 4);
  plant(132, 201, 0.54);
  mug(151, 205, '#fff3d2');
}
function resident(look, frame, full) {
  const [, kind, coat, patch, cream] = pets[look.pet];
  const dog = kind === 'dog';
  const sleeping = look.pet % 4 < 2;
  const couch = !full && (sleeping || look.pet === 6);
  const x = full ? 404 + (look.pet % 3) * 34 : couch ? (look.lounge % 2 ? 474 : 86) : 259;
  const y = full ? 333 : couch ? 269 : look.lounge % 2 ? 277 : 285;
  const flip = look.lounge % 2 ? -1 : 1;
  at(
    x,
    y,
    () => {
      if (!couch) {
        oval(0, 2, 31, 9, ink);
        oval(0, 1, 30, 9, '#ef7661');
        oval(0, -1, 28, 7, '#ffe1a2');
        r(-16, 7, 4, 1, '#fff6ce');
        r(-9, 7, 10, 1, '#fff6ce');
      }
      oval(1, 1, 20, 3, '#36264266');
      const t = frame + look.pet * 3;
      const wag = Math.round(Math.sin(t * (dog ? 0.8 : 0.28)) * (sleeping ? 1 : 3));
      for (let i = 0; i < 11; i++) {
        const a = 12 + i,
          b = -7 - Math.round(i * i * 0.09) - Math.round((wag * i) / 9);
        round(a - 2, b - 3, 7, 7, ink);
        round(a - 1, b - 2, 5, 5, i > 7 ? cream : patch);
      }
      round(-8, -16, 27, 17, ink, 5);
      round(-7, -15, 25, 15, coat, 5);
      for (const a of [-4, 9]) {
        round(a, -5, 9, 7, ink);
        round(a + 1, -4, 7, 5, cream);
      }
      if (dog) oval(9, -11, 5, 4, patch);
      else for (const a of [3, 9, 14]) r(a, -14, 3, 5, patch);
      at(-10, (sleeping ? -9 : -17) + (t % 24 < 10 ? 1 : 0), () => {
        if (!dog)
          for (const a of [-11, 4]) {
            for (let k = 0; k < 8; k++) {
              const dx = a + (a > 0 ? 7 - k : 0);
              r(dx, -14 + k, k + 2, 1, ink);
              if (k > 1) r(dx + 1, -14 + k, k, 1, k > 4 ? '#f8999e' : coat);
            }
          }
        round(-12, -9, 25, 20, ink, 4);
        round(-11, -8, 23, 18, coat, 4);
        if (dog) {
          for (const a of [-15, 8]) {
            round(a, -8, 9, 14, ink, 3);
            round(a + 1, -7, 7, 12, patch);
          }
          r(-2, -8, 5, 12, cream);
        } else for (const a of [-5, -1, 3]) r(a, -8, 2, 4, patch);
        for (const a of [-6, 4]) {
          if (sleeping || t % 31 === 1) r(a - 1, 1, 5, 1, ink);
          else {
            r(a, 0, 3, 4, ink);
            r(a, 0, 1, 1, '#fff');
          }
        }
        round(-5, 4, 11, 6, cream);
        r(-2, 4, 5, 2, dog ? ink : '#a44956');
        r(0, 6, 1, 2, ink);
        if (dog && !sleeping) round(-1, 8, 4, 4, '#f37889', 1);
        if (!dog) for (const a of [-14, 8]) for (const b of [4, 6]) r(a, b, 7, 1, ink);
      });
      if (sleeping && t % 24 < 16) {
        const h = -26 - Math.floor((t % 24) / 4);
        r(-2, h, 5, 1, ink);
        r(-2, h + 4, 5, 1, ink);
        for (let k = 1; k < 4; k++) r(2 - k, h + k, 1, 1, ink);
      }
    },
    flip,
  );
}
function cooler(x) {
  at(x, 78, () => {
    box(-10, -20, 22, 36, '#b3b3cd', '#5f4257');
    box(-8, -16, 18, 17, '#57506f');
    r(-8, 3, 18, 11, '#e9dde0');
    box(-8, -38, 18, 19, '#68bded', '#3c526a');
    r(-6, -36, 14, 4, '#b1efff');
    r(-5, -33, 2, 10, '#beeffe');
    r(-5, -15, 4, 4, '#ff6763');
    r(3, -15, 4, 4, '#74dafa');
    r(-3, -7, 7, 6, '#fff6df');
    r(-8, -4, 17, 2, '#9795b1');
  });
}
function desk(x, y, p, selected, frame) {
  at(x, y, () => {
    const trim = selected ? '#7040bb' : '#6a3a42';
    round(-57, 8, 115, 19, '#7f3f4959', 5);
    if (selected) {
      round(-57, 13, 114, 13, '#76429c', 4);
      round(-55, 14, 110, 10, '#c1a0ff', 4);
    }
    if (p) {
      round(-33, -37, 38, 44, ink, 4);
      round(-31, -35, 34, 40, '#4c4868', 3);
      r(-29, -34, 30, 2, '#737295');
      const shift = (frame + p.look * 7) % 51;
      at(-36, -62 + (shift < 21 ? 0 : 1), () => person(p.look, shift === 3), 2);
    }
    for (const i of [-51, 31]) {
      box(i, 2, 21, 21, '#b26853', trim, 2);
      box(i + 3, 7, 15, 11, '#dd8958', wood);
      r(i + 8, 10, 5, 2, ink);
    }
    box(-55, -11, 111, 19, '#c5764d', trim, 2);
    r(-53, -9, 107, 12, '#ffcd84');
    r(-52, 2, 105, 2, '#ffe69c');
    for (let i = -49; i < 47; i += 13) r(i, -5 + (i % 3), 10, 1, '#eda463');
    box(-26, -7, 29, 8, '#a498b3');
    r(-24, -6, 25, 5, '#fff5e4');
    for (let i = 0; i < 8; i++) r(-23 + 3 * i, -5, 2, 2, '#8f8097');
    round(5, -6, 6, 7, ink);
    round(6, -5, 4, 5, '#fff2e4', 1);
    // Display and stand
    box(22, -16, 6, 14, '#574660');
    box(15, -4, 21, 4, '#a899ae');
    round(6, -31, 39, 25, ink);
    round(8, -29, 35, 21, '#565475', 1);
    r(9, -29, 33, 2, '#8686a5');
    r(10, -26, 1, 16, '#6b6d91');
    r(39, -10, 3, 1, p ? '#8affbb' : '#bbb8c6');
    for (let i = 0; i < 6; i++) r(15 + i * 4, -12, 2, 2, '#35314f');
    r(22, -21, 7, 5, '#b3b6d8');
    r(24, -22, 3, 7, '#b3b6d8');
    if (p) {
      mug(-38, -2, p.look % 2 ? '#77ddea' : '#fff2dc');
      plant(-48, -5, 0.54);
      r(46, -7, 6, 8, '#fff7df');
      for (const side of [0, 1]) {
        const xx = side ? -7 : -26,
          yy = p.working && frame % 2 === side ? -12 : -10;
        round(xx, yy, 7, 6, ink);
        round(xx + 1, yy + 1, 5, 4, skins[p.look % skins.length][0], 1);
      }
    } else {
      books(-46, 0, 3);
      plant(48, -4, 0.6);
    }
    if (selected) {
      r(-53, 6, 107, 2, '#915ae8');
      r(-51, 5, 103, 1, '#d5bafa');
    }
  });
}
function backdrop(style, theme, look) {
  const windows = [];
  r(0, 0, 560, 86, theme[0]);
  wall(theme, look, windows);
  for (const x of [0, 480]) {
    box(x, 0, 80, 86, theme[1], theme[3], 2);
    for (let i = 6; i < 80; i += 10) r(x + i, 0, 2, 85, theme[2]);
  }
  floor(look.finish, windows, look.sky);
  for (const x of [16, 496]) {
    if (style === 0) {
      cabinet(x, 13);
      cabinet(x, 57);
      books(x + 27, 54, 4);
    } else if (style === 1) {
      for (const y of [31, 60, 89]) {
        shelf(x - 6, y, 60);
        for (const dx of [1, 22, 40]) plant(x + dx, y, 0.78, dx === 22);
      }
      plant(x + 17, 147, 1.7, true);
    } else if (style === 2) {
      box(x - 7, 12, 64, 55, '#fff3d1', ink, 2);
      for (let i = 0; i < 9; i++) {
        const a = x + (i % 3) * 17,
          b = 19 + Math.floor(i / 3) * 14;
        r(a, b, 13, 11, spines[rand(5)]);
        r(a + 2, b + 2, 8, 1, '#5731537f');
        r(a + 2, b + 5, 5, 1, '#5731537f');
      }
      shelf(x - 7, 68, 64);
      plant(x + 25, 114, 1.25);
    } else {
      box(x - 3, 5, 54, 96, '#474968', ink, 2);
      for (let i = 0; i < 7; i++) {
        box(x, 9 + i * 12, 48, 11, '#676887');
        for (let d = 4; d < 30; d += 4) r(x + d, 12 + i * 12, 2, 5, '#36354d');
        r(x + 38, 13 + i * 12, 5, 3, i % 3 ? '#75ffe0' : '#ffc76d');
      }
    }
  }
  const station =
    80 +
    gallery[look.wall]
      .split('P')[0]
      .split('')
      .reduce((sum, c) => sum + (c === 'W' ? 116 : 112), 0) +
    28;
  if (style === 1)
    for (let x = 96; x < 490; x += 42)
      if (Math.abs(x - station) > 24) plant(x, 77, 0.72, x % 3 === 0);
  cooler(station);
  for (const x of [17, 542]) {
    plant(x, 194, 1.3, style === 1);
    plant(x, 318, 1.6, true);
  }
}
function commonSpace(style, theme, frame, look) {
  at(20, 66, () => couch(theme));
  if (look.lounge >= 2) {
    oval(378, 277, 98, 39, theme[3]);
    oval(378, 277, 93, 36, theme[2]);
    oval(378, 277, 89, 33, theme[4]);
    for (let i = 0; i < 10; i++) round(328 + i * 11, 301, 5, 4, theme[2]);
    for (const x of [308, 424]) {
      round(x, 240, 31, 43, ink, 6);
      round(x + 2, 242, 27, 39, theme[3], 5);
      r(x + 5, 244, 21, 2, theme[2]);
    }
    box(371, 269, 12, 21, wood);
    oval(377, 289, 26, 5, wood);
    oval(377, 264, 56, 23, wood);
    oval(377, 260, 56, 22, ink);
    oval(377, 260, 54, 20, light);
    plant(377, 260, 1.2, true);
    mug(343, 265, '#fff4d5');
    mug(401, 266, theme[3]);
    plant(490, 305, 1.3);
    return;
  }
  round(274, 245, 196, 63, '#65354855', 8);
  round(277, 242, 190, 63, theme[3], 8);
  round(281, 246, 182, 55, theme[2], 6);
  for (const x of [310, 372, 430]) {
    round(x - 16, 223, 32, 36, ink, 5);
    round(x - 14, 225, 28, 31, theme[4], 4);
    r(x - 10, 228, 20, 2, theme[2]);
    box(x, 260, 6, 22, wood);
  }
  round(289, 242, 165, 38, ink, 6);
  round(291, 244, 161, 34, wood, 5);
  round(291, 244, 161, 29, light, 5);
  r(297, 245, 147, 2, '#fff2bf');
  for (const x of [309, 402]) {
    box(x, 249, 24, 18, '#fff8e0', wood);
    for (let i = 0; i < 3; i++)
      r(x + 4, 253 + i * 4, rand(10) + 5, 2, style === 2 ? spines[i] : '#9da7c0');
  }
  if (style === 1) plant(368, 262, 1.3, true);
  else if (style === 3) {
    box(349, 236, 39, 25, '#3d4965');
    r(345, 261, 47, 3, ink);
    for (let i = 0; i < 5; i++) r(352, 239 + 4 * i, rand(20) + 8, 2, '#9df5de');
  } else books(357, 261, 6);
  mug(435, 260, theme[4]);
  plant(480, 307, 1.1, true);
}
function walker({ p, x, y, walking, facing, talking }, frame) {
  const step = walking ? Math.round(Math.sin(frame * 1.55) * 4) : 0;
  oval(x, y, 18, 4, '#40244759');
  at(
    x,
    y - 72 - (walking ? Math.abs(step) % 3 : 0),
    () => {
      for (const side of [-1, 1]) {
        const dx = side * (6 + step);
        box(dx - 4, 57, 9, 12, '#484065');
        round(dx - 4, 67, 11, 5, ink);
        r(dx - 2, 67, 8, 2, '#ffe9c2');
        round(side * 17 - 3, 45, 7, 12 + side * step, ink);
        round(side * 17 - 2, 52 + side * step, 5, 5, skins[p.look % skins.length][0]);
      }
      at(-22, 0, () => person(p.look, frame % 39 === 1), 2);
      if (talking) {
        round(19, 4, 23, 15, ink, 4);
        round(20, 5, 21, 13, '#fffbed', 3);
        r(22, 17, 4, 4, '#fffbed');
        for (let i = 0; i < 3; i++)
          r(23 + 6 * i, 11 - Number((frame + i) % 4 === 0) * 2, 3, 3, ink);
      }
    },
    facing ? 1 : -1,
  );
}
let room, roomTheme;
export function drawRoom(
  canvas,
  people,
  selected,
  frame,
  level = 1,
  style = 0,
  look = lookFor({}, { floor: level }),
  moving = [],
) {
  const theme = themes[look.palette];
  const key = JSON.stringify([style, level, look]);
  if (roomTheme !== key) {
    roomTheme = key;
    seed = 17 + look.seed;
    room = document.createElement('canvas');
    room.width = 560;
    room.height = 350;
    g = room.getContext('2d');
    backdrop(style, theme, look);
  }
  g = canvas.getContext('2d');
  g.imageSmoothingEnabled = false;
  g.drawImage(room, 0, 0);
  seed = look.seed;
  if (people.length < 3) {
    const flip = look.lounge % 2 === 1;
    at(flip ? 560 : 0, 0, () => commonSpace(style, theme, frame, look), flip ? -1 : 1);
  }
  resident(look, frame, people.length >= 3);
  const count = people.length < 3 ? 3 : 6;
  const walkingIds = new Set(moving.map((w) => w.p.id));
  for (let i = 0; i < count; i++) {
    const occupant = walkingIds.has(people[i]?.id) ? null : people[i];
    desk(...plans[style].desks[i], occupant, occupant?.id === selected, frame);
  }
  if (people.length >= 3 && people.length < 5) plant(55, 280, 1.2, true);
  for (const w of moving) walker(w, frame);
}
