export const periods = { today: 'Today', week: '7 days', month: '30 days', all: 'All time' };

// Local calendar days, including today. Day indexes stay consecutive across DST.
function day(t) {
  const d = new Date(t);
  return Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()) / 86400000;
}

export function scopedTasks(state, scope = 'office', vpId) {
  return state.jobs.filter((j) => {
    if (j.type !== 'task') return false;
    if (scope === 'office') return true;
    if (scope === 'vp')
      return !j.projectId || state.projects?.some((p) => p.id === j.projectId && p.grants[vpId]);
    return j.projectId === scope;
  });
}

export function projectProgress(jobs) {
  const goal = jobs.find((job) => job.projectGoal && job.status !== 'retried');
  const current = jobs.filter((job) => job.type === 'task' &&
    !['revision', 'retried'].includes(job.status));
  const blocked = current.filter((job) =>
    ['blocked', 'failed', 'cancelled'].includes(job.status) || job.reviewError);
  const reviewing = current.filter((job) => job.status === 'delivered' && !job.reviewError);
  const working = current.filter((job) => job.status === 'working');
  const waiting = current.filter((job) => ['waiting', 'queued'].includes(job.status));
  const accepted = current.filter((job) => job.status === 'accepted');
  const latestCommit = jobs.find((job) => job.git?.commit && !job.git.reversal);
  const publishError = accepted.find((job) => job.git?.pushError);
  const focus = goal?.status === 'failed' ? goal
    : blocked[0] || working[0] || reviewing[0] || waiting[0] || publishError || accepted[0] || goal;
  const status = goal?.status === 'failed' || blocked.length ? 'Needs attention'
    : goal?.status === 'working' || goal?.status === 'queued' ? 'Planning'
    : working.length ? 'In progress'
    : reviewing.length ? 'In review'
    : waiting.length ? 'Waiting'
    : publishError ? 'Publishing needs attention'
    : accepted.length ? 'Work accepted'
    : 'Ready';
  return { goal, focus, status, latestCommit, publishError, blocked, reviewing, working, waiting, accepted };
}

// Count each open assignment once, with whoever currently has the next step.
// Delivery credit remains with the author, even while a manager reviews it.
export function workload(jobs) {
  const counts = new Map();
  for (const job of jobs) {
    if (job.type !== 'task' || ['cancelled', 'revision', 'retried'].includes(job.status)) continue;
    let owner = job.reviewing || job.reviewHelp?.to;
    if (!owner && job.status === 'delivered') owner = job.reviewLead || job.accountable;
    if (!owner && ['working', 'queued', 'waiting', 'blocked', 'failed'].includes(job.status))
      owner = job.consult?.agent || job.agent;
    if (owner) counts.set(owner, (counts.get(owner) || 0) + 1);
  }
  return counts;
}

export function productivity(people, tasks, period, now = Date.now()) {
  const end = day(now);
  const span = { today: 1, week: 7, month: 30 }[period];
  const start = span
    ? end - span + 1
    : tasks.reduce((t, j) => Math.min(t, day(j.time ?? j.completed ?? j.decided ?? now)), end);
  const step = Math.ceil((end - start + 1) / 7);
  const bins = [];
  for (let t = start; t <= end; t += step)
    bins.push({ start: t, end: Math.min(t + step - 1, end), delivered: 0, accepted: 0 });
  const counts = () => ({
    delivered: 0,
    accepted: 0,
    revisions: 0,
    awaiting: 0,
    blocked: 0,
    inProgress: 0,
  });
  const totals = counts();
  const open = workload(tasks);
  const rows = new Map(
    people.map((p) => [
      p.id,
      {
        id: p.id,
        name: p.name,
        role: p.role,
        former: !!p.fired,
        open: open.get(p.id) || 0,
        ...counts(),
      },
    ]),
  );
  for (const task of tasks) {
    const row = rows.get(task.agent);
    function record(key, time) {
      if (['delivered', 'accepted', 'revisions'].includes(key)) {
        const t = day(time);
        if (!Number.isFinite(t) || t < start || t > end || time > now) return;
        if (key !== 'revisions') bins[Math.floor((t - start) / step)][key]++;
      }
      totals[key]++;
      if (row) row[key]++;
    }
    // A revision is a decision on a delivered version. Its replacement has its own delivery.
    if (['delivered', 'accepted', 'revision'].includes(task.status))
      record('delivered', task.completed ?? task.decided ?? task.time);
    if (task.status === 'accepted') record('accepted', task.decided ?? task.completed ?? task.time);
    if (task.status === 'revision')
      record('revisions', task.decided ?? task.completed ?? task.time);
    if (task.status === 'delivered') record('awaiting');
    if (['failed', 'blocked'].includes(task.status)) record('blocked');
    if (['queued', 'working', 'waiting'].includes(task.status)) record('inProgress');
  }
  const decisions = totals.accepted + totals.revisions;
  const rate = decisions ? Math.round((totals.accepted * 100) / decisions) : null;
  const team = [...rows.values()].filter(
    (r) =>
      !r.former ||
      r.open ||
      r.delivered ||
      r.accepted ||
      r.revisions ||
      r.awaiting ||
      r.blocked ||
      r.inProgress,
  );
  return { ...totals, rate, team, bins };
}

export function briefing(state, job, vpId) {
  const tasks = scopedTasks(state, job.projectId || 'vp', vpId);
  const now = Date.now();
  return Object.fromEntries(
    Object.keys(periods).map((period) => {
      const { bins, team, ...stats } = productivity(state.people, tasks, period, now);
      return [
        period,
        {
          ...stats,
          team: team
            .filter(
              (r) =>
                r.open ||
                r.delivered ||
                r.accepted ||
                r.revisions ||
                r.awaiting ||
                r.inProgress ||
                r.blocked,
            )
            .map(({ id, ...row }) => row),
        },
      ];
    }),
  );
}
