import { canAssign, position } from './public/positions.js';
import { experience } from './learning.js';

// A transfer changes the assignee. The delegating lead remains accountable.
export function mayTransfer(job, person) {
  return (
    position(person) > 0 &&
    job.agent === person.id &&
    !job.solo &&
    !job.seating &&
    job.manager !== person.id &&
    !job.originalAgent &&
    !job.consult &&
    !job.previous &&
    !job.thread.length &&
    !job.issues.length &&
    !job.git?.commit
  );
}
export function mayRequest(job, person) {
  return (
    job.agent === person.id &&
    !job.solo &&
    !job.seating &&
    !job.requestFor &&
    !job.consult &&
    !job.previous &&
    !job.requested &&
    !job.git?.commit &&
    job.depends.length < 10
  );
}
function permitted(office, job, person, edit) {
  if (!job.projectId) return true;
  const access = office.projects.eligible(job.projectId, person.id);
  return !!access && (!edit || access !== 'read');
}
export function targetAllowed(office, job, sender, recipient) {
  return (
    mayTransfer(job, sender) &&
    canAssign(sender, recipient) &&
    recipient.id !== job.manager &&
    recipient.id !== job.requestedBy &&
    permitted(office, job, recipient, job.permission === 'edit')
  );
}

function words(text) {
  return new Set(text.toLowerCase().match(/[\p{L}\p{N}+#]+/gu) || []);
}
function score(candidate, skills, track, load) {
  const title = words(candidate.role),
    method = words(candidate.method);
  let fit = 0;
  for (const term of skills) fit += title.has(term) ? 6 : method.has(term) ? 2 : 0;
  return fit * 10 + Math.min(4, track.get(candidate.id) || 0) - Math.min(6, load);
}

// For advice only. Leave assignments, ownership and access checks to the caller.
export function adviser(office, peers, question) {
  const terms = new Set([...words(question)].filter((word) => word.length > 3 ||
    ['qa', 'git', 'api', 'sql', 'ui'].includes(word)));
  const track = new Map();
  return peers.map((person) => ({ person, fit: score(person, terms, track, office.busy(person) ? 1 : 0) }))
    .filter(({ fit }) => fit > 0).sort((a, b) => b.fit - a.fit)[0]?.person;
}

// With at most three requests, trying the top N candidates per request takes
// at most 27 combinations. A broad request cannot take the only API specialist.
function matchBatch(options) {
  let best;
  function choose(assignments, total) {
    if (assignments.length === options.length) {
      if (!best || total > best.total) best = { assignments, total };
      return;
    }
    const { ranked, ...request } = options[assignments.length];
    for (const { person, score } of ranked) {
      if (assignments.some((other) => other.person.id === person.id)) continue;
      choose([...assignments, { ...request, person }], total + score);
    }
  }
  choose([], 0);
  if (!best) throw Error('There are not enough distinct eligible contributors for these requests.');
  return best.assignments;
}

export function routeRequests(office, job, sender, requests) {
  if (
    !mayRequest(job, sender) ||
    !Array.isArray(requests) ||
    !requests.length ||
    requests.length > Math.min(3, 10 - job.depends.length)
  )
    throw Error('This task cannot request that many supporting assignments.');
  let writer = false;
  // Resolve the complete batch before granting access or scheduling any work.
  const options = requests.map((request) => {
    const { team, brief, expertise, id, permission } = request;
    if (
      ![team, brief, expertise].every((s) => typeof s === 'string' && s.trim()) ||
      brief.length > 3000 ||
      expertise.length > 120 ||
      !['read', 'edit'].includes(permission)
    )
      throw Error('Specify a team, expertise, permission and self-contained brief.');
    const edit = !!job.projectId && permission === 'edit';
    if (edit && (writer || job.permission !== 'edit' || !permitted(office, job, sender, true)))
      throw Error('Only one implementation request is allowed on an edit assignment.');
    writer ||= edit;
    const eligible = office.state.people.filter(
      (p) =>
        !p.fired &&
        p.id !== sender.id &&
        p.kind !== 'vp' &&
        (!id || id === p.id) &&
        p.team.toLowerCase() === team.trim().toLowerCase() &&
        permitted(office, job, p, edit),
    );
    if (!eligible.length)
      throw Error(
        'No eligible specialist for ' + team + '. Check the team and project permissions.',
      );
    const skills = words(expertise);
    const { matches } = experience(
      office.state,
      { ...job, brief: expertise + ' ' + brief },
      sender,
    );
    const ranked = eligible.map((person) => {
      const load = office.state.jobs.filter(
        (j) => j.agent === person.id && ['waiting', 'working', 'queued'].includes(j.status),
      ).length;
      return { person, score: score(person, skills, matches, load + Number(office.busy(person))) };
    });
    return {
      ranked: ranked.sort((a, b) => b.score - a.score).slice(0, requests.length),
      brief: brief.trim(),
      expertise: expertise.trim(),
      permission: edit ? 'edit' : 'read',
    };
  });
  return matchBatch(options);
}
