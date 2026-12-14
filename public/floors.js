// Desk coordinates are shared by the room renderer and its clickable labels.
export const plans = [
  {
    name: 'Library',
    description: 'A quiet reading corner, bookcases and spaced desks.',
    desks: [
      [132, 161],
      [279, 161],
      [430, 161],
      [430, 279],
      [279, 279],
      [132, 279],
    ],
  },
  {
    name: 'Garden',
    description: 'A sunny plant wall, staggered desks and a green lounge.',
    desks: [
      [292, 180],
      [442, 153],
      [129, 153],
      [436, 272],
      [284, 294],
      [120, 272],
    ],
  },
  {
    name: 'Studio',
    description: 'Paired workstations, a planning wall and a workshop table.',
    desks: [
      [205, 156],
      [327, 156],
      [467, 177],
      [396, 290],
      [243, 273],
      [103, 273],
    ],
  },
  {
    name: 'Lab',
    description: 'A wall of equipment, cool blue tiles and two work pods.',
    desks: [
      [375, 158],
      [252, 158],
      [116, 158],
      [475, 277],
      [352, 277],
      [168, 277],
    ],
  },
];
export function planFor(state, room) {
  const saved = state.layouts?.find((x) => x.team === room?.name);
  return saved?.plan ?? ((room?.floor || 1) - 1) % plans.length;
}

export const prints = [
  'Alpine sunset',
  'Moonlit harbor',
  'Sunflowers',
  'Red canyon',
  'Forest lake',
  'City lights',
  'Sailboats',
  'Hot air balloons',
];
// Left-to-right wall modules. Each arrangement moves the print and the water station.
export const gallery = ['AWWP', 'WPAW', 'PWWA', 'WAPW'];
export const pets = [
  ['Miso', 'cat', '#ed9648', '#ac4932', '#ffe4bd'],
  ['Scout', 'dog', '#d79656', '#854031', '#fff0d3'],
  ['Socks', 'cat', '#555570', '#30243a', '#fff1d9'],
  ['Biscuit', 'dog', '#fff3dc', '#af6039', '#fff6e0'],
  ['Pebble', 'cat', '#999fc5', '#545075', '#fff4ed'],
  ['Pepper', 'dog', '#515266', '#352941', '#dd9d68'],
  ['Mochi', 'cat', '#fff1d9', '#db8144', '#fff8e5'],
  ['Bean', 'dog', '#b06b48', '#693446', '#ffe2b8'],
];

export function lookFor(state, room) {
  const saved = state.decor?.find((x) => x.team === room?.name);
  const offset = (room?.number || 1) - 1;
  const n = (room?.floor || 1) - 1;
  return {
    seed: (saved?.seed ?? n + 11) + offset * 1031,
    pet: ((saved?.pet ?? n) + offset) % pets.length,
    palette: ((saved?.palette ?? n) + offset) % 8,
    scene: ((saved?.scene ?? n) + offset * 3) % prints.length,
    wall: ((saved?.wall ?? n) + offset) % gallery.length,
    finish: ((saved?.finish ?? n) + offset) % 6,
    lounge: ((saved?.lounge ?? n) + offset) % 4,
    sky: ((saved?.sky ?? n) + offset) % 5,
  };
}
export function defaultTeam(p) {
  if (p.kind === 'vp') return 'Leadership';
  if (p.kind === 'bsa') return 'Product';
  const groups = [
    ['Design', /design|illustrat|artist|ux\b|ui\b/i],
    ['Engineering', /engineer|developer|programmer|architect|tester|quality|devops|\bqa\b/i],
    ['Product', /product|research|business analyst/i],
    ['Growth', /marketing|sales|brand|copywriter|content|editor/i],
    ['Data', /data|analytics/i],
    ['Finance', /accountant|finance|financial/i],
  ];
  return groups.find(([, match]) => match.test(p.role))?.[0] || 'Operations';
}

// Follow the gaps between desks, then meet in the center aisle. Time drives both the sprite and its button.
export function walkers(room, desks, available, visit, now) {
  if (!room || !available.length) return [];
  const here = available.filter((p) => room.people.some((q) => q.id === p.id));
  if (!here.length) return [];
  const age = now - (visit?.time ?? 0);
  const social = visit?.walk && age >= 0 && age < 18000;
  if (social && (visit.walk.team !== room.name || visit.walk.number !== room.number)) return [];
  const tick = now + room.floor * 8537;
  const elapsed = social ? age : tick % 36000;
  if (elapsed >= 18000) return [];
  const group = social
    ? visit.pair.map((id) => available.find((p) => p.id === id))
    : [here[Math.floor(tick / 36000) % here.length]];
  if (group.some((p) => !p)) return [];
  const t = Math.min(1, elapsed / 6000, (18000 - elapsed) / 6000);
  const line = (a, b, n) => Math.round(a + (b - a) * Math.min(1, Math.max(0, n)));
  const meeting = social ? 280 : 150 + ((Math.floor(tick / 36000) + room.floor) % 3) * 122;
  const aisle = room.people.length < 3 ? 220 : 211;
  const start = group
    .map((p) => {
      const seat = room.people.findIndex((m) => m.id === p.id);
      if (seat < 0) return { p, x: 540, y: aisle, exit: 524, guest: true };
      const [x, y] = desks[seat];
      return {
        p,
        x: x - 14,
        y: y - 3,
        exit: Math.min(528, Math.max(32, x + (x < meeting ? 67 : -67))),
      };
    })
    .sort((a, b) => a.x - b.x);
  return start.map(({ p, x, y, exit, guest }, i) => {
    const target = meeting + (social ? (i ? 42 : -42) : 0);
    const pos = t < 0.25 ? line(x, exit, t * 4) : line(exit, target, (t - 0.52) / 0.48);
    return {
      p,
      guest,
      x: pos,
      y: line(y, aisle, (t - 0.25) / 0.27),
      walking: t < 1,
      facing: t === 1 ? i === 0 : pos < target,
      talking: social && t === 1 && Math.floor((elapsed - 6000) / 2000) % 2 === i,
    };
  });
}

export function rooms(people) {
  const teams = new Map();
  for (const p of people) {
    if (p.fired) continue;
    const name = p.team || defaultTeam(p);
    if (!teams.has(name)) teams.set(name, []);
    teams.get(name).push(p);
  }
  return [...teams].flatMap(([name, members], index) => {
    const count = Math.ceil(members.length / 6);
    return Array.from({ length: count }, (_, i) => ({
      name,
      floor: index + 1,
      number: i + 1,
      count,
      title: name + (count > 1 ? ' · Room ' + (i + 1) : ''),
      people: members.slice(i * 6, i * 6 + 6),
    }));
  });
}
