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
