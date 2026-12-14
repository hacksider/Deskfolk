import { plans } from './floors.js';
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
function windowPane(x) {
  at(x, 0, () => {
    box(-2, -3, 108, 67, '#d59169', '#905247', 2);
    box(1, -2, 102, 64, '#80cefa', '#6f4860', 2);
    for (let y = 3; y < 55; y += 6) r(3, y, 98, 6, 'rgba(255,255,255,' + y / 75 + ')');
    for (let i = 0; i < 7; i++) {
      const a = 8 + rand(69),
        b = 7 + rand(25);
      r(a, b, 20, 3, '#fffceb');
      r(a + 4, b - 3, 11, 4, '#fffceb');
      r(a + 6, b - 5, 5, 3, '#fffceb');
    }
    for (let i = 3; i < 99; i += 10) {
      const h = 9 + rand(22);
      r(i, 59 - h, 8, h, '#9fc3e6');
      r(i + 2, 56 - h, 4, 4, '#9fc3e6');
      for (let j = 61 - h; j < 55; j += 4) r(i + 1, j, 5, 2, '#c3dff4');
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
];
function wall(theme) {
  r(0, 0, 400, 90, theme[0]);
  for (let i = 0; i < 400; i += 24) {
    r(i, 0, 1, 76, theme[1]);
    r(i + 1, 0, 1, 76, theme[2]);
  }
  r(0, 66, 400, 19, '#cf8564');
  r(0, 68, 400, 2, '#ffe09f');
  r(0, 72, 400, 2, '#9b5750');
  r(0, 81, 400, 5, '#89494a');
  for (let x = 0; x < 400; x += 9) r(x, 74, 1, 7, '#ad634e');
  windowPane(27);
  windowPane(268);
  // A framed mountain print
  box(169, 13, 62, 39, '#fff2cb', '#713d42', 2);
  r(173, 17, 54, 31, '#948be1');
  r(173, 24, 54, 23, '#f7a39b');
  oval(211, 29, 7, 7, '#ffe493');
  for (let i = 0; i < 54; i++) {
    const h = Math.round(19 - Math.abs(14 - i) * 0.6);
    r(i + 173, 48 - h, 1, h, '#86508e');
    const h2 = Math.round(15 - Math.abs(39 - i) * 0.54);
    r(i + 173, 48 - h2, 1, h2, '#563b75');
  }
  shelf(163, 54, 74);
  plant(169, 54, 0.62);
  books(212, 54, 4);
  oval(149, 25, 12, 12, '#73434c');
  oval(149, 25, 10, 10, '#fff5d5');
  r(148, 18, 2, 8, ink);
  r(149, 25, 6, 2, ink);
  r(148, 24, 2, 2, '#fa7057');
  for (let i = 0; i < 4; i++) {
    r(246 + i * 3, 0, 1, 25 - i * 4, '#83543d');
    plant(246 + i * 3, 36 - i * 4, 0.54);
  }
}
function floor(style) {
  r(0, 85, 560, 265, '#c28262');
  for (let y = 86; y < 350; y += 12) {
    for (let x = -rand(54); x < 560; x += 54) {
      r(x, y, 53, 11, ['#f1b775', '#efac70', '#f7bb7c', '#ecac75', '#ffca88'][rand(5)]);
      r(x, y, 53, 1, '#ffda98');
      for (let k = 0; k < 6; k++)
        r(x + rand(40), y + 2 + rand(8), rand(14), 1, k % 2 ? '#cf855344' : '#fffab34d');
    }
  }
  if (style === 3 || style === 2)
    for (let y = 86; y < 350; y += 25)
      for (let x = 0; x < 560; x += 25) {
        r(x, y, 25, 25, style === 3 ? '#7083aa' : '#976451');
        r(
          x,
          y,
          24,
          24,
          style === 3 ? ['#a6bcd5', '#b3c7dd'][rand(2)] : ['#f1c297', '#ebac89'][rand(2)],
        );
        r(x + 1, y, 22, 1, '#ffffff48');
      }
  r(0, 85, 560, 7, '#9c525635');
  for (let i = 0; i < 120; i++)
    for (let x of [107, 348])
      for (let j = 0; j < 3; j++) {
        r(
          x + 34 * j - Math.floor(i / 2),
          86 + i,
          29,
          1,
          'rgba(255,255,181,' + (1 - i / 120) * 0.38 + ')',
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
    // sleeping ginger cat
    oval(51, 30, 17, 3, '#32435555');
    round(40, 18, 25, 13, ink, 4);
    round(41, 19, 23, 11, '#e87e40', 4);
    for (let i = 0; i < 3; i++) r(48 + i * 5, 19, 2, 4, '#a34837');
    round(34, 21, 16, 11, ink);
    round(35, 22, 14, 9, '#ffad56');
    for (const x of [35, 45]) {
      r(x, 19, 4, 4, ink);
      r(x + 1, 20, 2, 3, '#ff9c62');
      r(x + 1, 26, 3, 1, ink);
    }
    r(41, 27, 2, 1, '#b34a43');
    r(38, 29, 8, 2, '#fff0c5');
    round(53, 27, 15, 5, ink);
    r(54, 28, 13, 3, '#ffba63');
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
function cooler() {
  at(196, 80, () => {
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
function backdrop(style, theme) {
  r(0, 0, 560, 86, theme[0]);
  at(80, 0, () => wall(theme));
  for (const x of [0, 480]) {
    box(x, 0, 80, 86, theme[1], theme[3], 2);
    for (let i = 6; i < 80; i += 10) r(x + i, 0, 2, 85, theme[2]);
  }
  floor(style);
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
  if (style !== 2) at(80, 0, cooler);
  else {
    shelf(213, 64, 128);
    books(247, 64, 11);
  }
  if (style === 1) for (let x = 96; x < 490; x += 42) plant(x, 77, 0.72, x % 3 === 0);
  for (const x of [17, 542]) {
    plant(x, 194, 1.3, style === 1);
    plant(x, 318, 1.6, true);
  }
}
function commonSpace(style, theme, frame) {
  at(20, 66, () => couch(theme));
  if (frame % 24 < 17)
    for (let j = 0; j < 2; j++) {
      const y = 245 - j * 8 - (frame % 6),
        x = 81 + j * 6;
      r(x, y, 5, 1, ink);
      r(x, y + 4, 5, 1, ink);
      for (let k = 0; k < 3; k++) r(x + 3 - k, y + k + 1, 1, 1, ink);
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
let room, roomTheme;
export function drawRoom(canvas, people, selected, frame, level = 1, style = 0) {
  const theme = themes[(style + Math.floor((level - 1) / 4)) % themes.length];
  const key = style + '-' + level;
  if (roomTheme !== key) {
    roomTheme = key;
    seed = 17 + level;
    room = document.createElement('canvas');
    room.width = 560;
    room.height = 350;
    g = room.getContext('2d');
    backdrop(style, theme);
  }
  g = canvas.getContext('2d');
  g.imageSmoothingEnabled = false;
  g.drawImage(room, 0, 0);
  seed = 97;
  if (people.length < 3) commonSpace(style, theme, frame);
  const count = people.length < 3 ? 3 : 6;
  for (let i = 0; i < count; i++)
    desk(...plans[style].desks[i], people[i], people[i]?.id === selected, frame);
  if (people.length >= 3 && people.length < 5) plant(55, 280, 1.2, true);
}
