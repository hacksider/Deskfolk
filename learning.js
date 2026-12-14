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

// Notes live on the actual delivery or reply. Never put reflections in shared discussion.
export function contributions(job) {
  if (job.type !== 'task' || job.seating) return [];
  const notes = [{ from: job.agent, lesson: job.lesson, reflection: job.reflection }];
  if (!job.solo)
    for (const e of job.thread || []) {
      if (e.kind === 'Reply' && e.to === job.agent && e.from !== job.agent)
        notes.push({ from: e.from, lesson: e.lesson, reflection: e.reflection });
    }
  return notes;
}

export function tips(job) {
  return contributions(job).filter((n) => n.lesson);
}

// Walks store a reference, never a second copy of a lesson. Recheck its scope at use time.
export function sharedTip(state, job, from, to) {
  if (
    !job ||
    job.status !== 'accepted' ||
    !job.learn ||
    job.memoryOff ||
    job.solo ||
    job.git?.reversal ||
    from === to
  )
    return;
  const project = state.projects?.find((p) => p.id === job.projectId);
  for (const id of [from, to]) {
    if (!state.people.some((p) => p.id === id && !p.fired)) return;
    if (job.projectId && (!project?.grants[id] || project.blocked?.includes(id))) return;
  }
  return tips(job).find((t) => t.from === from)?.lesson;
}

// Only actual participants form a connection. Collapse repeated exchanges within one assignment.
function partners(past, id, jobs) {
  const peers = new Map();
  const pair = (other, ownerView, otherView) => {
    if (!other || other === past.agent) return;
    if (id === past.agent) peers.set(other, ownerView);
    if (id === other) peers.set(past.agent, otherView);
  };
  pair(past.manager, 'assigned you work', 'completed your assignment');
  for (const dep of past.depends || []) {
    const input = jobs.get(dep);
    if (
      input?.status === 'accepted' &&
      !input.solo &&
      !input.seating &&
      input.projectId === past.projectId
    )
      pair(input.agent, 'supplied your input', 'used your handoff');
  }
  for (const note of contributions(past))
    pair(note.from, 'answered your question', 'asked for your advice');
  return peers;
}

export function experience(state, job, person) {
  const lessons = [],
    feedback = [],
    matches = new Map(),
    reflections = [],
    collaborators = [];
  const result = { lessons, feedback, matches, reflections, collaborators };
  if (job.seating || job.type === 'review' || (job.type !== 'task' && person.kind !== 'vp'))
    return result;
  const grants = state.projects?.find((p) => p.id === job.projectId)?.grants;
  const active = new Map(
    state.people
      .filter((p) => !p.fired && (!job.projectId || grants?.[p.id]))
      .map((p) => [p.id, p.name]),
  );
  if (!active.has(person.id)) return result;
  const jobs = new Map(state.jobs.map((j) => [j.id, j]));
  const query = terms(job.brief + ' ' + (job.consult?.question || ''));
  const learned = new Set(
    (state.breaks || [])
      .filter((e) => e.tip && e.tip.to === person.id)
      .map((e) => e.tip.job + ':' + e.tip.from),
  );
  const overlap = (text) => [...terms(text)].filter((word) => query.has(word)).length;
  const related = [],
    pairs = new Map();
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
    const own = past.agent === person.id;
    if (!own && (past.solo || job.solo)) continue;
    const score = overlap(past.brief);
    const time = past.decided;
    if (past.status === 'revision') {
      if (own && score && past.feedback && job.type === 'task')
        related.push({ score, time, correction: past.feedback.slice(0, 200) });
      continue;
    }
    if (score && active.has(past.agent))
      matches.set(past.agent, (matches.get(past.agent) || 0) + 1);
    const peers = past.solo || job.solo ? new Map() : partners(past, person.id, jobs);
    if (score && !past.memoryOff)
      for (const [id, role] of peers) {
        if (!active.has(id)) continue;
        const key = id + ':' + role;
        const pair = pairs.get(key) || { name: active.get(id), role, tasks: 0 };
        pair.tasks++;
        pairs.set(key, pair);
      }
    for (const note of contributions(past)) {
      if (!active.has(note.from) || (job.solo && note.from !== person.id)) continue;
      if (past.learn && note.lesson) {
        const rank = score + overlap(note.lesson);
        if (rank)
          related.push({
            score:
              rank +
              (peers.has(note.from) ? 0.5 : 0) +
              (!past.memoryOff && !past.git?.reversal && learned.has(past.id + ':' + note.from)
                ? 1
                : 0),
            time,
            lesson: note.lesson,
          });
      }
      if (!past.memoryOff && note.from === person.id && note.reflection && job.type === 'task') {
        const rank = score + overlap(note.reflection);
        if (rank) related.push({ score: rank, time, reflection: note.reflection });
      }
    }
  }
  collaborators.push(...[...pairs.values()].sort((a, b) => b.tasks - a.tasks).slice(0, 3));
  for (const item of related.sort((a, b) => b.score - a.score || b.time - a.time)) {
    if (item.lesson && lessons.length < 3 && !lessons.includes(item.lesson))
      lessons.push(item.lesson);
    if (item.correction && feedback.length < 2 && !feedback.includes(item.correction))
      feedback.push(item.correction);
    if (item.reflection && reflections.length < 2 && !reflections.includes(item.reflection))
      reflections.push(item.reflection);
  }
  return result;
}
