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

export function activeWorker(job) {
  return job.reviewing || (job.status === 'working' ? job.consult?.agent || job.agent : undefined);
}

// The person who owes the next action can change without transferring authorship.
export function tickets(jobs) {
  const index = new Map(jobs.map((j) => [j.id, j]));
  const { working, waiting, blocked, reviewing, accepted } = projectProgress(jobs);
  const cards = [];
  for (const job of new Set([...blocked, ...working, ...reviewing, ...waiting, ...accepted])) {
    const question = job.issues?.findIndex((i) => i.kind === 'question' && !i.resolved) ?? -1;
    const owner = question >= 0;
    const stage = owner || job.reviewError || ['failed', 'blocked'].includes(job.status) ? 'help'
      : job.reviewing || job.status === 'delivered' ? 'review'
      : job.status === 'accepted' ? 'done' : job.status === 'working' ? 'active' : 'todo';
    const assignee = owner ? 'owner' : activeWorker(job) || job.reviewHelp?.to ||
      (job.recovery?.pending && job.recovery.lead) ||
      (stage === 'review' && (job.reviewLead || job.accountable || job.manager)) ||
      (job.status !== 'accepted' && job.consult?.agent) || job.agent;
    const dependencies = (job.depends || []).filter((id) => index.get(id)?.status !== 'accepted');
    cards.push({ job, stage, question, assignee, dependencies });
  }
  return cards.sort((a, b) => Number(b.assignee === 'owner') - Number(a.assignee === 'owner') ||
    Number(a.dependencies.length > 0) - Number(b.dependencies.length > 0) ||
    activityTime(b.job) - activityTime(a.job));
}

export function activityTime(job) {
  return Math.max(job.time || 0, job.startedAt || 0, job.reviewStarted || 0, job.git?.progressAt || 0,
    job.completed || 0, job.decided || 0, job.thread?.at(-1)?.time || 0,
    job.issues?.at(-1)?.resolved || job.issues?.at(-1)?.time || 0, job.git?.pushed || 0);
}

// Use recorded Git objects only. A read snapshot is not a new commit.
export function projectCommits(jobs) {
  const commits = [];
  for (const job of jobs) {
    if (job.type !== 'task' || !job.git?.commit) continue;
    const git = job.git;
    const state = git.synced ? 'Main synced' : git.mainPushed ? 'On origin/main'
      : git.pushed ? 'On remote branch' : git.localSynced ? 'On local main' : 'Local branch';
    const reason = git.reversal ? 'Reversed on a separate branch' : git.pushError || git.localError ||
      (job.status === 'revision' ? 'Revision requested' : job.status === 'cancelled' ? 'Cancelled'
      : job.status !== 'accepted' ? 'Awaiting acceptance' : git.pushed ? 'Accepted'
      : job.localOnly ? 'Local only for this task' : 'Accepted locally');
    commits.push({ job, commit: git.commit, branch: git.branch, message: git.message, state, reason,
      time: job.completed || job.time });
    if (git.reversal?.commit) commits.push({ job, ...git.reversal, state: 'Local branch',
      reason: 'Restores the original snapshot', time: git.reversal.time || job.decided || job.time });
  }
  return commits.sort((a, b) => b.time - a.time);
}

// A completed planning chat is not a completed assignment. Group its current steps,
// following revisions back to the owner's original wording.
function ownerRequests(jobs, current) {
  const index = new Map(jobs.map((j) => [j.id, j]));
  const groups = new Map();
  for (const step of current) {
    if (step.requestFor) continue;
    let original = step;
    const seen = new Set();
    while (original.previous && index.has(original.previous) && !seen.has(original.id)) {
      seen.add(original.id);
      original = index.get(original.previous);
    }
    const plan = step.planId || original.planId;
    const request = (plan && index.get(plan)) || original;
    if (!groups.has(request)) groups.set(request, []);
    groups.get(request).push(step);
  }
  return [...groups].map(([request, steps]) => {
    const accepted = steps.filter((j) => j.status === 'accepted').length;
    const stopped = steps.some((j) => j.status === 'cancelled');
    const done = accepted === steps.length;
    const status = steps.some((j) => j.reviewError || j.git?.pushError) ? 'Needs attention'
      : stopped ? 'Stopped' : done ? 'Accepted'
      : steps.some((j) => activeWorker(j)) ? 'In progress'
      : steps.some((j) => ['failed', 'blocked'].includes(j.status)) ? 'Blocked'
      : steps.some((j) => j.status === 'delivered') ? 'In review'
      : steps.some((j) => j.status === 'queued') ? 'Queued' : 'Waiting';
    return { request, steps, accepted, done, status, report: steps.find((j) => j.completion) };
  }).sort((a, b) => b.request.time - a.request.time);
}

export function projectProgress(jobs) {
  const tasks = jobs.filter((j) => j.type === 'task');
  const current = tasks.filter((j) => !['revision', 'retried'].includes(j.status));
  const plans = jobs.filter((j) => j.type === 'chat' && j.projectGoal &&
    ['working', 'queued', 'failed'].includes(j.status) && !current.some((t) => t.planId === j.id));
  const requests = ownerRequests(jobs, [...current, ...plans]);
  const goal = requests[0]?.request || jobs.find((j) => j.projectGoal && j.status !== 'retried');
  const history = tasks.filter((j) => ['cancelled', 'revision', 'retried'].includes(j.status));
  const work = [...current.filter((j) => j.status !== 'cancelled'), ...plans];
  const blocked = work.filter((j) => ['blocked', 'failed'].includes(j.status) || j.reviewError);
  const reviewing = work.filter((j) => j.status === 'delivered' && !j.reviewError);
  const working = work.filter((j) => j.status === 'working');
  const running = work.filter(activeWorker);
  const waiting = work.filter((j) => ['waiting', 'queued'].includes(j.status));
  const accepted = work.filter((j) => j.status === 'accepted')
    .sort((a, b) => (b.decided || b.time) - (a.decided || a.time));
  const latestCommit = accepted.find((j) => j.git?.commit && !j.git.reversal);
  const publishError = accepted.find((job) => job.git?.pushError);
  const focus = blocked[0] || running[0] || reviewing[0] || waiting[0] || publishError || accepted[0] || goal;
  const stopped = !running.length && !!blocked.length;
  const status = stopped ? 'Work stopped' : blocked.length ? 'Needs attention'
    : working.length ? 'In progress' : running.length || reviewing.length ? 'In review'
    : waiting.length ? 'Waiting to start'
    : publishError ? 'Publishing needs attention'
    : requests.some((r) => !r.done) ? 'Stopped'
    : accepted.length ? 'All work accepted'
    : 'Ready';
  return { goal, focus, status, latestCommit, publishError, blocked, reviewing, working, waiting,
    accepted, running, history, requests, stopped, lastActivity: work.reduce((t, j) => Math.max(t, activityTime(j)), 0) };
}

// Count each open assignment once, with whoever currently has the next step.
// Delivery credit remains with the author, even while a manager reviews it.
export const ticketLimit = 20;
export function ticketOwner(job) {
  if (job.type !== 'task' || ['cancelled', 'revision', 'retried', 'accepted'].includes(job.status)) return;
  if (job.issues?.some((i) => i.kind === 'question' && !i.resolved)) return;
  if (job.reviewing || job.reviewHelp?.to) return job.reviewing || job.reviewHelp.to;
  if (job.status === 'delivered') return job.reviewLead || job.accountable;
  if (['working', 'queued', 'waiting', 'blocked', 'failed'].includes(job.status))
    return job.consult?.agent || job.agent;
}
export function workload(jobs) {
  const counts = new Map();
  for (const job of jobs) {
    const owner = ticketOwner(job);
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
