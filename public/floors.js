// A team has one named floor, subdivided into rooms of four desks.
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
    const count = Math.ceil(members.length / 4);
    return Array.from({ length: count }, (_, i) => ({
      name,
      floor: index + 1,
      number: i + 1,
      count,
      title: name + (count > 1 ? ' · Room ' + (i + 1) : ''),
      people: members.slice(i * 4, i * 4 + 4),
    }));
  });
}
