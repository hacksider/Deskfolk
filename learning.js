// Derive context locally from decisions. No extra model requests or second copy of history.
const common = new Set(
  'the and with for this that those please should would could make create write from about into your have need help task team complete draft give what when where which use our also first next work check using must then want'.split(
    ' ',
  ),
);
function terms(value) {
  return new Set(
    (value?.toLowerCase().match(/[\p{L}\p{N}]{3,}/gu) || []).filter((t) => !common.has(t)),
  );
}

export function experience(state, job, person) {
  const lessons = [],
    feedback = [],
    matches = new Map();
  if (job.seating || job.type === 'review' || (job.type !== 'task' && person.kind !== 'vp'))
    return { lessons, feedback, matches };
  const query = terms(job.brief);
  const overlap = (text) => [...terms(text)].filter((word) => query.has(word)).length;
  const active = new Set(state.people.filter((p) => !p.fired).map((p) => p.id));
  const related = [];
  for (const past of state.jobs) {
    if (
      past.type !== 'task' ||
      past.seating ||
      past.projectId !== job.projectId ||
      past.id === job.id ||
      past.id === job.previous ||
      !['accepted', 'revision'].includes(past.status)
    )
      continue;
    const score = overlap(past.brief);
    if (score && past.status === 'accepted' && active.has(past.agent))
      matches.set(past.agent, (matches.get(past.agent) || 0) + 1);
    const own = past.agent === person.id;
    if (!own && (past.solo || job.solo)) continue;
    if (past.status === 'revision' && own && score && past.feedback && job.type === 'task')
      related.push({ score, time: past.decided, correction: past.feedback.slice(0, 200) });
    if (past.status === 'accepted' && past.learn && past.lesson) {
      const rank = score + overlap(past.lesson);
      if (rank) related.push({ score: rank, time: past.decided, lesson: past.lesson });
    }
  }
  for (const item of related.sort((a, b) => b.score - a.score || b.time - a.time)) {
    if (item.lesson && lessons.length < 3 && !lessons.includes(item.lesson))
      lessons.push(item.lesson);
    if (item.correction && feedback.length < 2 && !feedback.includes(item.correction))
      feedback.push(item.correction);
  }
  return { lessons, feedback, matches };
}
