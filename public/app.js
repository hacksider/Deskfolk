import { interactions } from '/interactions.js';
import { contributions, tips, sharedTip } from '/learning.js';
import { rooms, plans, planFor, lookFor, prints, pets, walkers } from './floors.js';
import { responsibility } from './positions.js';
import { activeWorker, activityTime, periods, productivity, projectCommits, projectProgress, scopedTasks, ticketLimit, tickets, workload } from './productivity.js';
import { marked } from '/marked.js';
import purify from '/purify.js';
import { avatar, drawRoom } from './art.js';

const $ = (s) => document.querySelector(s);
const dialog = $('dialog'),
  draft = $('#draft'),
  history = $('#history'),
  form = $('#composer');
const icon = (name) =>
  `<svg class="icon" aria-hidden="true"><use href="/icons.svg#${name}"/></svg>`;
const esc = (value) =>
  String(value ?? '').replace(
    /[&<>"']/g,
    (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c],
  );
const rich = (text) =>
  purify.sanitize(marked.parse(text, { breaks: true }), {
    ALLOWED_TAGS:
      'p b strong i em ul li ol pre code h1 h2 h3 h4 br blockquote hr table thead tbody tr td th s del'.split(
        ' ',
      ),
    ALLOWED_ATTR: [],
  });
const button = (action, title, symbol = '', id = '', style = '') =>
  `<button type="button" class="${style}" data-action="${action}" data-id="${esc(id)}">${symbol ? icon(symbol) : ''}${esc(title)}</button>`;
const dot = (busy) => '<i class="dot ' + (busy ? 'off' : '') + '"></i>';
const face = (p) => `<canvas class="avatar" data-look="${p.look}"></canvas>`;
const first = (p) => p.name.split(' ')[0];
const time = (t) => new Date(t).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
const date = (t) =>
  new Date(t).toLocaleDateString([], { day: 'numeric', month: 'short', year: 'numeric' });
const today = (t) => (date(t) === date(Date.now()) ? 'Today' : date(t));
const menu = [
  ['office', 'Office', 'building-2'],
  ['team', 'Team', 'users'],
  ['projects', 'Projects', 'folder-git-2'],
  ['tasks', 'Tasks', 'clipboard-list'],
  ['reports', 'Reports', 'notebook-text'],
  ['reviews', 'Reviews', 'chart-no-axes-column'],
];
const templates = [
  [
    'Ava Chen',
    'Product Designer',
    'Empathetic visual thinker',
    'Sketch the user flow first. Deliver clear interaction states, accessible design decisions and a test plan.',
  ],
  [
    'Julian Cruz',
    'Software Engineer',
    'Pragmatic builder',
    'Favor small maintainable solutions. Supply working code, edge cases, and reproducible checks. Clearly label anything untested.',
  ],
  [
    'Nina Blake',
    'Marketing Strategist',
    'Curious experimenter',
    'Identify a specific audience, write compelling copy, and pair each campaign with a measurable experiment.',
  ],
  [
    'Sam Rivera',
    'Project Manager',
    'Calm organizer',
    'Break the goal into milestones with owners, dependencies, and a short list of risks.',
  ],
  [
    'Iris Tan',
    'Quality Analyst',
    'Constructive skeptic',
    'Find failure modes and prioritize realistic test cases by severity, with expected outcomes.',
  ],
];
const brand = 'GPT-6.3 Astra';
let state,
  selected = localStorage.person,
  layout = [],
  page = 0,
  frame = 0,
  waiting,
  recognition,
  speaking,
  drawer,
  disconnected;
const drafts = new Map();
const live = () => state.people.filter((p) => !p.fired);
const person = (id) => state.people.find((p) => p.id === id);
const chief = () => live().find((p) => p.kind === 'vp');
const current = () => person(selected);
const getJob = (id) => state.jobs.find((j) => j.id === id);
const working = (p) => state.jobs.find((j) => activeWorker(j) === p.id);
const resultNames = {
  blocked: 'Blocked',
  queued: 'Queued',
  waiting: 'Waiting for prerequisites',
  cancelled: 'Cancelled',
  delivered: 'Queued for manager review',
  done: 'Completed',
  working: 'Working',
  revision: 'Revision requested',
  accepted: 'Accepted',
  failed: 'Failed',
  retried: 'Retried',
};
function faces() {
  document.querySelectorAll('[data-look]').forEach((el) => avatar(el, +el.dataset.look));
}
function notify(message) {
  if (dialog.open) {
    $('#error').textContent = message;
    return;
  }
  clearTimeout(waiting);
  $('#toast').textContent = message;
  waiting = setTimeout(() => ($('#toast').textContent = ''), 4500);
}
function show(title, body, view) {
  const scroll = dialog.open && view && view === drawer ? dialog.scrollTop : 0;
  drawer = view;
  dialog.innerHTML =
    '<div class="heading"><h2>' +
    esc(title) +
    '</h2><button class="right square" type="button" data-action="close" aria-label="Close">' +
    icon('x') +
    '</button></div>' +
    body +
    '<p id="error" role="alert"></p>';
  if (!dialog.open) dialog.showModal();
  dialog.scrollTop = scroll;
  faces();
}
let openTasks = new Map();
function card(p, profile = false) {
  const active = working(p);
  const count = openTasks.get(p.id) || 0;
  return `<button class="card ${!profile && p.id === selected ? 'selected' : ''}" data-action="${profile ? 'profile' : 'select'}" data-id="${p.id}">${face(p)}
  <span class="details"><b>${esc(p.name)}</b><small>${esc(p.role)}</small>
  <span class="presence"><span>${dot(active)}${active?.reviewing ? 'Reviewing' : active ? 'Working' : 'Available'}</span>
  <span class="open-count${count > ticketLimit ? ' overload' : count ? ' loaded' : ''}">${count} open</span></span>
  ${count > ticketLimit ? '<small>Needs help · VP notified</small>' : ''}</span>${profile ? '<span class="right">' + icon('chevron-right') + '</span>' : ''}</button>`;
}
function roomPeople() {
  return (layout[page]?.people || []).map((p) => ({ ...p, working: !!working(p) }));
}
const lessMotion = matchMedia('(prefers-reduced-motion: reduce)');
function paint() {
  if (!state) return;
  const room = layout[page],
    style = planFor(state, room),
    desks = plans[style].desks;
  const idle = live().filter(
    (p) =>
      !working(p) &&
      !state.jobs.some((j) => j.status === 'queued' && (j.consult?.agent || j.agent) === p.id),
  );
  const moving =
    lessMotion.matches || state.quiet
      ? []
      : walkers(
          room,
          desks,
          idle,
          state.breaks.findLast((e) => e.walk),
          Date.now(),
        );
  const labels = $('#labels');
  const visitor = moving.find((w) => w.guest)?.p;
  const guest = labels.querySelector('.guest');
  if (guest && guest.dataset.id !== visitor?.id) guest.remove();
  if (visitor && guest?.dataset.id !== visitor.id)
    labels.insertAdjacentHTML(
      'beforeend',
      button('select', first(visitor).slice(0, 12), '', visitor.id, 'guest'),
    );
  for (const node of labels.querySelectorAll('[data-action="select"]')) {
    const w = moving.find((w) => w.p.id === node.dataset.id);
    const desk = desks[room?.people.findIndex((p) => p.id === node.dataset.id)];
    if (!desk && !w) continue;
    node.style.left = (w ? Math.max(46, Math.min(514, w.x)) : desk[0] - 14) / 5.6 + '%';
    node.style.top = (w ? w.y - 76 : desk[1] - 64) / 3.5 + '%';
    node.style.zIndex = w ? '2' : '';
  }
  drawRoom(
    $('#scene'),
    roomPeople(),
    selected,
    frame++,
    layout[page]?.floor,
    planFor(state, layout[page]),
    lookFor(state, layout[page]),
    moving,
  );
}
function renderRoom() {
  const people = roomPeople(),
    room = layout[page];
  const arrow = (action, name, iconName) =>
    layout.length > 1
      ? `<button class="square" data-action="${action}" aria-label="${name}" title="${name}">${icon(iconName)}</button>`
      : '';
  $('#floors').innerHTML = room
    ? arrow('prev', 'Previous room', 'chevron-left') +
      `<button data-action="team" class="room-label" title="Browse team floors">${icon('layers')}<span>Floor ${room.floor} · ${esc(room.title)}</span>${icon('chevrons-up-down')}</button>` +
      arrow('next', 'Next room', 'chevron-right') +
      '<button class="square" title="Change layout" aria-label="Change layout" data-action="layout">' +
      icon('panels-top-left') +
      '</button>'
    : '';
  $('#scene').setAttribute(
    'aria-label',
    room
      ? 'Pixel art office · ' +
          room.title +
          ' · ' +
          prints[lookFor(state, room).scene] +
          ' · ' +
          petLabel(room)
      : 'Pixel art office',
  );
  $('#labels').innerHTML = plans[planFor(state, room)].desks
    .map(([x, y], i) => {
      const p = people[i];
      if (!p && i !== Math.max(people.length, 2)) return '';
      const recent = state.breaks?.at(-1);
      const social =
        p &&
        !p.working &&
        recent?.pair.includes(p.id) &&
        (recent.pending || Date.now() - recent.time < 12000);
      return `<button class="${p ? (p.id === selected ? 'chosen' : '') : 'vacant'}" data-action="${p ? 'select' : 'hire'}" data-id="${p?.id || ''}" style="left:${(x - 14) / 5.6}%;top:${(y - (p ? 64 : 22)) / 3.5}%">${p ? dot(p.working) + esc(first(p).slice(0, 12)) : icon('plus') + 'Hire'}${social ? '<span aria-hidden="true" class="coffee-icon">' + icon('coffee') + '</span>' : ''}</button>`;
    })
    .join('');
  paint();
}
let panel = 'chat',
  filter = 'all';
const timeline = $('#timeline');
function renderConversations(p) {
  const visible = !!p && panel === 'interactions';
  form.hidden = visible && filter === 'fun';
  $('#destination').hidden =
    form.hidden || !projects().some((project) => accessFor(project, p?.id));
  if (form.hidden) stopVoice();
  const views = $('#views'),
    filters = $('#filters');
  views.innerHTML = p
    ? ['chat', 'interactions']
        .map(
          (k) =>
            `<button data-action="panel" data-id="${k}" aria-pressed="${panel === k}">${icon(k === 'chat' ? 'message-circle' : 'messages-square')}${k === 'chat' ? 'Chat' : 'Interactions'}</button>`,
        )
        .join('')
    : '';
  history.hidden = visible;
  timeline.hidden = !visible;
  $('#quick').hidden = visible;
  filters.innerHTML = '';
  if (!visible) {
    timeline.innerHTML = '';
    return;
  }
  filters.innerHTML =
    ['all', 'work', 'fun']
      .map(
        (k) =>
          `<button data-action="filter" data-id="${k}" aria-pressed="${filter === k}">${k[0].toUpperCase() + k.slice(1)}</button>`,
      )
      .join('') + button('coffee', 'Coffee break', 'coffee', p.id, 'right');
  const groups = interactions(state, p.id, filter);
  const top = timeline.scrollTop;
  let day = '';
  timeline.innerHTML =
    groups
      .map((group) => {
        const fun = group.kind === 'fun';
        const stamp =
          day === date(group.updated) ? '' : '<div class="date">' + today(group.updated) + '</div>';
        day = date(group.updated);
        const title = fun
          ? `<div class="scene-title">${icon('coffee')}${esc(group.title)}<small>${group.source === 'live' ? 'Past AI break' : 'Simulated · 0 tokens'}</small></div>`
          : `<button class="scene-title" data-action="job" data-id="${group.id}">${icon('clipboard-list')}<span>${esc(group.title)}</span>${icon('arrow-up-right')}</button>`;
        const tip =
          group.tip && sharedTip(state, getJob(group.tip.job), group.tip.from, group.tip.to);
        const lines = group.lines
          .map((line) => {
            const author = person(line.from);
            const audience = line.to !== line.from ? ' → ' + (person(line.to)?.name || 'You') : '';
            const details = author
              ? face(author)
              : '<span class="self-icon">' + icon('user-round') + '</span>';
            const text = fun
              ? '<p>' + esc(line.message) + '</p>'
              : '<div class="rich">' + rich(line.message) + '</div>';
            return `<div class="turn">${details}<div><div class="speaker"><b>${esc(author?.name || 'You')}</b><time>${time(line.time)}</time></div>
      ${fun ? '' : '<small>' + esc(line.kind + audience) + '</small>'}
      ${line.message.length > 360 ? `<details><summary>${esc(line.message.slice(0, 100))}…</summary>${text}</details>` : text}</div></div>`;
          })
          .join('');
        return (
          stamp +
          `<article class="scene ${fun ? 'fun' : ''}">${title}${tip ? '<p class="insight">' + icon('book-open') + esc(tip) + '</p>' : ''}${lines}
      ${fun && group.story ? `<a target="_blank" rel="noopener noreferrer" href="${esc(group.story.url)}">${esc(group.story.source)} · ${date(group.story.published)}</a>` : ''}
      ${group.pending ? '<p class="busy">On a coffee break…</p>' : ''}
      ${group.error ? '<p>' + esc(group.error) + '</p>' : ''}</article>`
        );
      })
      .join('') ||
    `<p class="sub empty">${filter === 'work' ? 'Assignments and team discussions will appear here.' : 'No conversations here yet. Start a coffee break with a teammate.'}</p>`;
  timeline.scrollTop = top;
}
function setPanel(next, category = 'all') {
  panel = next;
  filter = category;
  timeline.scrollTop = 0;
  renderConversations(current());
  faces();
  if (next === 'chat') history.scrollTop = history.scrollHeight;
}
function coffee(id) {
  const idle = (p) =>
    !working(p) &&
    !state.jobs.some((j) => j.status === 'queued' && (j.consult?.agent || j.agent) === p.id) &&
    !state.breaks.some((b) => b.pending && b.pair.includes(p.id));
  const from = person(id);
  const options = live().filter((p) => p !== from && idle(p));
  if (!idle(from)) return notify(first(from) + ' is busy. Try again when available.');
  if (!options.length) return notify('A coffee break needs another available teammate.');
  show(
    'Coffee break',
    `<form id="breakForm">
    <p class="sub">Pick a teammate and topic for ${esc(first(from))}. The conversation is randomly simulated on this computer and uses zero model tokens.</p>
    <label>Chat with<select name="to">${options.map((p) => `<option value="${p.id}">${esc(p.name)}</option>`).join('')}</select></label>
    <label>Topic<select name="topic">${state.topics.map((t) => `<option>${esc(t)}</option>`).join('')}</select></label>
    <div class="row"><button class="primary">${icon('coffee')}Start break</button></div></form>`,
  );
  $('#breakForm').onsubmit = submit(async (d) => {
    await update({ action: 'coffee', from: id, ...d });
    dialog.close();
    setPanel('interactions', 'fun');
  });
}
function toolSummary(job) {
  if (!job?.toolsUsed?.length) return '';
  return `<details class="used-tools"><summary>Tools used · ${job.toolsUsed.length}</summary>${job.toolsUsed.map((name) => '<small>' + esc(name) + '</small>').join('')}</details>`;
}
function renderChat() {
  const p = current(),
    busy = p && working(p);
  renderConversations(p);
  $('#contact').innerHTML = p
    ? `<div class="portrait">${face(p)}${dot(busy)}</div><span class="details"><b>${esc(p.name)}</b><small>${esc(p.role)}</small></span><button id="more" data-action="profile" data-id="${p.id}" aria-label="Employee details" title="Employee details">${icon('ellipsis')}</button>`
    : '<h2>Start your team</h2>';
  form.classList.toggle('hidden', !p);
  draft.placeholder = p ? 'Message ' + first(p) + '…' : '';
  $('#send').disabled = !!busy;
  const bottom = history.scrollHeight - history.scrollTop - history.clientHeight < 65;
  let lastDate = '';
  history.innerHTML = p
    ? p.messages
        .map((m, i) => {
          let stamp = '';
          if (lastDate !== date(m.time)) {
            stamp = '<div class="date">' + today(m.time) + '</div>';
            lastDate = date(m.time);
          }
          const action =
            m.hire && !person(m.hire)?.fired
              ? button('profile', 'Meet ' + first(person(m.hire)), 'contact', m.hire, 'link')
              : m.recommendation
                ? button('candidate', 'Review candidate', 'user-round-plus', i, 'link')
                : m.error && getJob(m.error)?.status === 'failed'
                  ? button('retry', 'Retry', 'rotate-ccw', m.error, 'link')
                  : Number.isInteger(m.question) && !getJob(m.link)?.issues[m.question]?.resolved
                    ? button(
                        'resolve',
                        'Answer question',
                        'message-circle',
                        m.link + '/' + m.question,
                        'link',
                      )
                    : m.completion
                      ? button(
                          'completion',
                          'Read completion report',
                          'clipboard-check',
                          m.link,
                          'link',
                        )
                      : m.link
                        ? button('job', 'View task', 'arrow-up-right', m.link, 'link')
                        : m.result && getJob(m.result)?.type !== 'chat'
                          ? button('job', 'View work', 'arrow-up-right', m.result, 'link')
                          : '';
          const linked = getJob(m.job || m.result || m.error || m.link);
          const projectName = getProject(linked?.projectId)?.name || linked?.projectName;
          return (
            stamp +
            `<div class="message ${m.sender ? 'mine' : ''}">${projectName ? '<small>' + esc(projectName) + '</small>' : ''}<div class="bubble rich">${m.sender ? esc(m.text) : rich(m.text)}</div>
      ${m.result && !m.hire ? toolSummary(getJob(m.result)) : ''}
      ${m.completion && linked?.completion ? previewCard(linked, true) : ''}
      ${action}${!m.hire && (m.result || m.error) && getJob(m.result || m.error)?.productivity ? button('productivity', 'View productivity', 'chart-column', m.result || m.error, 'link') : ''}<div class="meta">${m.sender && m.sender !== 'You' ? esc(m.sender) + ' · ' : ''}${time(m.time)}
      ${m.sender || m.error ? '' : `<button title="Read aloud" aria-label="Read aloud" data-action="speak" data-id="${i}">${icon('volume-2')}</button><button title="Copy message" aria-label="Copy message" data-action="copy" data-id="${i}">${icon('copy')}</button>`}</div></div>`
          );
        })
        .join('') + (busy ? '<p class="busy">' + esc(first(p)) + ' is working…</p>' : '')
    : 'Hire an employee to start a conversation.';
  if (bottom || history.dataset.agent !== selected || busy)
    history.scrollTop = history.scrollHeight;
  const destination = $('#destination');
  const previous = history.dataset.agent === selected ? destination.value : '';
  const accessible = projects().filter((project) => accessFor(project, selected));
  const active = p?.kind === 'vp' && accessible.find((x) => x.id === state.activeProjectId);
  destination.innerHTML =
    (accessible.some((x) => x.kind !== 'office' && x.automatic)
      ? '<option value="">' + (active ? 'Active · ' + esc(active.name) : 'Auto · Project name or recent VP follow-up') +
        '</option><option value="none" ' +
        (previous === 'none' ? 'selected' : '') +
        '>Chat · No project</option>'
      : '<option value="">Chat · No project</option>') +
    accessible
      .map(
        (project) =>
          `<option value="${project.id}" ${previous === project.id ? 'selected' : ''}>${p.kind === 'vp' ? 'Plan & delegate' : project.kind === 'office' ? 'Office task' : accessFor(project, selected) === 'auto' ? 'Auto access' : project.grants[selected] === 'edit' ? 'Edit task' : 'Read task'} · ${esc(project.name)}</option>`,
      )
      .join('');
  history.dataset.agent = selected;
  $('#quick').innerHTML = p
    ? (p.kind === 'vp'
        ? button('plan', 'Who should I hire?', 'user-round-plus')
        : button('profile', 'View profile', 'contact', p.id)) +
      button('assign', 'Assign task', 'clipboard-plus', p.id)
    : button('hire', 'Hire an agent', 'plus');
}
function render() {
  openTasks = workload(state.jobs);
  const team = live();
  if (!team.some((p) => p.id === selected)) {
    selected = team[0]?.id;
    draft.value = drafts.get(selected) || '';
  }
  layout = rooms(team);
  page = Math.max(
    0,
    layout.findIndex((room) => room.people.some((p) => p.id === selected)),
  );
  $('#model').innerHTML = dot(!state.online) + brand + ' · High';
  $('#model').title =
    (state.online ? 'ChatGPT connected' : 'Check ChatGPT login') + ' · High reasoning';
  $('#count').innerHTML = dot(false) + team.length + ' ' + (team.length === 1 ? 'agent' : 'agents');
  for (const [section, type] of [
    ['tasks', 'task'],
    ['reviews', 'review'],
  ]) {
    const count = state.jobs.filter(
      (j) =>
        j.type === type &&
        (j.status === 'delivered' ||
          j.status === 'working' ||
          (type === 'review' &&
            j.status === 'done' &&
            j.time > Number(localStorage.lastReview || 0))),
    ).length;
    const item = $('nav [data-action="' + section + '"]');
    item.querySelector('.pill')?.remove();
    if (count) item.insertAdjacentHTML('beforeend', '<span class="pill">' + count + '</span>');
  }
  const reportTab = $('nav [data-action="reports"]');
  renderProjectLive();
  const waiting = questions();
  $('#questions').innerHTML = waiting.length
    ? `<button data-action="questions">${icon('message-circle')}<span><b>${waiting.length === 1 ? esc(label(waiting[0].issue.from)) + ' has a question' : waiting.length + ' questions for you'}</b> · ${esc(waiting[0].issue.message)}</span><i class="right">${icon('chevron-right')}</i></button>`
    : '';
  const unread = completions().filter((j) => !j.completion.read);
  if (unread.length) {
    const latest = unread[0];
    $('#questions').insertAdjacentHTML(
      'beforeend',
      `<button class="finished" data-action="completion" data-id="${latest.id}">${icon('clipboard-check')}<span><b>${esc(reporter(latest))} · Completed</b> · ${esc(latest.completion.title)}</span><i class="right">${unread.length > 1 ? '+' + (unread.length - 1) : ''}${icon('chevron-right')}</i></button>`,
    );
  }
  reportTab.querySelector('.pill')?.remove();
  const count = taskJobs().flatMap(openIssues).length;
  if (count)
    reportTab.insertAdjacentHTML('beforeend', '<span class="pill alert">' + count + '</span>');
  else if (unread.length)
    reportTab.insertAdjacentHTML('beforeend', '<span class="pill">' + unread.length + '</span>');
  const start = Math.max(0, Math.floor(team.findIndex((p) => p.id === selected) / 3) * 3);
  const visible = team.slice(start, start + 3);
  $('#team').innerHTML =
    '<div class="section-title"><h2>Your team</h2><span class="pill">' +
    team.length +
    '</span><button data-action="team">View all ' +
    icon('arrow-right') +
    '</button></div><div class="cards">' +
    visible.map((p) => card(p)).join('') +
    (visible.length < 3 ? button('hire', 'Hire agent', 'plus', '', 'card dash') : '') +
    '</div>';
  renderRoom();
  renderChat();
  faces();
  if (dialog.open) {
    if (drawer === 'tasks' || drawer === 'reviews') listJobs(drawer);
    else if (drawer?.startsWith('job:')) jobDetails(drawer.slice(4));
    else if (drawer === 'team') teamList();
    else if (drawer === 'projects') projectsList();
    else if (drawer === 'status') statusBoard();
    else if (drawer?.startsWith('memory:')) projectHistory(drawer.slice(7));
    else if (drawer === 'lessons') lessonBook();
    else if (drawer === 'reports') reports();
    else if (drawer === 'completions') completionList();
    else if (drawer?.startsWith('completion:')) showCompletion(drawer.slice(11), true);
    else if (drawer === 'questions') inbox();
    else if (drawer === 'productivity') dashboard();
  }
}
function choose(id, view = 'chat', visit = false) {
  panel = view;
  filter = 'all';
  timeline.scrollTop = 0;
  stopVoice();
  drafts.set(selected, draft.value);
  localStorage.person = selected = id;
  draft.value = drafts.get(id) || '';
  resize();
  dialog.close();
  render();
  if (innerWidth <= 780 && !visit) $('aside').scrollIntoView({ behavior: 'smooth' });
}
async function update(data) {
  const next = await fetch(
    data ? '/action' : '/state',
    data
      ? {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(data),
        }
      : { headers: { 'If-None-Match': String(state?.revision) } },
  ).catch(() => {
    throw Error('Cannot reach Deskfolk. Start the local server and try again.');
  });
  if (disconnected) {
    disconnected = false;
    $('#toast').textContent = '';
    if (state) refreshStatus();
  }
  if (next.status === 304) return;
  const fresh = await next.json();
  if (fresh.error) throw Error(fresh.error);
  if (state && fresh.revision < state.revision) return fresh.id;
  const firstLoad = !state;
  const before = currentSafe();
  state = fresh;
  render();
  if (firstLoad && location.hash === '#status') openProjectStatus();
  const last = current()?.messages.findLast((m) => m.result === before?.id);
  if (
    before &&
    before.agent === selected &&
    getJob(before.id)?.productivity &&
    !dialog.open &&
    panel === 'chat'
  )
    openDashboard(before.id);
  if (
    before &&
    before.agent === selected &&
    last?.result &&
    localStorage.autoplay === 'true' &&
    !recognition &&
    !document.hidden &&
    last.result !== speaking
  ) {
    speaking = last.result;
    speak(last.text);
  }
  return fresh.id;
}
function currentSafe() {
  const p = state && current();
  return p && working(p);
}
function petLabel(room) {
  const [name, kind] = pets[lookFor(state, room).pet];
  return name + ' the ' + kind;
}
function changeLayout() {
  const room = layout[page],
    current = planFor(state, room),
    by = state.layouts?.find((x) => x.team === room.name)?.by;
  show(
    'Arrange ' + room.name,
    '<div class="insight">' +
      icon('palette') +
      '<div><b>' +
      prints[lookFor(state, room).scene] +
      '</b><p>Change the artwork, windows, floors and lounge. Everyone keeps their desk.</p>' +
      button('shuffleDecor', 'Shuffle look', 'shuffle', '', 'outline') +
      '</div></div>' +
      '<p class="sub">Current layout · ' +
      plans[current].name +
      ' · ' +
      petLabel(room) +
      (by ? ' · Chosen by ' + esc(label(by)) : '') +
      '</p>' +
      plans
        .map(
          (plan, i) =>
            `<button class="report-card" data-action="applyLayout" data-id="${i}"><span><b>${plan.name}</b><small>${plan.description}</small></span>${icon(i === current ? 'check' : 'chevron-right')}</button>`,
        )
        .join('') +
      '<form id="rearrange"><label>Let a teammate choose<select name="who">' +
      live()
        .filter((p) => p.team === room.name || p.kind === 'vp')
        .map((p) => `<option value="${p.id}">${esc(p.name)}</option>`)
        .join('') +
      '</select></label><p class="sub">Simulated locally using their personality and work style. Changes apply to the whole floor.</p><button class="primary">Let them rearrange</button></form>',
  );
  $('#rearrange').onsubmit = submit(async (d) => {
    await update({ action: 'arrange', team: room.name, agent: d.who });
    dialog.close();
  });
}
function teamList() {
  show(
    'Team floors',
    `<button class="report-card" data-action="lessons">${icon('book-open')}<span><b>Team lessons</b><small>${
      taskJobs()
        .filter((j) => j.status === 'accepted' && j.learn)
        .flatMap(tips).length
    } active · Learn from accepted work</small></span><span class="right">${icon('chevron-right')}</span></button>` +
      (chief()
        ? `<div class="organize"><div><b>${esc(chief().name)}</b><small>Manages team placement</small></div>${button('organize', 'Organize floors', 'panels-top-left', '', 'outline')}</div>`
        : '') +
      layout
        .map(
          (room) => `<section class="team-room">
      <button data-action="visit" data-id="${room.people[0].id}">${icon('layers')} Floor ${room.floor} · ${esc(room.title)} <span class="right">${room.people.length}/4 ${icon('arrow-up-right')}</span></button>
      ${room.people.map((p) => card(p, true)).join('')}</section>`,
        )
        .join('') +
      '<div class="row">' +
      button('hire', 'Hire agent', 'plus', '', 'primary') +
      '</div>',
    'team',
  );
}
function organize() {
  const vp = chief();
  if (!vp) return notify('Hire a VP to organize the office.');
  if (working(vp)) return notify(first(vp) + ' is working. Try again when available.');
  show(
    'Organize team floors',
    `<form id="seating">
    <p class="sub">${esc(first(vp))} can move people between teams or delegate the layout. Each team has a floor with up to six desks per room. Git permissions stay the same.</p>
    <label>Seating instructions<textarea name="brief" required maxlength="1800">Group everyone by the work they do. Decide which team each person belongs to. Keep good placements in place.</textarea></label>
    <label>Who should plan the layout?<select name="lead"><option value="vp">Let ${esc(first(vp))} decide</option><option value="delegate">Delegate to a teammate</option></select></label>
    <small>${state.requireApproval ? 'VP hiring is disabled.' : 'Your VP can hire a coordinator if needed.'} Delegating starts a tracked task. Moves take effect when the plan is ready.</small>
    <div class="row"><button class="primary">Ask ${esc(first(vp))}</button></div></form>`,
  );
  $('#seating').onsubmit = submit(async (d) => {
    await update({
      action: 'start',
      agent: vp.id,
      type: 'chat',
      brief:
        'Organize our team floors. ' +
        (d.lead === 'delegate' ? 'Delegate the seating plan to a teammate using organizer. ' : '') +
        d.brief,
    });
    choose(vp.id);
  });
}
function notebook(id) {
  const assignments = projects().filter(
    (p) =>
      p.grants[id] &&
      projectJobs(p.id).some(
        (j) =>
          j.agent === id ||
          j.originalAgent === id ||
          j.manager === id ||
          j.thread?.some((e) => e.from === id),
      ),
  );
  const entries = taskJobs()
    .filter((j) => j.status === 'accepted')
    .flatMap((j) =>
      contributions(j)
        .filter((n) => n.from === id && n.reflection)
        .map(
          (n) =>
            `<button class="report-card" data-action="job" data-id="${j.id}">${icon('book-open')}<span><b>${j.memoryOff ? 'Paused' : today(j.decided)} · ${j.agent === id ? 'Own work' : 'Helped ' + esc(label(j.agent))}</b>${esc(n.reflection)}<small>${esc(summary(j))}</small></span></button>`,
        ),
    );
  show(
    'Experience · ' + label(id),
    (assignments.length
      ? '<h3>Projects</h3><div class="row">' +
        assignments
          .map((p) => button('projectHistory', p.name, 'folder', p.id, 'outline'))
          .join('') +
        '</div><h3 class="sub">Personal reflections</h3>'
      : '') +
      '<p class="sub">Only this employee uses these personal notes on related assignments. Open the source task to manage reuse.</p>' +
      (entries.join('') || '<p>No reflections from accepted work yet.</p>') +
      button('profile', 'Profile', 'arrow-left', id, 'link'),
  );
}
function profile(id) {
  const p = person(id);
  const owned = taskJobs().filter(
    (j) =>
      j.accountable === id && !['accepted', 'revision', 'cancelled', 'retried'].includes(j.status),
  );
  show(
    'Employee profile',
    card(p) +
      '<div class="line"><b>' +
      esc(p.trait) +
      ' · ' +
      esc(p.hobby) +
      '</b><small>Hired by ' +
      esc(p.by) +
      '</small></div><div class="line"><b>' +
      esc(p.team) +
      '</b><small>Floor ' +
      layout.find((room) => room.people.includes(p))?.floor +
      (p.placedBy ? ' · Placed by ' + esc(p.placedBy) : '') +
      '</small></div><p class="sub">' +
      esc(p.method) +
      (p.viewpoint ? '</p><p class="sub"><b>My perspective</b> · ' + esc(p.viewpoint) : '') +
      '</p><p class="sub"><b>Delegation</b> · ' +
      esc(responsibility(p)) +
      (p.reason ? '</p><p class="sub"><b>Why I joined</b> · ' + esc(p.reason) : '') +
      '</p><p class="sub">' +
      state.jobs.filter((j) => j.agent === id && j.status === 'accepted').length +
      ' accepted tasks · ' +
      brand +
      ' · High</p><div class="row">' +
      button('fire', 'Fire', 'user-round-minus', id, 'danger') +
      button('rename', 'Rename', 'pencil', id, 'outline') +
      (p !== chief() && chief()
        ? button('review', 'Evaluate', 'chart-no-axes-column', id, 'outline')
        : '') +
      button('select', 'History', 'history', id, 'outline') +
      button('notebook', 'Experience', 'book-open', id, 'outline') +
      button('chat', 'Chat', 'message-circle', id, 'primary') +
      '</div>' +
      (owned.length
        ? '<h3>Responsible for · ' +
          owned.length +
          '</h3>' +
          owned
            .map(
              (j) =>
                `<button class="job" data-action="job" data-id="${j.id}"><strong>${esc(summary(j))}</strong><small>${esc(label(j.agent))} · ${esc(phase(j))}</small></button>`,
            )
            .join('')
        : ''),
  );
}
function hire(candidate) {
  const options = [...templates];
  if (!chief())
    options.unshift([
      'Lena Torres',
      'Vice President',
      'Decisive strategist',
      'Lead hiring, review performance and delegate requirements.',
      'vp',
    ]);
  if (!live().some((p) => p.kind === 'bsa'))
    options.unshift([
      'Kai Santos',
      'Business Systems Analyst',
      'Methodical investigator',
      'Map workflows and requirements, then write testable acceptance criteria.',
      'bsa',
    ]);
  if (candidate)
    options.unshift([candidate.name, candidate.role, candidate.trait, candidate.method]);
  show(
    candidate ? 'VP recommendation' : 'Hire an agent',
    `<form id="recruit">
    <label>Role template<select name="template">${options.map((t, i) => '<option value="' + i + '">' + esc(t[1]) + '</option>').join('')}<option value="-1">Custom role</option></select></label>
    <div class="row"><canvas class="avatar" data-look="${state.nextLook}"></canvas><label style="flex:1">Name<input name="name" maxlength="40" required></label></div>
    <label>Role<input name="role" required maxlength="60"></label>
    <label>Personality<input name="trait" required maxlength="48"></label>
    <label>How they work<textarea name="method" required maxlength="480"></textarea></label>
    <div class="row"><small>${brand} · High</small><button class="primary">${icon('user-round-plus')}Hire agent</button></div></form>`,
  );
  const f = $('#recruit'),
    fields = f.elements;
  function fill() {
    const t = options[fields.template.value] || ['', '', '', ''];
    ['name', 'role', 'trait', 'method'].forEach((k, i) => {
      fields[k].value = t[i];
      fields[k].readOnly = !!t[4] && i !== 0;
    });
  }
  fields.template.onchange = fill;
  fill();
  f.onsubmit = submit(async (d) => {
    const kind = options[d.template]?.[4];
    const id = await update({
      ...d,
      kind,
      byVP: !!((candidate && d.template === '0') || kind === 'bsa'),
      action: 'hire',
    });
    choose(id);
    notify(person(id).name + ' joined your team.');
  });
}
function submit(fn) {
  return async (e) => {
    e.preventDefault();
    const target = e.currentTarget,
      btn = target.querySelector('.primary');
    btn.disabled = true;
    try {
      await fn(Object.fromEntries(new FormData(target)));
    } catch (err) {
      notify(err.message);
    } finally {
      btn.disabled = false;
    }
  };
}
const projects = () => state.projects || [];
const getProject = (id) => projects().find((p) => p.id === id);
function accessFor(project, id) {
  if (!id || !project || project.blocked?.includes(id)) return '';
  return project.grants[id] || (project.automatic ? 'auto' : '');
}
const projectJobs = (id) => state.jobs.filter((j) => j.projectId === id);
const projectOwner = (id) =>
  projectJobs(id).find(
    (j) =>
      j.source === 'You' &&
      !j.previous &&
      !j.requestFor &&
      !['cancelled', 'retried'].includes(j.status),
  );
function projectHistory(id) {
  const project = getProject(id);
  if (!project) return projectsList();
  const jobs = projectJobs(id);
  show(
    project.name,
    `<p class="sub">${esc(project.path || 'Office project')} · ${jobs.length} ${jobs.length === 1 ? 'record' : 'records'}</p>
    <div class="insight">${icon('book-open')}<div><b>Project memory</b><p class="project-notes">${esc(project.notes || 'Save standing goals, constraints or decisions for everyone assigned here.')}</p>${button('projectNotes', 'Edit notes', 'pencil', id, 'link')}</div></div>
    <p class="sub">The team can recall these notes and up to four recent accepted reports. Private reflections stay with their authors.</p>
    <div class="row">${button('projects', 'Projects', 'arrow-left', '', 'link')}${button('batch', 'Assign more work', 'plus', id, 'primary')}</div>
    ${jobs.map((j) => `<button class="report-card" data-action="job" data-id="${j.id}">${face(person(j.agent))}<span><b>${esc(label(j.agent))} · ${esc(phase(j))}</b>${esc(summary(j))}<small>${today(j.time)} · ${j.type === 'chat' ? 'VP plan' : 'Task'}${j.memoryOff ? ' · Recall paused' : ''}</small>${j.report ? '<span>' + esc(j.report) + '</span>' : ''}${j.next ? '<small>Next · ' + esc(j.next) + '</small>' : ''}</span></button>`).join('')}`,
    'memory:' + id,
  );
}
function editNotes(id) {
  const project = getProject(id);
  show(
    'Project memory',
    `<form id="projectNotes"><label>Notes for ${esc(project.name)}<textarea name="notes" maxlength="8000" placeholder="Goals, constraints, decisions…">${esc(project.notes)}</textarea></label><p class="sub">Shared with employees working on this project. Put each test result and its full commit hash on the same line. Leave blank to clear. Keep secrets out of notes.</p><div class="row">${button('projectHistory', 'Back', 'arrow-left', id, 'link')}<button class="primary">Save notes</button></div></form>`,
  );
  $('#projectNotes').onsubmit = submit(async ({ notes }) => {
    await update({ action: 'projectNotes', id, notes });
    projectHistory(id);
  });
}
function batch(id) {
  show(
    'Assign projects',
    `<form id="batch"><p class="sub">Give each project its own brief. Available employees work in parallel. Busy people take their next assignment when free.</p>
    <div id="batchRows"></div><div class="row">${button('addProjectRow', 'Add another project', 'plus', '', 'outline')}<button class="primary">Start assignments</button></div></form>`,
  );
  addProjectRow(id);
  $('#batch').onsubmit = submit(async () => {
    const entries = [...$('#batchRows').children].map((row) => {
      const who = row.querySelector('.assignee').value;
      return {
        projectId: row.querySelector('.projectChoice').value,
        name: row.querySelector('input').value,
        agent: who === 'plan' ? chief()?.id : who,
        plan: who === 'plan',
        brief: row.querySelector('textarea').value,
      };
    });
    await update({ action: 'assignProjects', entries });
    projectsList();
  });
}
function addProjectRow(initial = '') {
  const rows = $('#batchRows');
  if (rows.children.length >= 12) return notify('Assign up to twelve projects at once.');
  const row = document.createElement('section');
  row.className = 'repo';
  row.innerHTML = `<div class="line"><b>Assignment</b>${button('removeProjectRow', 'Remove', 'x', '', 'link')}</div>
    <label>Project<select class="projectChoice"><option value="">New office project</option>${projects()
      .map((p) => `<option value="${p.id}">${esc(p.name)} · ${esc(p.path || 'Office')}</option>`)
      .join('')}</select></label>
    <label>Project name<input required maxlength="80" placeholder="Name this project"></label>
    <label>Assign to<select required class="assignee"></select></label>
    <label>Brief<textarea required maxlength="12000" placeholder="What should this team deliver?"></textarea></label><small></small>`;
  rows.append(row);
  const select = row.querySelector('.projectChoice'),
    input = row.querySelector('input'),
    who = row.querySelector('.assignee');
  select.value = initial || '';
  select.onchange = () => {
    const p = getProject(select.value),
      prior = p && projectOwner(p.id);
    input.disabled = !!p;
    input.parentElement.hidden = !!p;
    const available = live().filter((a) => !p || accessFor(p, a.id));
    who.innerHTML =
      (available.includes(chief())
        ? '<option value="plan">Plan & delegate · ' + esc(chief().name) + '</option>'
        : '') +
      available
        .map((a) => `<option value="${a.id}">${esc(a.name)} · ${esc(a.role)}</option>`)
        .join('');
    if (prior?.type === 'task' && available.some((a) => a.id === prior.agent))
      who.value = prior.agent;
    row.querySelector('small').textContent = !available.length
      ? 'No eligible employees. Check project access.'
      : !p || p.kind === 'office'
        ? 'Office project · No repository access'
        : p.pushTarget
          ? 'Git · ' + publishLabel(p)
          : 'Git · Local unless requested with /push';
  };
  select.onchange();
  row.querySelector('button').onclick = () => {
    if (rows.children.length > 1) row.remove();
    else notify('Keep at least one assignment.');
  };
  if (rows.children.length > 1) select.focus();
}
let statusScope = 'all', statusView = 'board', statusJobId, boardPerson = '', boardScroll;
function openProjectStatus() {
  if (!state) return;
  statusScope = getProject(state.activeProjectId)?.id || 'all';
  statusView = 'board';
  boardPerson = '';
  boardScroll = null;
  statusBoard();
}
window.addEventListener('hashchange', () => {
  if (location.hash === '#status') openProjectStatus();
});
const scopeName = (id) => id === 'all' ? 'All projects' : id === 'general' ? 'General office'
  : getProject(id)?.name || state.jobs.find((j) => j.projectId === id)?.projectName || 'Archived project';
const scopeJobs = (id) => id === 'all' ? state.jobs : id === 'general'
  ? state.jobs.filter((j) => !j.projectId) : projectJobs(id);
const stamp = (t) => today(t) + ' · ' + time(t);
function originalTask(job) {
  const seen = new Set();
  while (job.previous && !seen.has(job.id) && getJob(job.previous)) {
    seen.add(job.id);
    job = getJob(job.previous);
  }
  return job;
}
function statusTitle(job) {
  return summary(originalTask(job));
}
function workMessage(data) {
  if (disconnected) return 'Connection lost · Last known status';
  if (data.running.length) {
    const j = data.running[0];
    if (data.running.length > 1) return data.running.length + ' active · ' + data.running.map((step) =>
      label(activeWorker(step)) + (step.reviewing ? ' reviewing' : step.consult ? ' advising' : ' working')).join(' · ');
    return label(activeWorker(j)) + (j.reviewing ? ' reviewing' : j.consult ? ' advising' : ' working') + ' · ' + statusTitle(j);
  }
  if (data.stopped) return 'No active assignments · ' + label(data.blocked[0].agent) +
    (data.blocked[0].reviewError ? ' · Review interrupted' : ' · ' + statusTitle(data.blocked[0]));
  if (data.reviewing.length) return 'No active work · Awaiting management review';
  if (data.waiting.length) return 'No active work · Check the queue and prerequisites';
  if (data.accepted.length) return 'Last accepted · ' + label(data.accepted[0].agent) + ' · ' + statusTitle(data.accepted[0]);
  return 'No active assignments';
}
function renderProjectLive() {
  const id = getProject(state.activeProjectId)?.id || 'all';
  const data = projectProgress(scopeJobs(id));
  const other = id !== 'all' && state.jobs.some((j) => j.projectId !== id && j.type === 'task' &&
    (['blocked', 'failed'].includes(j.status) || j.reviewError || j.git?.pushError));
  const warn = disconnected || data.blocked.length || data.publishError || data.status === 'Stopped';
  const content = `<button data-action="status" data-id="${esc(id)}" title="Open project status" class="live-strip ${warn ? 'warn' : data.running.length ? 'on' : ''}">
    ${icon(disconnected ? 'wifi-off' : warn ? 'circle-pause' : data.running.length ? 'activity' : 'clipboard-list')}
    <span><b>${esc(scopeName(id))} · ${disconnected ? 'Offline' : esc(data.status)}</b>
      <small>${esc(workMessage(data))}</small></span>
    <span class="strip-counts">${data.blocked.length} blocked · ${data.waiting.length} waiting · ${data.accepted.length} accepted</span>
    ${icon('chevron-right')}</button>${other ? button('status', 'Other projects need attention', 'circle-alert', 'all', 'link') : ''}`;
  const host = $('#projectLive');
  if (host.innerHTML !== content) host.innerHTML = content;
}
function refreshStatus() {
  renderProjectLive();
  if (dialog.open && drawer === 'status') statusBoard();
}
function commitNote(j) {
  const g = j.git;
  if (!g?.commit) return '';
  const target = g.reversal ? 'Reversed' : g.synced ? 'Published to main and synced' :
    g.mainPushed ? 'Published to main' : g.pushed ? 'Published to branch' :
    g.localSynced ? 'Local main · No push' : j.status === 'accepted' ? 'Local commit' : 'Local draft';
  return '<small class="commit-line">' + icon('git-commit-horizontal') + esc(g.commit.slice(0, 10)) + ' · ' + target + '</small>';
}
function statusRow(j) {
  const actor = activeWorker(j);
  const owner = person(actor || j.agent);
  const issue = j.reviewError || j.error || openIssues(j).find((i) => i.blocking)?.message;
  const inputs = (j.depends || []).map(getJob).filter((t) => t && t.status !== 'accepted');
  const evidence = j.status === 'accepted' ? j.report || j.result : '';
  const info = j.status === 'waiting' ? inputs.map((t) => label(t.agent) + ' · ' + statusTitle(t)).join(' / ')
    : j.status === 'working' ? j.git?.progress : j.status === 'delivered' ? j.report : '';
  const draft = j.previous && getJob(j.previous);
  return `<button class="report-card work-row" data-action="statusJob" data-id="${j.id}">
    ${owner ? face(owner) : ''}<span><b>${esc(owner?.name)} · ${esc(phase(j))}</b>
    <small>${statusScope === 'all' ? esc(scopeName(j.projectId || 'general')) + ' · ' : ''}${esc(owner?.role)}${actor && actor !== j.agent ? ' · For ' + esc(label(j.agent)) : ''} · ${stamp(activityTime(j))}</small>
    <strong>${esc(statusTitle(j))}</strong>
    ${j.goalReview ? '<small>Final review against your request</small>' : ''}
    ${j.requestFor ? '<small>Supporting assignment</small>' : ''}
    ${issue || j.git?.pushError ? '<span class="alert"><span class="work-evidence">' + esc(issue || j.git.pushError) + '</span></span>' : ''}
    ${info ? '<span>' + (j.status === 'waiting' ? 'Waiting on ' : '') + esc(info) + '</span>' : ''}
    ${evidence ? '<span class="work-evidence">' + esc(evidence) + '</span>' : ''}
    ${commitNote(j) || (draft && j.status !== 'accepted' ? commitNote(draft) : '')}
    </span>${icon('chevron-right')}</button>`;
}
function requestRow(r) {
  return `<button class="request-row" data-action="statusView" data-id="request/${r.request.id}">
    <span><small>${stamp(r.request.time)} · ${esc(scopeName(r.request.projectId || 'general'))}</small>
    <b>${esc(summary(r.request))}</b></span>
    <span class="${r.done && r.status === 'Accepted' ? 'ok' : ''}">${esc(r.status)}<small>${r.accepted}/${r.steps.length} accepted</small></span>
    ${icon('chevron-right')}</button>`;
}
const ticketKey = (id) => 'DF-' + id.slice(0, 7).toUpperCase();
function commitList() {
  const rows = projectCommits(scopeJobs(statusScope));
  if (!rows.length) return '<p class="sub">No Deskfolk commits recorded here yet. Read-only tasks and reports produce no Git changes.</p>';
  return `<h3>Deskfolk commits · ${rows.length}</h3>
    <p class="sub">Each code change starts on a local task branch. Select a commit to review the ticket and its publication settings. To see all local branches in Git, run <code>git log --all --oneline --decorate</code>.</p>
    ${rows.map(({ job, commit, branch, message, state, reason, time }) => `
      <button class="report-card work-row" data-action="statusJob" data-id="${job.id}">
        ${icon('git-commit-horizontal')}<span><b>${esc(commit.slice(0, 10))} · ${esc(state)}</b>
        <small>${esc(scopeName(job.projectId))} · ${esc(label(job.agent))} · ${stamp(time)}</small>
        <strong>${esc(message?.title || statusTitle(job))}</strong>
        ${message?.body ? '<small>' + esc(message.body).replaceAll('\n', '<br>') + '</small>' : ''}
        <code>${esc(branch)}</code><small>${esc(reason)}</small></span>${icon('chevron-right')}
      </button>`).join('')}`;
}
function ticketCard({ job, assignee, question, dependencies }) {
  const mine = assignee === 'owner';
  const owner = person(assignee);
  const author = label(job.agent);
  const issue = mine ? job.issues[question] : openIssues(job).find((i) => i.blocking);
  const detail = issue?.message || job.reviewError || job.error || job.git?.pushError ||
    (job.status === 'accepted' ? job.report || job.result : job.status === 'working' ? job.git?.progress : '');
  const stateLabel = mine ? 'Answer needed' : job.reviewError ? 'Review interrupted' :
    job.recovery?.pending ? 'Finding a solution' : job.reviewing ? 'Reviewing' :
    issue?.kind === 'safety' ? 'Safety hold' : job.status === 'delivered' ? 'Awaiting review' :
    job.status === 'waiting' ? (job.awaitingIntegration ? 'Awaiting integration' : 'Waiting') : job.status === 'accepted' && job.git?.pushError ? 'Publish failed' :
    job.consult ? 'Consulting' : resultNames[job.status];
  return `<article class="ticket${mine ? ' mine' : ''}">
    <button class="ticket-main" data-action="statusJob" data-id="${job.id}">
      <span class="ticket-key">${ticketKey(originalTask(job).id)}<span>${esc(stateLabel)}</span></span>
      ${statusScope === 'all' ? '<small>' + esc(scopeName(job.projectId || 'general')) + '</small>' : ''}
      <b>${esc(statusTitle(job))}</b>
      ${detail ? '<span class="ticket-note">' + esc(detail) + '</span>' : ''}
      ${dependencies.length ? '<small>Waiting on ' + dependencies.map((id) => {
        const input = getJob(id);
        return esc(ticketKey(originalTask(input || {id}).id) + (input ? ' · ' + label(activeWorker(input) || input.agent) : ''));
      }).join(', ') + '</small>' : ''}
      ${job.git?.commit ? commitNote(job) : job.git?.verifiedInput ? '<small>Tested input · ' + esc(job.git.verifiedInput.slice(0,10)) + '</small>' : ''}
      <span class="ticket-person">${mine ? icon('user-round') : owner ? face(owner) : ''}
        <span><strong>${mine ? 'You' : esc(owner?.name || author)}</strong>
        <small>${mine ? 'Asked by ' + esc(label(issue.from)) : assignee !== job.agent ? 'For ' + esc(author) : esc(owner?.role)}</small></span></span>
      <small>${job.status === 'accepted' && job.decided ? 'Accepted ' + stamp(job.decided) :
        job.startedAt && job.status === 'working' ? 'Picked up ' + stamp(job.startedAt) : 'Updated ' + stamp(activityTime(job))}</small>
    </button>
    ${mine ? button('resolve', 'Answer & resume', 'message-circle', job.id + '/' + question, 'primary') : ''}
    ${job.completion ? button('completion', 'View report', 'clipboard-check', job.id, 'link') : ''}
  </article>`;
}
function ticketBoard() {
  const cards = tickets(scopeJobs(statusScope));
  const mine = cards.filter((c) => c.assignee === 'owner').length;
  const stages = [['todo', 'To do'], ['active', 'In progress'], ['help', 'Needs help'], ['review', 'In review'], ['done', 'Done']];
  const visible = cards.filter((c) => !boardPerson || c.assignee === boardPerson);
  return `<div class="board-tools">
    <select id="ticketPerson" aria-label="Filter tickets by assignee">
    <option value="">All assignees (${cards.length})</option>
    <option value="owner" ${boardPerson === 'owner' ? 'selected' : ''}>You (${mine})</option>
    ${state.people.filter((p) => !p.fired || cards.some((c) => c.assignee === p.id)).map((p) =>
      `<option value="${p.id}" ${boardPerson === p.id ? 'selected' : ''}>${esc(p.name)} (${cards.filter((c) => c.assignee === p.id).length})</option>`).join('')}
    </select>
    ${button('mine', boardPerson === 'owner' ? 'Show everyone' : 'Assigned to you · ' + mine, 'user-round', '', mine ? 'primary' : 'outline')}
    <small>Tickets move automatically as work changes.</small>
  </div><div class="lanes" tabindex="0" aria-label="Project tickets">
    ${stages.map(([key, title]) => {
      const entries = visible.filter((c) => c.stage === key);
      return `<section class="lane" data-stage="${key}"><h3>${title}<span>${entries.length}</span></h3>
        ${entries.map(ticketCard).join('') || '<small>No tickets</small>'}</section>`;
    }).join('')}</div>`;
}
function rememberBoard() {
  const lanes = $('.lanes');
  if (lanes) boardScroll = { x: lanes.scrollLeft, y: lanes.scrollTop, dialog: dialog.scrollTop };
}
function statusBoard() {
  if (drawer === 'status' && statusView === 'board') rememberBoard();
  const data = projectProgress(scopeJobs(statusScope));
  const { requests, accepted, blocked, waiting, reviewing, running, history } = data;
  const scopes = new Set(['all', ...projects().map((p) => p.id),
    ...taskJobs().map((j) => j.projectId || 'general')]);
  const choice = requests.find((r) => 'request/' + r.request.id === statusView);
  const metrics = [
    ['running', 'Active', running], ['blocked', 'Blocked', blocked], ['waiting', 'Waiting', waiting],
    ['reviewing', 'In review', reviewing], ['accepted', 'Accepted', accepted],
  ];
  const list = (rows) => rows.map(statusRow).join('') || '<p class="sub">No assignments in this view.</p>';
  const links = [['board', 'Board'], ['overview', 'Overview'], ['requests', 'Your requests'], ['team', 'People'], ['commits', 'Commits'], ['history', 'History']];
  const showMore = (key, title) => button('statusView', title, 'arrow-right', key, 'link');
  let body;
  if (statusView === 'board') {
    body = ticketBoard();
  } else if (choice) {
    body = showMore('requests', 'All requests') + '<h3>' + esc(choice.request.brief) + '</h3>' +
      '<p class="sub">' + esc(choice.status) + ' · ' + choice.accepted + ' of ' + choice.steps.length + ' steps accepted</p>' +
      (choice.report ? button('completion', 'Open completion report', 'clipboard-check', choice.report.id, 'outline') : '') +
      list(choice.steps);
  } else if (statusView === 'requests') {
    body = '<h3>Your requests</h3><p class="sub">Each plan counts once. All steps must pass review before the request is accepted.</p>' +
      (requests.map(requestRow).join('') || '<small>No requests yet.</small>');
  } else if (statusView === 'team') {
    body = '<h3>People on this work</h3>' + live().map((p) => {
      const active = running.find((j) => activeWorker(j) === p.id);
      const paused = blocked.filter((j) => j.agent === p.id).length;
      const pending = waiting.filter((j) => j.agent === p.id).length;
      const done = accepted.filter((j) => j.agent === p.id);
      const status = active ? (active.reviewing ? 'Reviewing' : 'Working') + ' · ' + statusTitle(active)
        : working(p) ? 'Busy elsewhere in the office' : 'No active assignment';
      return `<button class="report-card" data-action="statusView" data-id="person/${p.id}">${face(p)}
        <span><b>${esc(p.name)} · ${esc(p.role)}</b>${esc(status)}
        <small>${paused} blocked · ${pending} waiting · ${done.length} accepted</small>
        ${done.length ? '<span>Last accepted · ' + esc(statusTitle(done[0])) + '</span>' : ''}</span></button>`;
    }).join('');
  } else if (statusView.startsWith('person/')) {
    const id = statusView.slice(7);
    body = showMore('team', 'All people') + '<h3>' + esc(label(id)) + '</h3>' +
      list([...new Set(metrics.flatMap(([, , rows]) => rows))].filter((j) => j.agent === id || activeWorker(j) === id));
  } else if (statusView === 'commits') {
    body = commitList();
  } else if (statusView === 'history') {
    body = '<h3>Cancelled work and earlier drafts</h3><p class="sub">These versions do not count as accepted deliveries.</p>' + list(history);
  } else if (statusView === 'overview') {
    body = (requests.length ? '<h3>Latest request</h3>' + requestRow(requests[0]) : '') +
      (running.length ? '<h3>Working now</h3>' + list(running) : '') +
      (data.publishError ? '<h3>Publishing needs attention</h3>' + statusRow(data.publishError) : '') +
      (blocked.length ? '<h3>What’s holding up work</h3>' + list(blocked.slice(0, 2)) +
        (blocked.length > 2 ? showMore('blocked', 'See all ' + blocked.length + ' blockers') : '') : '') +
      (reviewing.length ? showMore('reviewing', 'See work awaiting review') : '') +
      '<h3>Recently accepted</h3>' + list(accepted.slice(0, 3)) +
      (accepted.length > 3 ? showMore('accepted', 'See all accepted work') : '');
  } else {
    const metric = metrics.find(([key]) => key === statusView);
    body = '<h3>' + metric[1] + '</h3>' + list(metric[2]);
  }
  show('Project status', `<section class="status-board">
    <select id="statusScope" aria-label="Show project">${[...scopes].map((id) =>
      `<option value="${esc(id)}" ${statusScope === id ? 'selected' : ''}>${esc(scopeName(id))}</option>`).join('')}</select>
    <div class="work-state ${data.blocked.length || disconnected ? 'warn' : ''}">
    <b>${disconnected ? 'Offline' : esc(data.status)}</b><span>${data.stopped && !disconnected ? 'No one is working on these assignments.' : esc(workMessage(data))}</span>
    ${data.lastActivity ? '<small>Last activity · ' + stamp(data.lastActivity) + '</small>' : ''}
    ${data.latestCommit ? '<span>Latest accepted commit</span>' + commitNote(data.latestCommit) : ''}</div>
    ${statusView === 'board' ? '' : `<div class="work-counts">${metrics.map(([key, name, rows]) =>
      `<button data-action="statusView" data-id="${key}" aria-pressed="${statusView === key}"><b>${rows.length}</b>${name}</button>`).join('')}</div>
    <small>Active includes live reviews. Accepted counts reviewed tasks, including research and supporting work.</small>`}
    <div class="work-tabs">${links.map(([key, name]) => button('statusView', name, '', key, statusView === key ? 'on' : '')).join('')}</div>
    ${body}</section>`, 'status');
  if ($('#ticketPerson')) {
    if (boardScroll) {
      $('.lanes').scrollTo(boardScroll.x, boardScroll.y);
      dialog.scrollTop = boardScroll.dialog;
    }
    $('#ticketPerson').onchange = (event) => filterTickets(event.target.value);
  }
  $('#statusScope').onchange = (event) => {
    statusScope = event.target.value;
    statusView = 'board';
    event.target.blur();
    filterTickets('');
  };
}
function filterTickets(personId) {
  boardPerson = personId;
  boardScroll = null;
  drawer = null;
  statusBoard();
  if (boardPerson) {
    const target = $('.lane[data-stage=help]:has(.ticket)') || $('.lane[data-stage=active]:has(.ticket)') ||
      $('.lane[data-stage=review]:has(.ticket)') || $('.lane:has(.ticket)');
    if (target) $('.lanes').scrollLeft = target.offsetLeft;
  }
}
function projectSummary(id) {
  const { goal, focus, status, latestCommit, publishError, blocked, reviewing, running, waiting, accepted } =
    projectProgress(projectJobs(id));
  const g = latestCommit?.git;
  const target = g?.mainPushed || g?.synced ? 'Published to origin/main'
    : g?.pushed ? 'Task branch published to origin' : 'Local branch';
  const issue = focus && openIssues(focus).find((entry) => entry.blocking);
  return `<div class="project-status"><p><b>${esc(status)}</b>${goal ? ' · ' + esc(summary(goal)) : ''}</p>
    <small>${running.length} active · ${waiting.length} queued or waiting · ${reviewing.length} in review · ${blocked.length} need attention · ${accepted.length} accepted</small>
    ${focus ? `<p>${esc(phase(focus) || status)} · ${esc(summary(focus))}${issue ? '<br>' + esc(issue.message) : focus.error ? '<br>' + esc(focus.error) : ''}</p>${button('job', 'Open current work', 'arrow-right', focus.id, 'link')}` : ''}
    ${g ? '<p>Latest accepted commit <code>' + esc(g.commit.slice(0, 10)) + '</code> · ' + esc(target) + '</p>' : ''}
    ${publishError ? '<p class="alert">' + esc(publishError.git.pushError) + '</p>' : ''}
    </div>`;
}
function publishLabel(p) {
  return p.syncMain ? 'Publish to main and sync folder' : p.pushTarget ? 'Push task branches' : 'Local by default';
}
function projectsList() {
  show(
    'Projects',
    `<p class="sub">Your VP uses the active Git project until you clear it. You can still name another project or choose No project for one message.</p>
    <div class="row">${button('access', 'Connect Git', 'folder-git-2', '', 'outline')}${button('batch', 'Assign projects', 'plus', '', 'primary')}</div>
    ${projects()
      .map(
        (
          p,
        ) => `<article class="repo"><h3>${icon(p.kind === 'office' ? 'folder' : 'folder-git-2')}${esc(p.name)}</h3><small>${esc(p.path || 'Office project')}</small>
      <p>${p.kind === 'office' ? 'No repository' : publishLabel(p)} · ${p.automatic && p.kind !== 'office' ? 'Automatic Git access' : 'Current participants'}<br>${
        live()
          .filter((a) => p.grants[a.id] || (p.kind !== 'office' && accessFor(p, a.id)))
          .map(
            (a) =>
              esc(a.name) +
              ' · ' +
              (accessFor(p, a.id) === 'auto'
                ? p.kind === 'office'
                  ? 'Auto'
                  : 'Auto · Edit on implementation'
                : p.grants[a.id] === 'edit'
                  ? 'Edit'
                  : 'Read'),
          )
          .join('<br>') || 'None yet'
      }</p>
      ${button('status', 'Project status', 'activity', p.id, 'outline')}
      ${projectSummary(p.id)}
      ${p.kind !== 'office' && p.automatic && accessFor(p, chief()?.id)
        ? (state.activeProjectId === p.id
          ? '<p><b>Active for VP chat</b> · ' + button('clearActive', 'Clear', 'x', p.id, 'link') + '</p>'
          : button('makeActive', 'Make active for VP chat', 'pin', p.id, 'link'))
        : ''}
      ${button('projectHistory', 'Memory & history', 'book-open', p.id, 'link')}
      <div class="row">${button('access', 'Access', 'settings-2', p.id, 'outline')}${accessFor(p, chief()?.id) ? button('planProject', 'Run project', 'network', p.id, 'outline') : ''}
      ${live().some((a) => accessFor(p, a.id)) ? button('projectTask', 'New task', 'plus', p.id, 'primary') : ''}</div></article>`,
      )
      .join('')}`,
    'projects',
  );
}
function permissionForm(id) {
  const project = getProject(id);
  show(
    project ? 'Project access' : 'Connect project',
    `<form id="permissions">
    ${project ? '<p class="sub">' + esc(project.path || project.name) + '</p>' : '<label>Local Git root<input name="path" required placeholder="F:\\git\\my-project" autocomplete="off"></label>'}
    <div ${project?.kind === 'office' ? 'hidden' : ''}>
    <label>Local test URL (optional)<input type="url" name="testUrl" placeholder="http://localhost:5180/" value="${esc(project?.testUrl)}"></label>
    <label>What can I test?<input name="previewLabel" maxlength="100" placeholder="Example · Leave request demo" value="${esc(project?.previewLabel)}"></label>
    <p class="sub">Use a trusted running demo with fictional data. Completion reports capture the signed-out page at desktop and phone widths. Screenshots stay on this PC.</p>
    <label>After management approval<select name="publish">
      <option value="local">Keep local unless requested with /push</option>
      <option value="origin" ${project?.pushTarget && !project.syncMain ? 'selected' : ''}>Push new task branches to origin</option>
      <option value="main" ${project?.syncMain ? 'selected' : ''}>Publish to main and sync folder</option>
    </select></label>
    <p class="sub">Main mode publishes a task branch, then updates origin/main and your clean main checkout by fast-forward only. Include “local only” in an assignment to skip publishing.</p>
    <label class="line">Sync approved local-only commits to local main<input type="checkbox" name="syncLocal" ${project?.syncLocal ? 'checked' : ''}></label>
    <small>Updates a clean main folder only when it still matches the starting commit. This setting never pushes to GitHub.</small>
    </div><details><summary>Access exceptions (optional)</summary>
    ${live()
      .map(
        (
          p,
        ) => `<label class="permission">${face(p)}<span>${esc(p.name)}<small>${esc(p.role)}</small></span>
      <select name="${p.id}" aria-label="Access for ${esc(p.name)}">${[
        ['auto', 'Automatic'],
        ['blocked', 'No access'],
        ...(project?.kind === 'office'
          ? []
          : [
              ['read', 'Read only'],
              ['edit', 'Edit'],
            ]),
      ]
        .map(
          ([k, v]) =>
            '<option value="' +
            k +
            '" ' +
            ((project ? accessFor(project, p.id) || 'blocked' : 'auto') === k ? 'selected' : '') +
            '>' +
            v +
            '</option>',
        )
        .join('')}</select></label>`,
      )
      .join('')}
    </details><p class="sub">${project?.kind === 'office' ? 'Project notes and accepted reports are shared with assigned employees.' : 'File names and requested code go to OpenAI through your ChatGPT login. Only connect code you’re authorized to share. Keep secrets out of committed files.'}</p>
    <div class="row">${project ? button('disconnect', 'Disconnect', 'unlink', id, 'danger') : button('projects', 'Back', 'arrow-left')}<button class="primary">${project ? 'Save access' : 'Connect project'}</button></div></form>`,
  );
  $('#permissions').onsubmit = submit(async (d) => {
    const grants = Object.fromEntries(
      live()
        .filter((p) => ['read', 'edit'].includes(d[p.id]))
        .map((p) => [p.id, d[p.id]]),
    );
    const blocked = live()
      .filter((p) => d[p.id] === 'blocked')
      .map((p) => p.id);
    await update({
      action: 'configureProject',
      id,
      path: d.path,
      testUrl: d.testUrl.trim(),
      previewLabel: d.previewLabel,
      grants,
      automatic: true,
      autoPush: ['origin', 'main'].includes(d.publish),
      syncMain: d.publish === 'main',
      syncLocal: !!d.syncLocal,
      blocked,
    });
    projectsList();
  });
}
function planProject(id) {
  const p = getProject(id);
  show(
    'Run ' + p.name,
    `<form id="planning"><label>Goal for ${esc(p.name)}<textarea name="brief" required maxlength="12000" placeholder="Have the team investigate, implement and review…"></textarea></label>
    <p class="sub">${esc(first(chief()))} will assign the work and have the team check the result against your description. ${p.kind === 'office' ? 'This project has its own memory and no repository.' : p.pushTarget ? publishLabel(p) + ' after approval.' : 'Prefix with /push to publish accepted commits on task branches.'}</p>
    <div class="row"><button class="primary">Start work</button></div></form>`,
  );
  $('#planning').onsubmit = submit(async (d) => {
    const agent = chief().id;
    await update({ action: 'start', type: 'chat', agent, projectId: id, brief: d.brief, projectGoal: true });
    projectsList();
  });
}
function repositoryField(projectId) {
  if (!projects().length) return '';
  return `<label>Project<select name="projectId">${projects().some((p) => p.kind !== 'office' && p.automatic) ? '<option value="">Auto · Match Git project by name</option>' : ''}<option value="none">No project</option>${projects()
    .map(
      (p) =>
        `<option value="${p.id}" ${projectId === p.id ? 'selected' : ''}>${esc(p.name)} · ${esc(p.path || 'Office')}</option>`,
    )
    .join('')}</select></label><small id="scope"></small>`;
}
function chooseProject() {
  const f = $('#assignment'),
    select = f.elements.projectId;
  if (!select) return;
  const refresh = () => {
    const project = getProject(select.value);
    for (const o of f.elements.who.options) o.disabled = !!project && !accessFor(project, o.value);
    if (!f.elements.who.selectedOptions[0] || f.elements.who.selectedOptions[0].disabled)
      f.elements.who.value = [...f.elements.who.options].find((o) => !o.disabled)?.value || '';
    const permission = accessFor(project, f.elements.who.value);
    $('#scope').textContent = !project
      ? select.value === ''
        ? 'Name one connected repository in the brief to use its Git permissions.'
        : ''
      : project.kind === 'office'
        ? 'Office project · No repository access'
        : permission === 'auto' || permission === 'edit'
          ? (permission === 'auto' ? 'Automatic access · ' : 'Edit access · ') +
            (project.pushTarget
              ? publishLabel(project) + ' after review.'
              : 'Local branch by default. Use /push to publish.')
          : permission === 'read'
              ? 'Read access · Inspection and reporting only.'
              : 'Grant employee access in Projects first.';
    for (const box of f.querySelectorAll('[name=depends]')) {
      const input = getJob(box.value);
      box.disabled = !!input.projectId && input.projectId !== select.value;
      if (box.disabled) box.checked = false;
    }
    f.querySelector('.primary').disabled = !!project && !permission;
  };
  select.onchange = refresh;
  f.elements.who.onchange = refresh;
  refresh();
}
function gitStatus(j) {
  if (!j.projectId) return '';
  const project = getProject(j.projectId),
    g = j.git;
  if (project?.kind === 'office')
    return button(
      'projectHistory',
      project.name + ' · Memory & history',
      'book-open',
      project.id,
      'link',
    );
  if (j.officeProject)
    return '<small>' + esc(j.projectName) + ' · Disconnected office project</small>';
  return `<article class="repo"><h3>${icon('folder-git-2')}${esc(project?.name || g?.name || 'Disconnected project')} · ${j.permission === 'edit' ? 'Edit' : 'Read'}</h3>
    ${g ? `<small>Base commit ${esc(g.base.slice(0, 10))}</small>` : ''}
    ${g?.progress && j.status === 'working' ? '<p>' + esc(g.progress) + '</p>' : ''}
    ${g?.files?.length ? '<details><summary>' + g.files.length + ' files inspected</summary><pre>' + esc(g.files.join('\n')) + '</pre></details>' : ''}
    ${project?.syncMain && j.localOnly && j.status === 'accepted' && !g?.reversal && !g?.pushed && (g?.commit || (j.previous && getJob(j.previous)?.git?.commit)) && j.permission === 'edit' && ['auto', 'edit'].includes(project.grants[j.agent]) ? button('publishApproved', 'Publish approved snapshot to main', 'git-branch', j.id, 'outline') : ''}
    ${
      g?.commit
        ? `<p>Local commit <b>${esc(g.commit.slice(0, 10))}</b></p>
      ${g.message ? '<strong>' + esc(g.message.title) + '</strong><p>' + esc(g.message.body).replaceAll('\n', '<br>') + '</p>' : ''}
      <code>${esc(g.branch)}</code><pre>${esc(g.stats)}</pre>
      <small>Git whitespace checks passed. ${g.checked.length} JS or JSON files validated. Deskfolk did not run project tests.</small>
      ${g.localError ? '<p class="alert">Local sync pending · ' + esc(g.localError) + '</p>' : g.localSynced && !g.pushed ? '<p>Synced to local main · No push</p>' : ''}
      ${g.consolidated ? '<p>Includes the full revision from ' + esc(g.reviewedSnapshot.slice(0, 10)) + '.</p>' : ''}
      ${g.pushed ? '<p>' + (g.synced ? 'Published to origin/main · Folder synced' : g.mainPushed ? 'Published to origin/main · Folder sync pending' : 'Task branch published to origin') + ' · ' + today(g.synced || g.pushed) + '</p>' : j.localOnly ? '<p>Local only · Automatic publishing off for this task</p>' : ''}
      ${g.pushError ? '<p class="alert">' + esc(g.pushError) + (g.retryAt ? ' Automatic retry scheduled.' : '') + '</p>' : ''}
      ${project && !g.reversal && (!g.pushed || (g.pushError && project.syncMain)) && j.status === 'accepted' && ['auto', 'edit'].includes(project.grants[j.agent]) ? button('push', project.syncMain && !j.localOnly ? (g.pushed ? 'Retry main sync' : 'Publish to main and sync') : 'Push branch to origin', 'git-branch', j.id, 'outline') : ''}
      ${g.reversal ? `<p>Reversal by ${esc(label(g.reversal.by))} · ${esc(g.reversal.commit.slice(0, 10))}</p><code>${esc(g.reversal.branch)}</code><small>Original branches unchanged. Future tasks using this input start from the restored snapshot.</small>` : project && j.status === 'accepted' && ['auto', 'edit'].includes(project.grants[j.agent]) ? button('reverse', 'Reverse on new local branch', 'undo-2', j.id, 'outline') : ''}
      <div class="row">${project ? button('diff', 'Review diff', 'git-compare', j.id, 'outline') : ''}${button('branch', 'Copy branch', 'copy', j.id, 'outline')}</div>`
        : j.status === 'delivered'
          ? '<p>No commit created.</p>'
          : ''
    }
  ${project ? button('projectHistory', 'Memory & history', 'book-open', project.id, 'link') : ''}
  </article>`;
}
async function reviewDiff(id) {
  const data = await fetch('/action', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ action: 'projectDiff', id }),
  }).then((r) => r.json());
  if (data.error) throw Error(data.error);
  show(
    'Local changes',
    button('job', 'Back to task', 'arrow-left', id, 'link') +
      '<pre class="patch">' +
      data.diff
        .split('\n')
        .map(
          (line) =>
            '<span class="' +
            (line.startsWith('+') ? 'plus' : line.startsWith('-') ? 'minus' : '') +
            '">' +
            esc(line) +
            '</span>',
        )
        .join('\n') +
      '</pre>',
    'diff',
  );
}

function assign(id, review = false, projectId = '') {
  if (review && !chief()) return notify('Hire a Vice President to run reviews.');
  const options = live().filter((p) => !review || p !== chief());
  if (!options.length) return notify('Hire a teammate first.');
  show(
    review ? 'Ask the VP to evaluate' : 'Assign a task',
    `<form id="assignment">
  ${review ? '' : repositoryField(projectId)}
  <label>${review ? 'Employee' : 'Assign to'}<select name="who">${options.map((p) => `<option value="${p.id}" ${p.id === id ? 'selected' : ''}>${esc(p.name)} · ${esc(p.role)}</option>`).join('')}</select></label>
  <label>${review ? 'Focus (optional)' : 'Task brief'}<textarea name="brief" placeholder="${review ? 'What should the VP look for?' : 'Describe the outcome, constraints, and what a good result looks like…'}" maxlength="${review ? 2000 : 12000}" ${review ? '' : 'required'}></textarea></label>
  ${review ? '' : inputs()}
    <p class="sub">${review ? 'Your VP will review up to five recent task deliveries and your feedback.' : 'Managers and leads can delegate within their team. The VP can delegate across teams. Anyone can request specialist work and combine the results. Choose Independent work only to keep the assignment with one person.'}</p>
  <div class="row"><button class="primary">${review ? 'Start review' : 'Assign task'}</button></div></form>`,
  );
  chooseProject();
  $('#assignment').onsubmit = submit(async (d) => {
    const job = await update({
      action: 'start',
      type: review ? 'review' : 'task',
      agent: review ? chief().id : d.who,
      subject: review ? d.who : null,
      brief: d.brief,
      projectId: d.projectId === 'none' ? undefined : d.projectId || undefined,
      noProject: d.projectId === 'none',
      solo: d.mode === 'solo',
      depends: new FormData($('#assignment')).getAll('depends'),
    });
    jobDetails(job);
  });
}
const taskJobs = () => state.jobs.filter((j) => j.type === 'task');
const openIssues = (j) => (j.issues || []).filter((issue) => !issue.resolved);
const label = (id) => person(id)?.name || 'You';
const summary = (j) => {
  const title = j.brief.split('\n')[0];
  return title.length > 125 ? title.slice(0, 122) + '…' : title;
};
const phase = (j) =>
  j.reviewError
    ? 'Review interrupted'
    : j.issues?.some((i) => i.kind === 'question' && !i.resolved)
      ? 'Waiting for your answer'
      : j.reviewHelp && !['cancelled', 'accepted'].includes(j.status)
        ? 'Review · Asking ' + label(j.reviewHelp.to)
        : j.reviewing
          ? 'In review with ' + label(j.reviewing)
          : j.status === 'delivered' &&
              (j.reviewLead || j.accountable) &&
              (j.reviewLead || j.accountable) !== j.agent
            ? 'Review queued · ' + label(j.reviewLead || j.accountable)
            : j.consult && ['working', 'queued'].includes(j.status)
              ? 'Asking ' + first(person(j.consult.agent))
              : resultNames[j.status];
function inputs() {
  const options = taskJobs().filter(
    (j) => !['revision', 'cancelled', 'retried'].includes(j.status),
  );
  return `<label>Work style<select name="mode"><option value="auto">Delegate and collaborate as needed</option><option value="solo">Independent work only</option></select></label>
  ${options.length ? `<details class="requirements"><summary>Prerequisites (optional)</summary><small>Starts automatically after management accepts the selected deliveries.</small><div>${options.map((j) => `<label><input type="checkbox" name="depends" value="${j.id}"><span>${esc(summary(j))}<small>${esc(label(j.agent))} · ${esc(phase(j))}</small></span></label>`).join('')}</div></details>` : ''}`;
}
function riskSignature(issue) {
  const s = issue.signoff;
  return s && [s.outcome, s.name, s.role, today(s.time), time(s.time)].join(' · ');
}
function issueDetails(job, issue, index) {
  const signed = riskSignature(issue);
  const question = issue.kind === 'question';
  const pending = issue.kind === 'issue' && !signed && !issue.resolved;
  const heading =
    (issue.resolved && issue.blocking ? 'Resolved' : signed) ||
    (issue.resolved
      ? 'Resolved'
      : question
        ? 'Question for you'
        : pending
          ? 'Awaiting manager sign-off'
          : issue.blocking
            ? 'Blocked'
            : 'Risk');
  const response = question
    ? 'Answer question'
    : issue.blocking
      ? 'Resolve & decide'
      : 'Add resolution';
  return `<article class="notice ${issue.resolved ? 'resolved' : ''}">
    <b>${esc(heading)}</b>
    <p>${esc(label(issue.from))} · ${esc(issue.message)}</p>
    ${signed ? '<p>' + (issue.resolved && issue.blocking ? esc(signed) + '<br>' : '') + esc(issue.signoff.reason) + '</p>' : ''}
    ${issue.resolved && issue.resolution !== issue.signoff?.reason ? '<small>' + esc(issue.resolution) + '</small>' : ''}
    ${!issue.resolved && (!pending || issue.blocking) && issue.kind !== 'failure' ? button('resolve', response, 'message-circle', job.id + '/' + index, 'link') : ''}
    </article>`;
}
function activity(j) {
  if (j.type !== 'task') return '';
  const upstream = j.depends.map(getJob);
  const downstream = taskJobs().filter((x) => x.depends?.includes(j.id));
  const links = (title, items) =>
    items.length
      ? `<h3>${title}</h3>` +
        items
          .map(
            (x) =>
              `<button class="related" data-action="job" data-id="${x.id}">${icon('corner-down-right')}<span>${esc(label(x.agent))} · ${esc(summary(x))}<small>${esc(phase(x))}</small></span></button>`,
          )
          .join('')
      : '';
  return `<section class="activity">
    ${accountability(j)}
    ${j.issues.map((issue, index) => issueDetails(j, issue, index)).join('')}
    ${j.requestFor ? links('Requested by ' + esc(label(j.requestedBy)) + ' · ' + esc(j.expertise), [getJob(j.requestFor)]) : ''}
    ${links(
      'Team contributions',
      upstream.filter((x) => x.requestFor === j.id),
    )}
    ${links(
      'Prerequisites',
      upstream.filter((x) => x.requestFor !== j.id),
    )}
    ${j.thread.length ? '<h3>Team discussion</h3>' : ''}
    ${j.thread.map((e) => `<div class="exchange">${e.from ? face(person(e.from)) : icon('user-round')}<div><small>${esc(label(e.from))}${e.from !== e.to ? ' → ' + esc(label(e.to)) : ''} · ${esc(e.kind)} · ${time(e.time)}</small><div class="rich">${rich(e.message)}</div></div></div>`).join('')}
    ${j.report ? `<article class="recap"><b>${esc(label(j.agent))} · Report</b><p>${esc(j.report)}</p>${j.next ? '<small>Next step · ' + esc(j.next) + '</small>' : ''}</article>` : ''}
    ${links(
      'Follow-up tasks',
      downstream.filter((x) => x.id !== j.requestFor),
    )}
    ${['queued', 'waiting', 'blocked', 'failed'].includes(j.status) ? button('stopTask', 'Cancel task', 'circle-x', j.id, 'link') : ''}
  </section>`;
}
let period = 'week',
  scope = 'office';
function openDashboard(id) {
  const job = id && getJob(id);
  scope = job ? job.projectId || 'vp' : 'office';
  period = job?.productivity || 'week';
  dashboard();
}
function dashboard() {
  const vp = chief();
  if (scope === 'vp' && !vp) scope = 'office';
  const tasks = scopedTasks(state, scope, vp?.id);
  const data = productivity(state.people, tasks, period);
  const { delivered, accepted, revisions, rate, awaiting, blocked, inProgress, bins, team } = data;
  const max = Math.max(1, ...bins.flatMap((b) => [b.delivered, b.accepted]));
  const dayLabel = (d) =>
    new Date(d * 86400000).toLocaleDateString(undefined, {
      day: 'numeric',
      month: 'short',
      timeZone: 'UTC',
    });
  const plot = bins
    .map((b) => {
      const label = dayLabel(b.start) + (b.end !== b.start ? ' – ' + dayLabel(b.end) : '');
      const desc = label + ' · ' + b.delivered + ' delivered · ' + b.accepted + ' accepted';
      return `<div role="img" aria-label="${esc(desc)}" title="${esc(desc)}" class="day-bar">
        <div class="bars">${['delivered', 'accepted'].map((key) => `<span class="${key}" style="height:${(100 * b[key]) / max}%"><b>${b[key] || ''}</b></span>`).join('')}</div>
        <small>${esc(label)}</small></div>`;
    })
    .join('');
  const note = blocked
    ? 'I’d start with the blocked or failed tasks. Open Reports to see what needs a decision.'
    : awaiting
      ? 'Management is reviewing deliveries. Accepted work releases dependent tasks automatically.'
      : inProgress
        ? 'Work is in the queue or underway. I’ll count each delivery when it arrives.'
        : !tasks.length
          ? 'Assign a task to start tracking deliveries. Chats and coffee breaks stay out of these numbers.'
          : !delivered && !accepted && !revisions
            ? 'There’s no activity in this period. Try a longer range.'
            : 'All caught up. No assignments are waiting for action.';
  const choices = [
    ['office', 'Entire office'],
    ...(vp ? [['vp', first(vp) + '’s accessible work']] : []),
    ...projects().map((p) => [p.id, p.name]),
  ];
  if (!choices.some(([v]) => v === scope)) choices.push([scope, 'Archived project']);
  const content = `<section class="analytics">
    <div class="chart-tools">
    <div role="group" aria-label="Chart period">${Object.entries(periods)
      .map(
        ([value, title]) =>
          `<button data-action="period" data-id="${value}" aria-pressed="${value === period}">${title}</button>`,
      )
      .join('')}</div>
    <select aria-label="Chart scope" id="chartScope">${choices.map(([v, title]) => `<option value="${esc(v)}" ${v === scope ? 'selected' : ''}>${esc(title)}</option>`).join('')}</select></div>
    <div class="metrics">${[
      [delivered, 'Delivered'],
      [accepted, 'Accepted'],
      [revisions, 'Revisions'],
      [rate === null ? '—' : rate + '%', 'Approval rate'],
    ]
      .map(([n, label]) => `<div><small>${label}</small><strong>${n}</strong></div>`)
      .join('')}</div>
    <div class="graph">
      <div class="legend"><h3>Task activity</h3><span class="delivered"></span>Delivered<span class="accepted"></span>Accepted</div>
      <div class="plot">${plot}${!delivered && !accepted ? '<strong>No deliveries or approvals yet</strong>' : ''}</div>
    </div>
    <div class="insight">${vp ? face(vp) : icon('chart-column')}<div><b>${esc(vp?.name || 'Office update')}</b><p>${esc(note)}</p></div></div>
    <div class="now"><b>Right now</b><span>${inProgress} in progress</span><span>${awaiting} for review</span><span>${blocked} blocked or failed</span></div>
    ${
      team.length
        ? `<table><thead><tr><th>Team member</th><th aria-sort="descending">Open ↓</th><th>Delivered</th><th>Accepted</th><th>Revisions</th></tr></thead><tbody>
      ${team
        .sort((a, b) => b.open - a.open)
        .map(
          (r) => `<tr>
        <th scope="row"><div>${face(person(r.id))}<span>${esc(r.name)}${r.former ? ' (former)' : ''}<small>${esc(r.role)}</small></span></div></th>
        <td data-label="Open"><span class="open-count${r.open ? ' loaded' : ''}">${r.open}</span></td>
        <td data-label="Delivered">${r.delivered}</td><td data-label="Accepted">${r.accepted}</td><td data-label="Revisions">${r.revisions}</td></tr>`,
        )
        .join('')}
    </tbody></table>
    <small>Open counts current assignments, including waiting and blocked tasks. Reviews and consultations count toward the person handling them. The date range applies to completed activity.</small>`
        : ''
    }
    <small>Each submitted version counts once on delivery. Approvals and revision requests count on the decision date. Approval rate is the share of decisions accepted.</small>
    <div class="row">${button('reports', 'Team reports', 'notebook-text', '', 'outline')}${button('tasks', 'View tasks', 'clipboard-list', '', 'primary')}</div>
  </section>`;
  const previous = dialog.open && drawer === 'productivity' && $('.analytics');
  if (previous) {
    const offset = dialog.scrollTop;
    const target = document.activeElement;
    previous.outerHTML = content;
    faces();
    if (target.id === 'chartScope') $('#chartScope').focus({ preventScroll: true });
    if (target.dataset.action === 'period')
      $('.chart-tools [aria-pressed=true]').focus({ preventScroll: true });
    dialog.scrollTop = offset;
  } else show('Team productivity', content, 'productivity');
  $('#chartScope').onchange = (e) => {
    scope = e.target.value;
    dashboard();
  };
}
const completions = () =>
  taskJobs()
    .filter((j) => j.completion)
    .sort((a, b) => b.decided - a.decided);
const reporter = (job) => person(job.completion.from)?.name || 'Deskfolk';
function completionList() {
  show(
    'Completion reports',
    button('reports', 'Team reports', 'arrow-left', '', 'link') +
      completions()
        .map((job) => {
          const p = person(job.completion.from);
          return `<button class="report-card" data-action="completion" data-id="${job.id}">
          ${p ? face(p) : icon('clipboard-check')}
          <span><b>${esc(reporter(job))}${job.completion.read ? '' : ' · New'}</b>
          <small>${today(job.decided)} · ${time(job.decided)} · ${esc(getProject(job.projectId)?.name || 'Office')}</small>
          ${esc(job.completion.title)}</span></button>`;
        })
        .join(''),
    'completions',
  );
}
function previewCard(job, compact = false) {
  const project = getProject(job.projectId);
  const p = job.completion.preview;
  if (!project?.testUrl && !p?.captured)
    return compact || !project || project.kind === 'office' ? '' :
      '<h3>Test this project</h3><p class="sub">No local test URL yet. Connect a running demo to add screenshots.</p>' +
      button('access', 'Set test URL', 'settings-2', project.id, 'link');
  const current = p?.url === project?.testUrl;
  const ready = current && p?.status === 'ready';
  const pending = current && p?.status === 'pending';
  const info = pending ? 'Taking screenshots…' : !current ? 'Preview has not been checked.'
    : p?.status === 'browser' ? 'Install Edge or Chrome to take screenshots.'
    : 'No preview available. Start the app and check the local URL.';
  const link = ready
    ? `<a target="_blank" rel="noopener noreferrer" href="${esc(p.url)}">Test locally ↗ · ${esc(p.url)}</a>`
    : project?.testUrl ? `<small>${esc(info)}</small>` : '';
  return `<section class="preview"><b>${esc(project?.previewLabel || 'Local preview')}</b>
    ${link}
    ${p?.captured ? `<small>${ready ? 'Captured' : 'Previous capture'} · ${today(p.captured)} · ${time(p.captured)}${!ready ? ' · ' + esc(p.title || p.source) : ''}</small>
      <div>${p.images.map((name, i) => `<a target="_blank" rel="noopener noreferrer" href="/previews/${esc(name)}"><img loading="lazy" src="/previews/${esc(name)}" alt="${i ? 'Phone' : 'Desktop'} screenshot"><small>${i ? 'Phone' : 'Desktop'} ↗</small></a>`).join('')}</div>` : ''}
    ${compact ? '' : '<small>Shows the running app at capture time. Its version may differ from the reviewed commit.</small>'}
    ${compact || !project?.testUrl || pending ? '' : button('refreshPreview', 'Check & refresh screenshots', 'refresh-cw', job.id, 'link')}
    </section>`;
}
async function showCompletion(id, refreshing = false) {
  const job = getJob(id);
  const report = job.completion;
  const author = person(report.from);
  show(
    'Completion report',
    `<div class="exchange">${author ? face(author) : icon('clipboard-check')}<div>
      <b>${esc(reporter(job))}</b><small>${today(job.decided)} · ${time(job.decided)} · ${esc(getProject(job.projectId)?.name || 'Office')}</small>
      </div></div>
      <p class="completion-text">${esc(report.text)}</p>
      ${previewCard(job)}
      <h3>Reviewed work</h3>
      ${report.tasks
        .map(getJob)
        .map((step) =>
          button(
            'job',
            label(step.agent) + ' · ' + summary(step),
            'arrow-up-right',
            step.id,
            'related',
          ),
        )
        .join('')}
      ${button('completions', 'All completion reports', 'clipboard-check', '', 'link')}`,
    'completion:' + id,
  );
  if (!refreshing && !report.read) await update({ action: 'readCompletion', id });
}
function reports() {
  const jobs = taskJobs();
  const finished = completions();
  const unread = finished.filter((j) => !j.completion.read).length;
  const issues = jobs.flatMap((j) => openIssues(j));
  const waiting = jobs.filter((j) => j.status === 'waiting').length;
  const ready = jobs.filter((j) => j.status === 'delivered').length;
  const ordered = [...jobs].sort(
    (a, b) =>
      Number(!!openIssues(b).length) - Number(!!openIssues(a).length) ||
      (b.completed || b.time) - (a.completed || a.time),
  );
  show(
    'Team reports',
    `
    ${finished.length ? button('completions', 'Completion reports' + (unread ? ' · ' + unread + ' new' : ''), 'clipboard-check', '', 'link') : ''}
    <div class="totals">${[
      [issues.length, 'Open issues'],
      [waiting, 'Waiting'],
      [ready, 'Manager review'],
    ]
      .map(([n, title]) => `<div><strong>${n}</strong><small>${title}</small></div>`)
      .join('')}</div>
    <p class="sub">${jobs.length ? 'Open a report to see the discussion, resolve issues or review the work.' : 'Assign a task to start collecting updates from the team. Risks and blockers appear here first.'}</p>
    ${ordered
      .map(
        (j) => `<button class="report-card" data-action="job" data-id="${j.id}">
      ${face(person(j.agent))}
      <span><b>${esc(label(j.agent))}</b>${accountability(j)}<small>${esc(phase(j))} · ${today(j.completed || j.time)} · ${time(j.completed || j.time)}</small>
      <strong>${esc(summary(j))}</strong>
      ${j.issues
        .filter((i) => i.signoff && !(i.blocking && i.resolved))
        .map((i) => '<small>' + esc(riskSignature(i)) + '</small>')
        .join('')}
      ${openIssues(j)
        .map(
          (i) =>
            `<span class="alert">${i.blocking ? 'Blocked' : 'Risk'} · ${esc(i.message)}</span>`,
        )
        .join('')}
      ${j.report ? '<span>' + esc(j.report) + '</span>' : ''}
      ${j.next ? '<small>Next step · ' + esc(j.next) + '</small>' : ''}
      ${j.thread.length ? '<small>' + j.thread.length + ' discussion updates</small>' : ''}</span>
    </button>`,
      )
      .join('')}
    <div class="row">${jobs.length ? button('export', 'Download report', 'download', '', 'link') : ''}${button('assign', 'New task', 'plus', selected, 'primary')}</div>`,
    'reports',
  );
}
function exportReports() {
  const lines = ['# Deskfolk team report', new Date().toLocaleString()];
  for (const j of taskJobs()) {
    lines.push('## ' + label(j.agent) + ' · ' + phase(j), j.brief);
    if (j.accountable) lines.push('Accountable · ' + label(j.accountable));
    if (j.decisionBy) lines.push('Reviewed by ' + label(j.decisionBy) + ' · ' + j.decisionNote);
    if (j.git)
      lines.push(
        'Project ' +
          j.git.name +
          ' · ' +
          (j.git.branch || 'Read snapshot') +
          ' · ' +
          (j.git.commit || j.git.base),
      );
    if (j.depends.length)
      lines.push(
        'Inputs from ' +
          j.depends.map((id) => label(getJob(id).agent) + ' — ' + summary(getJob(id))).join(', '),
      );
    for (const e of j.thread) lines.push(label(e.from) + ' → ' + label(e.to) + ' · ' + e.message);
    if (j.report) lines.push(j.report);
    if (j.next) lines.push('Next step · ' + j.next);
    for (const i of j.issues) {
      if (i.signoff)
        lines.push(
          [
            i.signoff.outcome,
            i.signoff.name,
            i.signoff.role,
            new Date(i.signoff.time).toISOString(),
            i.signoff.reason,
          ].join(' · '),
        );
      lines.push(
        (i.resolved ? 'Resolved' : i.blocking ? 'Blocked' : 'Risk') +
          ' · ' +
          label(i.from) +
          ' · ' +
          i.message +
          ' ' +
          (i.resolution !== i.signoff?.reason ? i.resolution || '' : ''),
      );
    }
  }
  return lines.join('\n\n');
}
function questions() {
  return taskJobs()
    .flatMap((job) => job.issues.map((issue, index) => ({ job, issue, index })))
    .filter(({ issue }) => issue.kind === 'question' && !issue.resolved)
    .sort((a, b) => a.issue.time - b.issue.time);
}
function inbox() {
  show(
    'Questions for you',
    questions()
      .map(
        ({ job, issue, index }) =>
          `<button class="report-card" data-action="resolve" data-id="${job.id}/${index}">${face(person(issue.from))}<span><b>${esc(label(issue.from))}</b>${esc(issue.message)}<small>${esc(summary(job))}</small></span>${icon('chevron-right')}</button>`,
      )
      .join('') || '<p>All caught up.</p>',
    'questions',
  );
}
function respond(key) {
  const [id, index] = key.split('/');
  const job = getJob(id),
    issue = job.issues[index],
    question = issue.kind === 'question';
  const keepLocal = issue.blocking && job.projectId && job.permission === 'edit' &&
    !job.localOnly && !job.git?.pushed;
  stopVoice();
  show(
    question ? label(issue.from) + ' asks' : issue.blocking ? 'Unblock task' : 'Address risk',
    `<p class="sub">${ticketKey(originalTask(job).id)} · ${esc(label(job.agent))} · ${esc(statusTitle(job))}</p><p>${esc(issue.message)}</p>
    ${question ? '<p class="sub">Your answer will be shared in the task discussion. ' + (issue.reviewStatus ? 'Management will resume the review.' : job.agent !== issue.from ? esc(label(issue.from)) + ' will reply to ' + esc(label(job.agent)) + '.' : '') + '</p>' : ''}
    ${issue.blocking && !question ? '<p class="sub">Record what changed or how to proceed. Work resumes when all holds and prerequisites are cleared. Management still reviews the result.</p>' : ''}
    <form id="response"><label>${question ? 'Your answer' : 'Your decision'}<textarea name="answer" required maxlength="3000"></textarea></label>
    ${keepLocal ? '<label><input type="checkbox" name="keepLocal"> Keep this task’s commits local</label>' : ''}
    <div class="row">${button('dictateAnswer', 'Dictate', 'mic', '', 'outline')}<button class="primary">${issue.blocking ? 'Send and resume' : 'Mark resolved'}</button></div></form>`,
  );
  $('#response').onsubmit = submit(async (d) => {
    stopVoice();
    await update({ action: 'resolve', id, index: Number(index), answer: d.answer, keepLocal: d.keepLocal === 'on' });
    jobDetails(id);
  });
}

function accountability(j) {
  return j.accountable ? '<small>Accountable · ' + esc(label(j.accountable)) + '</small>' : '';
}
function listJobs(view) {
  const review = view === 'reviews',
    jobs = state.jobs.filter((j) => j.type === (review ? 'review' : 'task'));
  if (review) {
    localStorage.lastReview = Date.now();
    $('nav [data-action="reviews"] .pill')?.remove();
  }
  show(
    review ? 'Reviews' : 'Tasks',
    `<p class="sub">${review ? 'Your VP starts an evaluation after a revision request or three accepted tasks. You can also request a review after any delivery.' : 'Managers review deliveries automatically. You only need to answer questions addressed to you.'}</p>` +
      jobs
        .map(
          (j) =>
            `<button class="job" data-action="job" data-id="${j.id}"><span class="line"><small>${esc(person(j.subject || j.agent).name)} · ${today(j.time)}</small><span class="pill">${esc(phase(j))}</span></span><strong>${esc(j.brief)}</strong>${accountability(j)}${j.projectId ? '<small>' + esc(getProject(j.projectId)?.name || 'Disconnected project') + '</small>' : ''}</button>`,
        )
        .join('') +
      (!jobs.length ? '<p>No ' + view + ' yet.</p>' : '') +
      '<div class="row">' +
      (review ? '' : button('batch', 'Assign projects', 'folder', '', 'outline')) +
      button(
        review ? 'review' : 'assign',
        review ? 'New review' : 'New task',
        'plus',
        selected,
        'primary',
      ) +
      '</div>',
    view,
  );
}
function lessonScope(j) {
  const scope = j.projectId
    ? getProject(j.projectId)?.name || 'Archived project'
    : 'General office';
  return (
    esc(scope) +
    (j.solo ? ' · Only ' + esc(label(j.agent)) : ' · Shared with teammates in this scope')
  );
}
function lessonBook() {
  const jobs = taskJobs()
    .filter((j) => j.status === 'accepted' && tips(j).length)
    .sort((a, b) => b.decided - a.decided);
  show(
    'Team lessons',
    '<p class="sub">Lessons come from accepted work. Open a task to turn reuse on or off. Matching happens locally. Relevant lessons are included in future work requests.</p>' +
      (jobs
        .flatMap((j) =>
          tips(j).map(
            (n) =>
              `<button class="report-card" data-action="job" data-id="${j.id}">${face(person(n.from))}<span><b>${esc(label(n.from))} · ${j.learn ? 'Active' : 'Off'}</b><small>${lessonScope(j)}</small>${esc(n.lesson)}</span></button>`,
          ),
        )
        .join('') ||
        '<div class="insight">' +
          icon('book-open') +
          '<p>Techniques appear here after management accepts a delivery.</p></div>') +
      '<div class="row">' +
      button('team', 'Team floors', 'layers', '', 'outline') +
      button('tasks', 'View tasks', 'clipboard-list', '', 'primary') +
      '</div>',
    'lessons',
  );
}
function lessonDetails(j) {
  if (j.seating || j.type !== 'task' || !['accepted', 'delivered'].includes(j.status)) return '';
  const delivered = j.status === 'delivered';
  const personal = contributions(j)
    .filter((n) => n.reflection)
    .map((n) => `<p><b>${esc(label(n.from))}</b> · ${esc(n.reflection)}</p>`)
    .join('');
  const memory = `<div class="insight">${icon('history')}<div><b>Personal experience${j.memoryOff ? ' · Paused' : ''}</b>${personal}
    <small>Acceptance remembers who worked together. Each reflection stays with its author.</small>
    ${delivered ? '' : button(j.memoryOff ? 'resumeMemory' : 'pauseMemory', j.memoryOff ? 'Resume experience' : 'Pause experience', '', j.id, 'link')}</div></div>`;
  if (!tips(j).length) return memory;
  const title = delivered ? 'Suggested lessons' : j.learn ? 'Lessons in use' : 'Lesson reuse off';
  return (
    memory +
    `<div class="insight">${icon('book-open')}<div><b>${title}</b>${tips(j)
      .map((n) => `<p><b>${esc(label(n.from))}</b> · ${esc(n.lesson)}</p>`)
      .join('')}
  <small>Reuse · ${lessonScope(j)}</small>
  ${delivered ? '' : '<div class="row">' + button(j.learn ? 'disableLesson' : 'enableLesson', j.learn ? 'Stop using' : 'Use lesson', '', j.id, 'outline') + button('lessons', 'Team lessons', 'book-open', '', 'link') + '</div>'}
  </div></div>`
  );
}
function jobDetails(id) {
  const j = getJob(id),
    p = person(j.agent),
    review = j.type === 'review';
  const controls = j.reviewError
    ? button('retryReview', 'Retry review', 'rotate-ccw', id, 'primary')
    : j.status === 'failed' && !p.fired
      ? button('retry', 'Retry', 'rotate-ccw', j.id, 'primary')
      : '';
  show(
    review ? 'Performance review' : j.type === 'chat' ? 'VP plan' : 'Task details',
    (statusJobId === id ? button('statusBack', 'Back to project status', 'arrow-left', '', 'link') : '') +
    '<div class="line"><b>' +
      esc(p.name) +
      '</b><span class="pill">' +
      esc(phase(j)) +
      '</span></div><small>Requested by ' +
      esc(j.source) +
      ' · ' +
      today(j.time) +
      ' ' +
      time(j.time) +
      '</small><p class="sub" style="white-space:pre-wrap;overflow-wrap:anywhere">' +
      esc(j.brief) +
      '</p>' +
      gitStatus(j) +
      toolSummary(j) +
      (j.decisionBy
        ? '<div class="insight">' +
          icon('clipboard-check') +
          '<p><b>' +
          esc(label(j.decisionBy)) +
          ' · ' +
          esc(phase(j)) +
          '</b><br>' +
          esc(j.decisionNote) +
          '</p></div>'
        : '') +
      (j.reviewError ? '<p class="alert">' + esc(j.reviewError) + '</p>' : '') +
      activity(j) +
      (j.result
        ? '<div class="rich">' +
          rich(j.result) +
          '</div>' +
          button('download', 'Save as Markdown', 'download', id, 'link')
        : '') +
      (j.error && !j.issues?.length ? '<p>' + esc(j.error) + '</p>' : '') +
      (j.feedback ? '<p class="sub">Feedback · ' + esc(j.feedback) + '</p>' : '') +
      lessonDetails(j) +
      '<div class="row">' +
      button(review ? 'reviews' : 'tasks', review ? 'Reviews' : 'Tasks', 'arrow-left', '', 'link') +
      controls +
      '</div>',
    'job:' + id,
  );
}
function preferences() {
  show(
    'Office settings',
    `<div class="line"><b>${brand}</b><span class="pill">High reasoning</span></div>
    <p>${dot(!state.online)} ${state.online ? 'Signed in through ChatGPT' : 'Open Codex and sign in with ChatGPT'}</p>
    <p class="sub">Chat, assignments, project work, consultations and reviews use your subscription. Relevant context goes to OpenAI. Fun is simulated locally. Team lessons use existing work requests.</p>
    <div class="line"><b>Plugins &amp; skills</b><span class="pill">All employees</span></div>
    <small>Employees can use connected apps and installed skills through your Codex account. Tool availability depends on your sign-in and permissions. Actions that require interactive approval may be blocked.</small>
    <div class="line"><b>Team breaks</b><span class="pill">Idle time only</span></div>
    <small>Everyone, including the VP, can take a break between assignments. Tasks, questions and reviews take priority immediately.</small>
    <label class="line">VP can hire<input type="checkbox" id="vpHiring" ${state.requireApproval ? '' : 'checked'}></label>
    <small>Your VP can hire up to three AI employees per request. Above ${ticketLimit} open tickets, employees share unstarted work with available teammates. If a new ticket puts them over the limit again, they can hire a specialist through the VP when this switch is on. Project access restrictions still apply.</small>
    <label class="line">Automatic office banter<input type="checkbox" id="banter" ${state.quiet ? '' : 'checked'}></label>
    <small>Banter and coffee breaks are simulated locally and use zero model tokens. This switch controls automatic scenes only.</small>
    <label class="line">Read new replies aloud<input type="checkbox" id="autoplay" ${localStorage.autoplay === 'true' ? 'checked' : ''}></label>
    <label>Dictation language<select id="lang"><option value="en-US">English (US)</option><option value="en-PH">English (Philippines)</option><option value="fil-PH">Filipino</option><option value="es-ES">Spanish</option></select></label>
    <p class="sub">Dictation uses your browser’s speech service, which may process audio online. Edit the transcript before sending. On Windows you can also press Win + H in the message box.</p>
    <small>Deskfolk ${esc(state.version)}</small>`,
  );
  $('#vpHiring').onchange = async (e) => {
    try {
      await update({ action: 'hiring', enabled: e.target.checked });
    } catch (err) {
      e.target.checked = !state.requireApproval;
      notify(err.message);
    }
  };
  $('#banter').onchange = async (e) => {
    try {
      await update({ action: 'quiet', quiet: !e.target.checked });
    } catch (err) {
      e.target.checked = !state.quiet;
      notify(err.message);
    }
  };
  $('#lang').value = localStorage.lang || 'en-US';
  $('#lang').onchange = (e) => (localStorage.lang = e.target.value);
  $('#autoplay').onchange = (e) => {
    localStorage.autoplay = e.target.checked;
    stopVoice();
  };
}
function resize() {
  draft.style.height = 'auto';
  draft.style.height = Math.min(135, draft.scrollHeight) + 'px';
}
function stopVoice() {
  window.speechSynthesis?.cancel();
  recognition?.abort();
  recognition = null;
  $('#mic').classList.remove('live');
}
function speak(text) {
  if (!window.speechSynthesis) return notify('Speech playback is unavailable in this browser.');
  stopVoice();
  const speech = new SpeechSynthesisUtterance(text.replace(/[*#_`]/g, ''));
  speech.lang = localStorage.lang || 'en-US';
  window.speechSynthesis.speak(speech);
}
// Older browsers lack native backdrop dismissal. Require both ends of a click outside.
if (!('closedBy' in dialog)) {
  let startedOutside = false;
  const onBackdrop = (event) => {
    if (event.target !== dialog) return false;
    const { left, right, top, bottom } = dialog.getBoundingClientRect();
    const { clientX: x, clientY: y } = event;
    return x < left || x >= right || y < top || y >= bottom;
  };
  dialog.addEventListener('pointerdown', (event) => {
    startedOutside = event.isPrimary && event.button === 0 && onBackdrop(event);
  });
  dialog.addEventListener('click', (event) => {
    if (startedOutside && onBackdrop(event)) dialog.close();
    startedOutside = false;
  });
}
dialog.addEventListener('close', () => {
  statusJobId = undefined;
  if (location.hash === '#status') window.history.replaceState(null, '', location.pathname + location.search);
  if ($('#response')) stopVoice();
});
function listen(target = draft, mic = $('#mic')) {
  if (recognition) {
    recognition.stop();
    return;
  }
  target.focus();
  const Speech = window.SpeechRecognition || window.webkitSpeechRecognition;
  if (!Speech) return notify('Use Win + H to dictate, or try Chrome.');
  stopVoice();
  const rec = new Speech(),
    prefix = target.value.trim();
  rec.lang = localStorage.lang || 'en-US';
  rec.interimResults = true;
  rec.onresult = (e) => {
    if (recognition !== rec) return;
    target.value = [prefix, ...Array.from(e.results, (x) => x[0].transcript)]
      .join(' ')
      .trim()
      .slice(0, target.maxLength);
    if (target === draft) resize();
  };
  rec.onerror = (e) => {
    if (e.error !== 'aborted')
      notify('Dictation unavailable (' + e.error + '). Check microphone access or use Win + H.');
  };
  rec.onend = () => {
    if (recognition === rec) {
      recognition = null;
      mic.classList.remove('live');
    }
  };
  rec.start();
  recognition = rec;
  mic.classList.add('live');
}
async function send(text, projectId, advice = false) {
  if (form.hidden || !text.trim() || !current() || working(current())) return;
  stopVoice();
  const agent = selected;
  if (panel !== 'chat') setPanel('chat');
  const noProject = projectId === 'none';
  const type = projectId && !noProject && current().kind !== 'vp' ? 'task' : 'chat';
  await update({
    action: 'start',
    type,
    agent,
    brief: text,
    projectId: noProject ? undefined : projectId,
    noProject,
    advice,
  });
  if (selected === agent && projectId) $('#destination').value = '';
  if (selected === agent && draft.value === text) {
    draft.value = '';
    resize();
  }
  history.scrollTop = history.scrollHeight;
}
async function act(action, id) {
  switch (action) {
    case 'office':
      dialog.close();
      window.scrollTo(0, 0);
      break;
    case 'projects':
      projectsList();
      break;
    case 'status':
      statusScope = id || 'all';
      statusView = 'board';
      filterTickets('');
      break;
    case 'mine':
      filterTickets(boardPerson === 'owner' ? '' : 'owner');
      break;
    case 'statusView':
      statusView = id;
      statusBoard();
      dialog.scrollTop = 0;
      break;
    case 'statusJob':
      rememberBoard();
      statusJobId = id;
      jobDetails(id);
      break;
    case 'statusBack':
      statusBoard();
      break;
    case 'clearActive':
    case 'makeActive':
      await update({ action: 'activeProject', id: action === 'clearActive' ? null : id });
      projectsList();
      break;
    case 'batch':
      batch(id);
      break;
    case 'addProjectRow':
      addProjectRow();
      break;
    case 'projectHistory':
      projectHistory(id);
      break;
    case 'projectNotes':
      editNotes(id);
      break;
    case 'access':
      permissionForm(id);
      break;
    case 'planProject':
      planProject(id);
      break;
    case 'projectTask':
      assign(selected, false, id);
      break;
    case 'branch':
      await navigator.clipboard.writeText(getJob(id).git.branch);
      $('[data-action=branch]').textContent = 'Copied';
      break;
    case 'reverse':
    case 'publishApproved':
    case 'push':
      await update({ action, id });
      break;
    case 'diff':
      await reviewDiff(id);
      break;
    case 'disconnect':
      show(
        'Disconnect project?',
        '<p>Access stops for all employees. Project notes will be removed. Existing branches and task history remain. Pending tasks will need to be cancelled.</p><div class="row">' +
          button('access', 'Back', '', id) +
          button('disconnectProject', 'Disconnect', 'unlink', id, 'danger right') +
          '</div>',
      );
      break;
    case 'disconnectProject':
      await update({ action, id });
      projectsList();
      break;
    case 'team':
      teamList();
      break;
    case 'organize':
      organize();
      break;
    case 'visit':
      choose(id, 'interactions', true);
      break;
    case 'settings':
      preferences();
      break;
    case 'close':
      dialog.close();
      break;
    case 'rename':
      show(
        'Rename employee',
        `<form id="rename"><label>Display name<input name="name" required maxlength="40" autocomplete="off" value="${esc(person(id).name)}"></label>
        <p class="sub">Their role, work, memories and access stay the same. Earlier messages keep their original wording.</p>
        <div class="row">${button('profile', 'Cancel', '', id, 'outline')}<button class="primary">Save name</button></div></form>`,
      );
      $('#rename input').select();
      $('#rename').onsubmit = submit(async ({ name }) => {
        await update({ action: 'rename', id, name });
        profile(id);
      });
      break;
    case 'profile':
      profile(id);
      break;
    case 'panel':
      setPanel(id);
      break;
    case 'filter':
      setPanel('interactions', id);
      break;
    case 'coffee':
      coffee(id);
      break;
    case 'chat':
      choose(id);
      break;
    case 'select':
      choose(id, 'interactions');
      break;
    case 'hire':
      hire();
      break;
    case 'candidate':
      hire(current().messages[id].recommendation);
      break;
    case 'assign':
      assign(id);
      break;
    case 'review':
      assign(id, true);
      break;
    case 'plan':
      await send(
        'Who should I hire next? Help me decide based on our goals and current team.',
        undefined,
        true,
      );
      break;
    case 'reports':
      reports();
      break;
    case 'completions':
      completionList();
      break;
    case 'completion':
      await showCompletion(id);
      break;
    case 'refreshPreview':
      await update({ action: 'refreshPreview', id });
      break;
    case 'productivity':
      openDashboard(id);
      break;
    case 'period':
      period = id;
      dashboard();
      break;
    case 'resolve':
      respond(id);
      break;
    case 'stopTask':
      show(
        'Cancel this task?',
        '<p>Pending contributions requested by this task will also be cancelled. Dependent tasks will pause for guidance.</p><div class="row">' +
          button('job', 'Keep task', '', id) +
          button('cancel', 'Cancel task', '', id, 'danger right') +
          '</div>',
      );
      break;
    case 'cancel':
      await update({ action, id });
      listJobs('tasks');
      break;
    case 'tasks':
    case 'reviews':
      listJobs(action);
      break;
    case 'job':
      jobDetails(id);
      break;
    case 'retryReview':
      await update({ action, id });
      break;
    case 'retry': {
      const job = await update({ action, id });
      if (dialog.open) jobDetails(job);
      break;
    }
    case 'notebook':
      notebook(id);
      break;
    case 'pauseMemory':
    case 'resumeMemory':
      await update({ action: 'memory', id, enabled: action === 'resumeMemory' });
      break;
    case 'lessons':
      lessonBook();
      break;
    case 'enableLesson':
    case 'disableLesson':
      await update({ action: 'learning', id, enabled: action === 'enableLesson' });
      break;
    case 'acceptLearn':
    case 'accept':
      await update({ action: 'accept', id, learn: action === 'acceptLearn' });
      listJobs('tasks');
      break;
    case 'revise':
      show(
        'Request revision',
        '<form id="revision"><label>What needs to change?<textarea name="feedback" maxlength="2000" required></textarea></label><p class="sub">Your feedback goes to the employee. The VP will also initiate a review for a teammate.</p><div class="row"><button class="primary">Send feedback</button></div></form>',
      );
      $('#revision').onsubmit = submit(async (d) => {
        await update({ action, id, ...d });
        listJobs('tasks');
      });
      break;
    case 'fire':
      show(
        'Fire ' + person(id).name + '?',
        '<p>This removes the agent from the office and ends their chat. Previous work stays on this computer. This cannot be undone.</p><div class="row">' +
          button('close', 'Cancel') +
          button('confirmFire', 'Fire agent', 'user-round-minus', id, 'danger right') +
          '</div>',
      );
      break;
    case 'confirmFire':
      stopVoice();
      await update({ action: 'fire', id });
      dialog.close();
      notify('Employee removed.');
      break;
    case 'copy':
      await navigator.clipboard.writeText(current().messages[id].text);
      notify('Message copied');
      break;
    case 'questions':
      inbox();
      break;
    case 'dictateAnswer':
      listen($('#response textarea'), $('#response [data-action="dictateAnswer"]'));
      break;
    case 'listen':
      listen();
      break;
    case 'speak':
      if (window.speechSynthesis?.speaking) stopVoice();
      else speak(current().messages[id].text);
      break;
    case 'export':
    case 'download': {
      const a = document.createElement('a');
      a.href = URL.createObjectURL(
        new Blob(
          [
            '<!-- Deskfolk private export -->\n',
            action === 'export' ? exportReports() : getJob(id).result,
          ],
          {
            type: 'text/markdown',
          },
        ),
      );
      a.download =
        action === 'export' ? 'Deskfolk-team-report.md' : 'Deskfolk-' + id.slice(0, 8) + '.md';
      a.click();
      setTimeout(() => URL.revokeObjectURL(a.href), 30000);
      break;
    }
    case 'layout':
      changeLayout();
      break;
    case 'applyLayout':
      await update({ action: 'arrange', team: layout[page].name, plan: Number(id) });
      dialog.close();
      break;
    case 'shuffleDecor':
      await update({ action: 'shuffleDecor', team: layout[page].name });
      dialog.close();
      break;
    case 'expand':
      if (document.fullscreenElement) await document.exitFullscreen();
      else await $('#floor').requestFullscreen();
      break;
    case 'prev':
    case 'next': {
      const room = layout[(page + (action === 'next' ? 1 : -1) + layout.length) % layout.length];
      if (room) choose(room.people[0].id, 'interactions', true);
      break;
    }
  }
}
document.addEventListener('click', async (e) => {
  const btn = e.target.closest('[data-action]');
  if (!btn || !state) return;
  const { action, id } = btn.dataset;
  try {
    if (document.fullscreenElement && ['hire', 'select', 'team', 'layout'].includes(action))
      await document.exitFullscreen();
    await act(action, id);
  } catch (err) {
    notify(err.message);
  }
});
form.onsubmit = (e) => {
  e.preventDefault();
  send(draft.value, $('#destination').value || undefined).catch((err) => notify(err.message));
};
draft.oninput = resize;
draft.onkeydown = (e) => {
  if (e.key === 'Enter' && !e.shiftKey && !e.isComposing) {
    e.preventDefault();
    form.requestSubmit();
  }
};
$('nav').innerHTML = menu
  .map(([a, n, s]) => button(a, n, s, '', a === 'office' ? 'on' : ''))
  .join('');
for (const [id, name] of Object.entries({
  mic: 'mic',
  send: 'send-horizontal',
  expand: 'maximize',
  settings: 'settings-2',
}))
  $('#' + id).innerHTML = icon(name);
$('#hire').innerHTML = icon('plus') + 'Hire agent';
$('#productivity').innerHTML = icon('chart-column') + '<span>Productivity</span>';
avatar($('.owner'), 4);
new ResizeObserver(() =>
  document.documentElement.style.setProperty('--height', $('#workspace').offsetHeight + 'px'),
).observe($('#workspace'));
if (!lessMotion.matches)
  setInterval(() => {
    if (!document.hidden) paint();
  }, 150);
setInterval(() => {
  const room = layout[page];
  if (
    !room ||
    !state ||
    state.quiet ||
    document.hidden ||
    dialog.open ||
    live().length < 2 ||
    Date.now() - (state.breaks.findLast((e) => e.walk)?.time || 0) < 180000
  )
    return;
  if (room.people.some((p) => !working(p)))
    update({ action: 'stroll', team: room.name, number: room.number }).catch(() => {});
}, 12000);
setInterval(() => {
  if (
    state &&
    !state.quiet &&
    !document.hidden &&
    !dialog.open &&
    live().length >= 2 &&
    Date.now() - (state.breaks?.findLast((e) => !e.walk)?.time || 0) >= 30 * 60000
  ) {
    update({ action: 'banter' }).catch((err) => notify(err.message));
  }
}, 60000);
async function poll() {
  try {
    await update();
  } catch (e) {
    if (!disconnected) {
      disconnected = true;
      $('#toast').textContent = e.message;
      if (state) refreshStatus();
    }
  }
  setTimeout(poll, document.hidden ? 5000 : 1400);
}
poll();
