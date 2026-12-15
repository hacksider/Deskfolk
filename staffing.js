import { ticketLimit, ticketOwner, workload } from './public/productivity.js';
import { position } from './public/positions.js';

function recruit(office, employee, count) {
  const styles = [
    ['Riley Tan', 'Practical problem solver', 'Start with the smallest reproducible example and verify the outcome.'],
    ['Jordan Ramos', 'Curious collaborator', 'Clarify assumptions with colleagues and check edge cases.'],
    ['Sam Lim', 'Careful investigator', 'Trace each requirement to an example and record the evidence.'],
    ['Alex Rivera', 'Resourceful organizer', 'Break work into milestones and share concise handoffs.'],
  ];
  const names = new Set(office.state.people.map((p) => p.name.toLowerCase()));
  let index = 0;
  let name, trait, method;
  do {
    [name, trait, method] = styles[index % styles.length];
    if (index >= styles.length) name += ' ' + (1 + Math.floor(index / styles.length));
    index++;
  } while (names.has(name.toLowerCase()));
  // A support hire never inherits management or VP authority.
  const role = position(employee) || /\b(vice president|avp|vp)\b/i.test(employee.role)
    ? 'Team Specialist' : employee.role;
  const helper = office.prepareHire({ name, trait, role, method, byVP: true });
  helper.team = employee.team;
  helper.supportFor = employee.id;
  helper.reason = employee.name + ' requested help after repeated overload (' + count + ' open tickets).';
  office.onboard(helper, office.chief());
  return helper;
}

function movable(job, employee) {
  return job.agent === employee.id && ['queued', 'waiting'].includes(job.status) &&
    !job.startedAt && !job.git && !job.solo && !job.goalReview && !job.seating &&
    !job.previous && !job.originalAgent && !job.requestFor && !job.consult &&
    !job.issues.length && !job.thread.length && !job.awaitingIntegration;
}

function canTake(office, job, peer) {
  if (job.manager === peer.id || job.accountable === peer.id) return false;
  if (!job.projectId) return true;
  const mode = office.projects.eligible(job.projectId, peer.id);
  return !!mode && (job.permission !== 'edit' || mode !== 'read');
}

function share(office, job, employee, peer) {
  if (job.projectId) office.projects.activate(job.projectId, peer.id);
  job.originalAgent = employee.id;
  job.accountable ||= employee.id;
  job.agent = peer.id;
  if (job.permission === 'read') delete job.permissionSource;
  const note = employee.name + ' shared this ticket with ' + peer.name + ' to reduce the queue.';
  office.board.event(job, employee.id, peer.id, note, 'Workload support');
  office.board.note(employee, job, note, true);
  peer.messages.push({ time: Date.now(), sender: employee.name, job: job.id, text: job.brief });
}

export function balanceWork(office) {
  const { jobs, people, requireApproval } = office.state;
  const counts = workload(jobs);
  const chief = office.chief();
  for (const employee of people.filter((p) => !p.fired)) {
    const count = counts.get(employee.id) || 0;
    if (count <= ticketLimit) continue;
    const open = jobs.filter((job) => ticketOwner(job) === employee.id);
    const history = employee.capacity ??= { seen: [], strikes: 0 };
    // Each original assignment can signal pressure once, including across restarts.
    const seen = new Set(history.seen);
    const fresh = open.filter((job) => !job.previous && !seen.has(job.id));
    if (fresh.length) {
      history.seen = [...seen, ...fresh.map((job) => job.id)];
      history.strikes = Math.min(2, history.strikes + 1);
      const message = employee.name + ' has ' + count + ' open tickets and needs help.';
      for (const p of new Set([employee, chief]))
        p?.messages.push({ time: Date.now(), text: message, update: true });
    }
    const peers = people.filter((p) => p !== employee && !p.fired && p.team === employee.team &&
      (p.supportFor === employee.id || (!position(p) && p.role === employee.role)));
    let remaining = count;
    const ready = (job) => job.depends.every((id) => office.board.task(id).status === 'accepted');
    const candidates = open.filter((job) => movable(job, employee) &&
      office.projects.allowed(job.projectId, employee.id))
      .sort((a, b) => Number(ready(b)) - Number(ready(a)));
    for (const job of candidates) {
      if (remaining <= ticketLimit) break;
      const load = (p) => counts.get(p.id) || 0;
      let peer = peers.filter((p) => load(p) < ticketLimit && canTake(office, job, p))
        .sort((a, b) => load(a) - load(b))[0];
      if (!peer && history.strikes >= 2 && chief && !requireApproval &&
          (!job.projectId || office.projects.get(job.projectId).automatic)) {
        peer = recruit(office, employee, count);
        peers.push(peer);
        history.strikes = 0;
      }
      if (!peer) continue;
      share(office, job, employee, peer);
      counts.set(peer.id, load(peer) + 1);
      counts.set(employee.id, --remaining);
    }
  }
}
