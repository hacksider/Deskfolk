// Build the owner's timeline from the original records. Never add this feed to agent context.
export function interactions(state, id, filter = 'all') {
  const groups = [];
  if (filter !== 'work')
    for (const entry of state.breaks || []) {
      if (entry.pair.includes(id))
        groups.push({ ...entry, kind: 'fun', updated: entry.lines.at(-1)?.time || entry.time });
    }
  if (filter !== 'fun')
    for (const task of state.jobs) {
      if (task.type !== 'task') continue;
      const lines = [];
      const add = (from, to, message, time, kind) => {
        if ((from === id || to === id) && message) lines.push({ from, to, message, time, kind });
      };
      if (task.originalAgent) {
        add(task.assignedBy || null, task.originalAgent, task.brief, task.time, 'Assignment');
        add(task.originalAgent, task.agent, task.brief, task.time, 'Handoff');
      } else
        add(
          task.requestedBy || task.manager || null,
          task.agent,
          task.brief,
          task.time,
          'Assignment',
        );
      for (const event of task.thread || [])
        add(event.from, event.to, event.message, event.time, event.kind);
      for (const issue of task.issues || []) {
        const recipient = Object.hasOwn(issue, 'to')
          ? issue.to
          : state.people.find(
              (p) =>
                p.kind === 'vp' &&
                p.id !== issue.from &&
                p.messages.some((m) => m.link === task.id && m.text.endsWith(issue.message)),
            )?.id;
        add(
          issue.from,
          issue.kind === 'question'
            ? null
            : (recipient ?? (issue.from === task.agent ? null : task.agent)),
          issue.message,
          issue.time,
          issue.kind === 'question' ? 'Question for you' : issue.blocking ? 'Blocker' : 'Risk',
        );
      }
      if (task.report && task.result) {
        // Earlier releases recorded the recipient on the linked report notification.
        const recipient = Object.hasOwn(task, 'reportTo')
          ? task.reportTo
          : state.people.find(
              (p) =>
                p.id !== task.agent &&
                p.messages.some(
                  (m) => m.link === task.id && m.text.endsWith('reported back. ' + task.report),
                ),
            )?.id;
        add(task.agent, recipient || null, task.report, task.completed || task.time, 'Report');
      }
      if (task.decided && task.status !== 'cancelled')
        add(
          task.decisionBy || null,
          task.agent,
          task.feedback || task.decisionNote || 'Accepted the delivery.',
          task.decided,
          task.feedback ? 'Revision' : 'Approval',
        );
      if (!lines.length) continue;
      lines.sort((a, b) => a.time - b.time);
      const brief = task.brief.split('\n')[0];
      groups.push({
        kind: 'work',
        id: task.id,
        lines,
        title: brief.length > 70 ? brief.slice(0, 67) + '…' : brief,
        updated: lines.at(-1).time,
      });
    }
  return groups.sort((a, b) => b.updated - a.updated);
}
