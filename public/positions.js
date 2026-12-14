// Team and title determine assignment authority. Only the appointed VP has office-wide authority.
export function position(person) {
  if (person.kind === 'vp') return 3;
  if (/\b(manager|director|head|supervisor)\b/i.test(person.role)) return 2;
  if (/\blead\b(?! generation)/i.test(person.role)) return 1;
  return 0;
}
export function canAssign(from, to) {
  return (
    from.id !== to.id &&
    !from.fired &&
    !to.fired &&
    (from.kind === 'vp' || from.team === to.team) &&
    position(from) > position(to)
  );
}
export function responsibility(p) {
  return [
    'Can request specialist work across teams.',
    'Can delegate to specialists on this team and request work across teams.',
    'Can delegate to leads and specialists on this team and request work across teams.',
    'Can delegate across all teams and request specialist work.',
  ][position(p)];
}
