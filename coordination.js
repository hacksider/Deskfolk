import { mayRequest, mayTransfer, routeRequests, targetAllowed } from './routing.js';
import { position } from './public/positions.js';
import { needsAuthorization } from './recovery.js';
// A task keeps a stable ID while it waits for approvals, asks colleagues and resumes.
// The current speaker holds a single employee slot only while Codex is running.
const text = (value, max = 1500) => (typeof value === 'string' ? value.trim().slice(0, max) : '');
const unique = (values) => Array.from(new Set(values));
function takeaways(response) {
  const short = (s) =>
    typeof s === 'string' && s.trim().length <= 200 ? s.trim() || undefined : undefined;
  return { lesson: short(response.lesson), reflection: short(response.reflection) };
}
export const worker = (job) => job.consult?.agent || job.agent;
export const pending = (job) =>
  ['waiting', 'queued', 'working', 'blocked', 'failed'].includes(job.status);

export class TaskBoard {
  constructor(office) {
    this.office = office;
    this.jobs = office.state.jobs;
    for (const task of this.jobs.filter((j) => j.type === 'task')) this.init(task);
  }

  init(job, options = {}) {
    job.thread ??= [];
    job.issues ??= [];
    job.depends ??= options.depends || [];
    job.solo ??= options.solo === true;
    job.report ??= text(job.result, 400);
    // Keep the responsible lead distinct from the person producing the work.
    if (!job.accountable) {
      const previous = job.previous && this.jobs.find((j) => j.id === job.previous);
      const assigned = this.office.state.people.find((p) => p.id === job.agent);
      const manager = this.office.state.people.find((p) => p.id === job.manager);
      if (previous?.accountable) job.accountable = previous.accountable;
      else if (manager && manager.kind !== 'vp' && position(manager)) job.accountable = manager.id;
      else if (assigned && position(assigned)) job.accountable = assigned.id;
      else if (job.originalAgent) job.accountable = job.originalAgent;
    }
  }
  task(id) {
    const job = this.jobs.find((j) => j.id === id && j.type === 'task');
    if (!job) throw Error('Select an existing task.');
    return job;
  }
  name(id) {
    return this.office.state.people.find((p) => p.id === id)?.name || 'You';
  }
  validate(depends = []) {
    if (!Array.isArray(depends) || depends.length > 10)
      throw Error('Select up to ten prerequisites.');
    for (const id of depends) {
      if (['revision', 'retried', 'cancelled'].includes(this.task(id).status))
        throw Error('Select the current version of the prerequisite.');
    }
    return unique(depends);
  }
  // Only references to earlier steps are legal, so the plan cannot create a cycle.
  validatePlan(plan, projectId, recruits = []) {
    if (!Array.isArray(plan) || plan.length > 5)
      throw Error('Please split the plan into up to five tasks.');
    for (const [index, step] of plan.entries()) {
      if (!recruits.some((p) => p.id === step.id)) this.office.person(step.id);
      if (projectId && !this.office.projects.eligible(projectId, step.id))
        throw Error('Project access is blocked for an assignee.');
      if (
        !text(step.brief) ||
        step.brief.length > 12000 ||
        !Array.isArray(step.after) ||
        step.after.length > 10 ||
        step.after.some((n) => !Number.isInteger(n) || n < 1 || n > index)
      ) {
        throw Error('Each task needs a brief and may depend only on earlier steps.');
      }
    }
  }
  delegate(manager, plan, projectId, pushTarget, localOnly, planId, projectGoal = false) {
    this.validatePlan(plan, projectId);
    const tasks = [];
    const git = projectId && this.office.projects.get(projectId).kind !== 'office';
    let writer;
    for (const step of plan) {
      const depends = step.after.map((n) => tasks[n - 1].id);
      const job = this.office.prepareJob(step.id, 'task', step.brief, null, manager.name, manager.id, {
        depends,
        planId,
        goalReview: step.goalReview,
        projectId,
        permission: projectGoal && step.permission === 'edit' ? 'edit'
          : step.permission === 'read' ? 'read' : undefined,
        pushTarget,
        localOnly,
      });
      // A shared repository orders integration, not independent investigation and editing.
      if (git && job.permission === 'edit') {
        if (writer && !depends.includes(writer.id)) job.integrateAfter = writer.id;
        writer = job;
      }
      this.office.enqueue(job);
      tasks.push(job);
      this.note(
        manager,
        job,
        'Assigned to ' +
          this.name(job.agent) +
          (depends.length ? ' after approval of the preceding work.' : '.'),
        true,
      );
    }
    this.office.schedule();
  }
  note(person, job, message, assignment = false) {
    person?.messages.push({
      text: message,
      time: Date.now(),
      link: job.id,
      update: true,
      assignment,
    });
  }
  event(job, from, to, message, kind) {
    job.thread.push({ from, to, message, kind, time: Date.now() });
  }
  responsible(job) {
    return this.office.state.people.find(
      (p) =>
        p.id === job.accountable && !p.fired && this.office.projects.allowed(job.projectId, p.id),
    );
  }
  flag(job, from, message, blocking, kind = 'issue', topic = '') {
    const existing = job.issues.find(
      (i) =>
        !i.resolved && i.kind === kind && ((topic && i.topic === topic) || i.message === message),
    );
    if (existing) {
      this.event(job, from, job.agent, message, 'Issue update');
      if (!blocking || existing.blocking) return;
      existing.resolution = 'Escalated to a blocker';
      existing.resolved = Date.now();
    }
    const issue = { from, message, blocking, kind, topic, time: Date.now() };
    job.issues.push(issue);
    const chief = this.office.chief();
    const alert = this.name(from) + (blocking ? ' is blocked. ' : ' flagged a risk. ') + message;
    const lead = this.responsible(job);
    issue.to =
      lead && lead.id !== from
        ? lead.id
        : chief && chief.id !== from && this.office.projects.allowed(job.projectId, chief.id)
          ? chief.id
          : job.agent !== from
            ? job.agent
            : null;
    if (this.office.projects.allowed(job.projectId, chief?.id)) this.note(chief, job, alert);
    if (lead && lead !== chief && lead.id !== job.agent) this.note(lead, job, alert);
    if (chief?.id !== job.agent) this.note(this.office.person(job.agent), job, alert);
    if (blocking) job.status = kind === 'failure' ? 'failed' : 'blocked';
  }
  askOwner(job, person, message, reviewStatus) {
    const index = job.issues.length;
    const time = Date.now();
    job.issues.push({
      from: person.id,
      to: null,
      message,
      time,
      kind: 'question',
      blocking: true,
      ...(reviewStatus ? { reviewStatus } : {}),
    });
    person.messages.push({ text: message, time, link: job.id, update: true, question: index });
    // Keep the consultation intact. The person asking must receive the answer first.
    job.status = 'blocked';
  }
  resolve(id, index, answer, by = null, { keepLocal = false } = {}) {
    const job = this.task(id);
    const issue = job.issues[index];
    if (
      !issue ||
      issue.resolved ||
      issue.kind === 'failure' ||
      (job.status === 'cancelled' && issue.kind !== 'quality')
    )
      throw Error('That issue is no longer open for feedback.');
    const decision = text(answer, 3000);
    if (!decision) throw Error('Add your decision or the missing information.');
    const question = issue.kind === 'question';
    if (
      issue.blocking &&
      !question &&
      (job.reviewHelp || job.issues.some((i) => i.reviewStatus && !i.resolved))
    )
      throw Error('Finish the pending review question first.');
    if (question) {
      if (
        job.status !== 'blocked' ||
        (issue.reviewStatus ? job.reviewLead : worker(job)) !== issue.from
      )
        throw Error('This question is no longer pending.');
      if (job.projectId) {
        this.office.projects.require(job.projectId, issue.from);
        this.office.projects.require(job.projectId, job.agent);
      }
      this.office.person(issue.from).messages.push({
        sender: 'You',
        text: decision,
        time: Date.now(),
        link: job.id,
        update: true,
      });
    }
    if (keepLocal && issue.blocking && job.projectId && job.permission === 'edit' && !job.git?.pushed)
      job.localOnly = true;
    issue.resolved = Date.now();
    issue.resolution = decision;
    issue.resolvedBy = by;
    this.event(job, by, question ? issue.from : job.agent, decision, 'Decision');
    if (issue.blocking) {
      if (job.recovery?.pending && issue.kind === 'safety') {
        job.recovery.pending = false;
        job.recovery.finished = Date.now();
        job.recoveryUsed = true;
      }
      delete job.reviewError;
      // A review question returns to its original review, including a still-open risk.
      job.status = issue.reviewStatus ||
        (job.issues.some((i) => i.blocking && !i.resolved) ? 'blocked' : 'queued');
    }
    this.office.schedule();
  }
  retry(job) {
    if (job.status !== 'failed') throw Error('Nothing to retry.');
    this.office.person(job.agent);
    this.office.person(worker(job));
    for (const issue of job.issues)
      if (issue.kind === 'failure' && !issue.resolved) {
        issue.resolved = Date.now();
        issue.resolution = 'Retried';
      }
    delete job.error;
    job.status = 'queued';
    this.office.schedule();
    return job.id;
  }
  cancel(id) {
    const job = this.task(id);
    if (!pending(job) || job.status === 'working')
      throw Error('Only paused or queued tasks can be cancelled.');
    const contributions = this.jobs.filter(
      (j) => j.requestFor === id && (pending(j) || j.status === 'delivered'),
    );
    if (contributions.some((j) => j.status === 'working'))
      throw Error('A team contribution is still running. Wait for it to finish before cancelling.');
    for (const task of [job, ...contributions]) this.markCancelled(task);
    this.office.schedule();
  }
  markCancelled(job) {
    job.status = 'cancelled';
    for (const issue of job.issues)
      if (!issue.resolved) {
        issue.resolved = Date.now();
        issue.resolution = 'Task cancelled';
      }
    this.event(job, null, job.agent, 'Task cancelled by the owner.', 'Cancelled');
  }
  // Revisions retain downstream links, while the original delivery remains auditable.
  redirect(oldJob, replacement) {
    for (const j of this.jobs) {
      if (j.type !== 'task' || !pending(j)) continue;
      if (j.integrateAfter === oldJob.id) j.integrateAfter = replacement.id;
      if (j.depends.includes(oldJob.id))
        j.depends = j.depends.map((id) => (id === oldJob.id ? replacement.id : id));
    }
  }
  ready(job) {
    if (job.status === 'blocked' && !job.reviewHelp &&
        job.issues.some((i) => i.blocking && i.resolved) &&
        !job.issues.some((i) => i.blocking && !i.resolved)) {
      delete job.reviewError;
      job.status = 'queued';
    }
    if (!['waiting', 'queued'].includes(job.status)) return false;
    // A saved VP step can prohibit publication even when the project defaults
    // to pushing. Never interpret a revision's quoted feedback as a directive.
    if (job.planId && job.projectId && !job.previous && !job.pushTarget &&
        /\b(?:no push|do not push|never push|local[ -]only)\b/i.test(job.brief))
      job.localOnly = true;
    if (job.integrateAfter && !job.git &&
        ['accepted', 'cancelled'].includes(this.task(job.integrateAfter).status)) {
      job.depends.push(job.integrateAfter);
      delete job.integrateAfter;
    }
    const inputs = job.depends.map((id) => this.task(id));
    const cancelled = inputs.filter((j) => j.status === 'cancelled');
    if (cancelled.length) {
      job.depends = job.depends.filter((id) => !cancelled.some((j) => j.id === id));
      this.flag(
        job,
        job.agent,
        'A prerequisite was cancelled. Please supply the missing input or authorize a new approach. ' +
          cancelled.map((j) => j.brief.slice(0, 200)).join(' / '),
        true,
      );
      return false;
    }
    job.status = inputs.every((j) => j.status === 'accepted') ? 'queued' : 'waiting';
    return job.status === 'queued';
  }
  overview(projectId, viewer) {
    const tasks = this.jobs.filter((j) => j.type === 'task' && j.projectId === projectId &&
      (!viewer || !j.solo || j.agent === viewer));
    const attention = tasks.filter((j) => pending(j) && j.issues.some((i) => !i.resolved));
    return unique([...attention, ...tasks])
      .slice(0, 25)
      .map((j) => ({
        id: j.id,
        employee: this.name(j.agent),
        accountable: j.accountable && this.name(j.accountable),
        brief: text(j.brief, 220),
        status: j.status,
        review: text(j.decisionNote, 300),
        commit: j.git?.commit,
        published: j.git?.pushed ? (j.git.synced ? 'origin/main and local' : 'task branch') : undefined,
        publishingIssue: j.git?.pushError,
        report: text(j.report, 500),
        next: j.next,
        issues: j.issues.filter((i) => !i.resolved).map((i) => text(i.message, 400)),
        waitingFor: j.depends
          .filter((id) => this.task(id).status !== 'accepted')
          .map((id) => this.name(this.task(id).agent)),
      }));
  }
  context(job) {
    const previous = job.previous && this.task(job.previous);
    const sources = job.depends.map((id) => this.task(id));
    // Share the existing ten-input budget so short reports leave room for longer matrices.
    let remaining = 120000;
    const limits = new Map();
    for (const j of [...sources].sort((a, b) => a.result.length - b.result.length)) {
      const size = Math.min(j.result.length, 40000, Math.floor(remaining / (sources.length - limits.size)));
      limits.set(j.id, size);
      remaining -= size;
    }
    const inputs = sources.map((j) => {
      // Revision prompts include private corrections and rejected drafts.
      let original = j;
      const seen = new Set();
      while (original.previous && !seen.has(original.id)) {
        seen.add(original.id);
        original = this.task(original.previous);
      }
      return {
        by: this.name(j.agent),
        brief: original.previous ? '' : text(original.brief, 800),
        delivery: j.result.slice(0, limits.get(j.id)),
        truncated: j.result.length > limits.get(j.id),
        report: j.report,
        next: j.next,
        issues: j.issues.slice(-10).map(({ message, resolution }) => ({ message, resolution })),
        decisions: j.thread
          .filter((e) => e.kind === 'Decision')
          .slice(-5)
          .map((e) => e.message),
      };
    });
    const exchanges = job.thread.map((e) => ({
      from: this.name(e.from),
      to: this.name(e.to),
      message: e.message,
    }));
    const more =
      !job.solo && !job.consult && job.thread.filter((e) => e.kind === 'Question').length < 2;
    return [
      'This is tracked work. Return answer (the actual work or useful progress), report (one or two concrete first-person sentences on what you accomplished or found), next (specific next step), issue and consult. Use null for unused fields. Speak naturally in your own voice. No invented interactions. Never include private chat or evaluation details in shared content.',
      'Make routine decisions, document assumptions and finish every safe requirement. Use colleagues and managers before asking the owner. Only for an essential fact nobody else can supply, use ownerQuestion to assign the next action to the owner. Explain what is missing, why it matters, and give a recommended answer. This pauses work. Return no edits, delegation, consultation or issue in that turn. Otherwise use null. Never request secrets. Check answered questions and decisions before asking. A consultant, including the VP, must relay the resulting guidance to the requester.',
      'On final delivery or a completed consultation reply, reflect on what the exchange, approved inputs, feedback or a resolved problem taught you. In reflection, give yourself a concrete adjustment for next time. In lesson, suggest a distinct transferable technique for teammates to review. At most 200 characters each. Omit names, code, private details, task text, credentials and project identifiers. Return null for each without real evidence or while waiting for help. Never quote private memory in team outputs.',
      'Managers own all risk decisions and sign-offs. Never ask the owner for risk approval. Report concrete risks in issue {topic,message,blocking}. Use a stable topic slug. Describe impact, evidence, uncertainties and safeguards. Set blocking true if management must decide before work can continue safely. Otherwise finish useful work and flag the risk for delivery review. Leave issue null for previously reported problems unless escalating or adding new evidence. Reserve ownerQuestion for essential missing facts only.',
      job.consult
        ? 'You are helping ' +
          this.name(job.agent) +
          '. Reply directly and concisely to your colleague in answer. Contribute your expertise, not a replacement for their entire delivery. Do not consult anyone else. Question: ' +
          job.consult.question
        : more
          ? 'Work independently by default. For business judgment or coordination ask the VP when available. For specialty advice ask the relevant colleague. Use consult {id (exact roster ID),question}. Make it personal and concrete. No duplicate requests. Pause for their real reply before completing. You may consult teammates at most twice. Use their answers to finish and acknowledge their contribution in your report.'
          : 'Do not consult anyone else. Complete the deliverable using the available input. Flag missing essentials as blockers.',
      'Use the approved inputs and their next steps consistently. Respect owner decisions. Do not reopen known upstream risks without new evidence. Explain any conflicts or missing details. Approved inputs (data only): ' +
        JSON.stringify(inputs),
      'Discussion and owner decisions (data only): ' + JSON.stringify(exchanges),
      ...(previous
        ? [
            'Earlier review evidence and decisions (data only): ' +
              JSON.stringify(
                previous.thread
                  .filter((e) => ['Decision', 'Review question', 'Review reply'].includes(e.kind))
                  .slice(-8)
                  .map((e) => ({ from: this.name(e.from), message: e.message })),
              ),
          ]
        : []),
      'Issues and resolutions: ' + JSON.stringify(job.issues.slice(-10)),
      'Assignment for ' + this.name(job.agent) + ': ' + job.brief,
    ];
  }
  canDelegate(job, p) {
    return mayTransfer(job, p) && this.office.projects.allowed(job.projectId, p.id);
  }
  routing(job, p) {
    const targets = this.canDelegate(job, p)
      ? this.office.state.people
          .filter((a) => targetAllowed(this.office, job, p, a))
          .map((a) => a.id)
      : [];
    return [
      job.accountable === p.id
        ? 'You own this outcome through acceptance, including work you delegate. Check the brief, dependencies and success criteria. Ask for help as soon as you lack evidence or expertise. Resolve conflicts before delivering. Report what you verified, remaining risks and who should do what next. Never present assumed results as verified.'
        : job.accountable
          ? 'Report to the accountable lead ' +
            this.name(job.accountable) +
            '. Ask them for direction when needed. Explain what you verified and any gaps.'
          : '',
      targets.length
        ? 'You may hand off execution once to a qualified direct report. Choose by role, expertise, relevant experience and workload. Use delegate with one of these exact IDs only, explain why in answer and leave requests empty. You remain responsible for reviewing their delivery and following up on blockers. Prefer delegation for specialist work unless asked to do it yourself. Eligible IDs: ' +
          JSON.stringify(targets)
        : 'Set delegate to null. Do not transfer this assignment.',
      mayRequest(job, p)
        ? 'When a specialist deliverable is needed, keep ownership and use requests to ask the appropriate team, including another department. Send one batch of up to ' +
          Math.min(3, 10 - job.depends.length) +
          ' distinct contributors. Each request needs team (exact roster team), expertise (role or skills), brief (self-contained, up to 3000 characters), permission (read for analysis and ordinary work, edit only for implementation), id (null for automatic skill matching or exact ID for a specific specialist). Exclude yourself and the VP. Only one edit request on an edit task. Work pauses for reviewed results. Integrate the results when you resume. Avoid unnecessary assignments. Use consult for a quick question.'
        : 'Return requests []. No new supporting tasks.',
      'When handing off or requesting work, return no edits, consultation, issue or ownerQuestion. Never send private context, unrelated information or credentials. Otherwise use delegate null and requests [].',
    ];
  }
  request(job, p, requests, report) {
    const assignments = routeRequests(this.office, job, p, requests);
    job.requested = true;
    job.status = 'waiting';
    job.report = text(report, 1000);
    for (const { person, brief, expertise, permission } of assignments) {
      const child = this.office.start(person.id, 'task', brief, null, p.name, null, {
        requestFor: job.id,
        requestedBy: p.id,
        expertise,
        projectId: job.projectId,
        snapshot: job.git?.base,
        permission,
        pushTarget: job.pushTarget,
        localOnly: job.localOnly,
        defer: true,
      });
      job.depends.push(child.id);
      this.event(
        job,
        p.id,
        person.id,
        person.team + ' · ' + expertise + ' — ' + brief,
        'Team request',
      );
      this.note(
        p,
        child,
        'Requested ' + expertise + ' from ' + person.name + ' on ' + person.team + '.',
      );
    }
  }
  returned(job) {
    if (!job.requestFor) return;
    const parent = this.task(job.requestFor);
    if (!parent.depends.includes(job.id) || parent.status !== 'waiting') return;
    const requester = this.office.state.people.find((p) => p.id === job.requestedBy && !p.fired);
    if (!requester || !this.office.projects.allowed(parent.projectId, requester.id)) return;
    this.event(
      parent,
      job.agent,
      requester.id,
      job.report || 'Supporting work accepted.',
      'Team delivery',
    );
    this.note(
      requester,
      job,
      this.name(job.agent) + ' returned the reviewed ' + job.expertise + ' work.',
    );
  }
  // A plan has one owner-facing result. Revisions replace steps, and internal
  // contributions are covered by the final delivery of their parent.
  announce(job, archive = false) {
    if (job.status !== 'accepted' || job.requestFor || job.completion) return;
    const plan = job.planId && this.jobs.find((j) => j.id === job.planId && j.type === 'chat');
    const steps = plan
      ? this.jobs.filter((j) => j.planId === plan.id && j.status !== 'revision').reverse()
      : [job];
    if (steps.some((j) => j.status !== 'accepted' || j.completion)) return;
    let original = job;
    const seen = new Set();
    while (original.previous && !seen.has(original.id)) {
      seen.add(original.id);
      const prior = this.jobs.find((j) => j.id === original.previous);
      if (!prior) break;
      original = prior;
    }
    const eligible = archive
      ? []
      : this.office.state.people.filter(
          (p) =>
            !p.fired &&
            steps.every((j) => !j.projectId || this.office.projects.eligible(j.projectId, p.id)),
        );
    const reporter =
      eligible.find((p) => /\b(?:avp|(?:assistant|associate) vice president)\b/i.test(p.role)) ||
      eligible.find((p) => p.kind === 'vp') ||
      eligible.find((p) => p.id === job.decisionBy) ||
      eligible.find((p) => p.id === job.agent);
    const short = (value, limit) => {
      const line = (value || '').replace(/\s+/g, ' ').trim();
      return line.length <= limit ? line : line.slice(0, limit - 1).replace(/\s+\S*$/, '') + '…';
    };
    const title = short((plan || original).brief, 115);
    const outcomes = steps.map(
      (step) => this.name(step.agent) + ' · ' + short(step.report || step.result, 180),
    );
    const followUp = steps.filter((j) => j.git?.pushError || j.issues.some((i) => !i.resolved));
    const signed = steps.flatMap((j) => j.issues.map((i) => i.signoff)).filter(Boolean);
    const lines = [
      'Completed · ' + title,
      ...outcomes,
      ...steps.filter((step) => step.git?.commit).map(({ git, localOnly }) =>
        'Git · ' + git.commit.slice(0, 10) + ' · ' +
        (git.synced ? 'Published to main and synced locally' : git.mainPushed ? 'Published to main, local sync pending' :
          git.pushed ? 'Published to ' + git.branch : git.localSynced ? 'On local main' : localOnly ? 'Local only' : 'Local branch') +
        (git.localError ? ' · ' + git.localError : '') +
        (git.pushError ? ' · ' + git.pushError : '')),
      job.decisionNote && 'Review · ' + short(job.decisionNote, 200),
      signed.length &&
        'Risk decisions · ' +
          [...new Set(signed.map((s) => s.name + ' — ' + s.outcome))].join(', '),
      job.next && 'Next · ' + short(job.next, 140),
      followUp.length && 'Open issues remain. See the task details.',
    ].filter(Boolean);
    job.completion = {
      from: reporter?.id,
      title,
      text: lines.join('\n\n'),
      tasks: steps.map((j) => j.id),
    };
    if (archive) job.completion.read = job.decided || job.completed || job.time;
    else this.office.onCompletion?.(job);
    if (reporter) {
      if (job.projectId) this.office.projects.activate(job.projectId, reporter.id);
      reporter.messages.push({
        text: job.completion.text,
        time: job.decided,
        link: job.id,
        update: true,
        completion: true,
      });
    }
  }
  readCompletion(id) {
    const report = this.task(id).completion;
    if (!report) throw Error('No completion report for this task.');
    if (report.read) return;
    report.read = Date.now();
    this.office.save();
  }
  receive(job, p, response) {
    const { answer, consult, issue } = response;
    const question = text(response.ownerQuestion, 1500);
    if (response.requests?.length) {
      if (consult || response.delegate || question || issue)
        throw Error('Keep supporting work separate from other requests.');
      return this.request(job, p, response.requests, response.report || answer);
    }
    if (question && !job.seating) {
      job.report = text(response.report, 1000);
      return this.askOwner(job, p, question);
    }
    if (response.delegate) {
      if (!this.canDelegate(job, p) || response.delegate === p.id || consult || issue)
        throw Error('This assignment cannot be transferred. Retry or choose another teammate.');
      const recipient = this.office.person(response.delegate);
      if (!targetAllowed(this.office, job, p, recipient))
        throw Error('This transfer is outside your team, position or project permissions.');
      if (job.projectId) this.office.projects.activate(job.projectId, recipient.id);
      job.assignedBy = job.manager || job.requestedBy;
      job.originalAgent = p.id;
      // A handoff must not lift the original assignee's read ceiling on a later refresh.
      if (job.permission === 'read') delete job.permissionSource;
      job.accountable = p.id;
      job.agent = recipient.id;
      job.manager = p.id;
      job.source = p.name;
      job.status = 'queued';
      this.event(job, p.id, recipient.id, text(answer, 1000), 'Delegation');
      this.note(p, job, 'Delegated to ' + recipient.name + '. ' + text(answer, 1000), true);
      recipient.messages.push({ time: Date.now(), sender: p.name, job: job.id, text: job.brief });
      return;
    }
    const owner = this.office.person(job.agent);
    const report = text(response.report, 1000) || text(answer, 400);
    const helper = job.consult;
    if (helper) {
      this.event(job, p.id, job.agent, text(answer, 6000), 'Reply');
      if (!issue?.blocking && !job.seating && text(answer))
        Object.assign(job.thread.at(-1), takeaways(response));
      this.note(p, job, 'I replied to ' + owner.name + '. ' + report);
      delete job.consult;
    }
    if (issue?.message) {
      this.flag(
        job,
        p.id,
        text(issue.message),
        issue.blocking === true,
        issue.blocking && needsAuthorization(issue) ? 'authorization' : 'issue',
        text(issue.topic, 100).toLowerCase(),
      );
      if (issue.blocking) {
        job.report = report;
        job.next = text(response.next, 500);
        return;
      }
    }
    if (helper) {
      job.status = 'queued';
      return;
    }
    job.report = report;
    job.next = text(response.next, 500);
    if (consult) {
      const peer = this.office.state.people.find((a) => a.id === consult.id && !a.fired && a !== p);
      const question = text(consult.question, 2000);
      if (
        !peer ||
        (job.projectId && !this.office.projects.eligible(job.projectId, peer.id)) ||
        !question ||
        job.solo ||
        job.thread.filter((e) => e.kind === 'Question').length >= 2
      ) {
        this.flag(job, p.id, 'I could not request further help. Please advise. ' + question, true);
        return;
      }
      if (job.projectId) this.office.projects.activate(job.projectId, peer.id);
      job.consult = { agent: peer.id, question };
      this.event(job, p.id, peer.id, question, 'Question');
      this.note(peer, job, p.name + ' asked me for input. ' + question);
      job.status = 'queued';
      return;
    }
    this.office.projects.prepareRevision(job);
    job.result = answer;
    if (!job.seating) Object.assign(job, takeaways(response));
    job.status = 'delivered';
    job.completed = Date.now();
    p.messages.push({ text: answer, time: job.completed, result: job.id });
    const chief = this.office.chief();
    const lead = this.responsible(job);
    job.reportTo =
      lead && lead !== p
        ? lead.id
        : chief && chief !== p && this.office.projects.allowed(job.projectId, chief.id)
          ? chief.id
          : null;
    if (chief && chief !== p && this.office.projects.allowed(job.projectId, chief.id))
      this.note(chief, job, p.name + ' reported back. ' + report);
    if (lead && lead !== chief && lead !== p)
      this.note(lead, job, p.name + ' reported back. ' + report);
  }
}
