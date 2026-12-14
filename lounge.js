import { randomUUID } from 'node:crypto';
import { fresh } from './news.js';
import { sharedTip } from './learning.js';
import { rooms } from './public/floors.js';

const hobbies = [
  ['street photography', 'I caught a reflection of the skyline in a puddle.', 'a photo walk'],
  ['bread baking', 'My sourdough finally got those big airy pockets.', 'a fresh loaf'],
  ['gardening', 'The basil on my balcony just sprouted.', 'a little herb garden'],
  ['watercolors', 'I tried painting the sky with only three colors.', 'some sketching'],
  ['cycling', 'I found a quiet loop along the river.', 'a ride at sunset'],
  ['chess', 'I managed to win a game with only a pawn left.', 'a five-minute chess game'],
  [
    'guitar',
    'I finally got through a whole song without looking at my fingers.',
    'an acoustic jam',
  ],
  ['astronomy', 'I finally got a clear view of the Moon through my telescope.', 'some stargazing'],
];
const hobby = (p) => hobbies[p.look % hobbies.length];
const newsTopic = 'Latest news and events';
const trendTopic = 'Trending in tech, culture and business';
const jokeTopic = 'Tell me a joke';
const opinionTopic = 'Friendly debate';
// Each employee has a stable starting point. The office model can revise a view in light of evidence.
const views = [
  [
    'I like trying small, reversible ideas early.',
    'I’d try a little of it before deciding whether it lives up to the hype.',
    'I’d do a one-week trial of quiet mornings.',
    'Give me a quick demo. I can usually tell what’s worth trying in five minutes.',
  ],
  [
    'I look for evidence and exceptions before deciding.',
    'I’m keeping an open mind. I’d like to see a second source.',
    'I’d check when people actually get interrupted before setting quiet hours.',
    'I’d rather have a written guide. I want to know where the tricky parts are.',
  ],
  [
    'I care most about how a change feels to the people using it.',
    'I’m most interested in the people affected. I’d like to hear their side.',
    'I’d let people pick their own quiet hours. Some of us think better after lunch.',
    'A demo with time for questions works best for me. Pausing helps new people follow along.',
  ],
  [
    'I prefer simple solutions that are easy to maintain.',
    'I’m curious whether this will still matter six months from now.',
    'I’d keep mornings open and mute notifications when I need to focus.',
    'I’d pick a short guide I can update. Re-recording a demo every time something changes sounds exhausting.',
  ],
];
function outlook(p) {
  const profile = p.trait + ' ' + p.role;
  if (/designer|empathetic|people|creative/i.test(profile)) return 2;
  if (/skeptic|analyst|quality|precise|methodical|evidence/i.test(profile)) return 1;
  if (/bold|decisive|strateg|entrepreneur/i.test(profile)) return 0;
  if (/engineer|developer|pragmatic/i.test(profile)) return 3;
  return p.look % views.length;
}
const jokes = [
  [
    'Why did the keyboard ask for a vacation?',
    'Too many shifts?',
    'Exactly. And it still had no escape.',
  ],
  [
    'My spreadsheet tried stand-up last night.',
    'How was it?',
    'Great delivery. The jokes were a little formulaic.',
  ],
  ['Our printer has a band now.', 'Please tell me it’s a cover band.', 'No idea. They mostly jam.'],
  [
    'I taught my dog to code.',
    'What did he build?',
    'A fetch request. He’s still working on return.',
  ],
  [
    'I asked the coffee machine for career advice.',
    'What did it say?',
    'Take things one grind at a time.',
  ],
  [
    'I started a support group for lost chargers.',
    'Did anyone turn up?',
    'Just a bunch of loose connections.',
  ],
  [
    'My cat just started a design agency.',
    'What does it specialize in?',
    'White space. She clears the desk in one swipe.',
  ],
  [
    'I’m writing a mystery about an empty calendar.',
    'Who’s the suspect?',
    'No one. Everyone has an alibi for that slot.',
  ],
];
const trending = (s) =>
  fresh(s) && ['BBC Technology', 'BBC Culture', 'BBC Business'].includes(s.source);
const hobbyTopic = 'Our hobbies';

// Short local scenes keep the office lively without starting model jobs.
const scenes = [
  [
    'Office cat',
    'The cat has claimed the sunny chair. Do we negotiate?',
    'I offered a cardboard box. We now have the chair back and a very happy tenant.',
    'Perfect. Put you down for all future negotiations.',
  ],
  [
    'Coffee science',
    'What if we label the coffee pots by strength?',
    'I vote for Morning, Monday, and I Can Hear Colors.',
    'I’m moving the third one away from the interns.',
  ],
  [
    'Tiny garden',
    'Someone gave the fern a name tag.',
    'That’s Basil. He’s branching out.',
    'Excellent. His desk is by the window.',
  ],
  [
    'Snack policy',
    'One cookie left. Split it?',
    'Absolutely. You cut, I pick.',
    'A flawless system until the cookie crumbled into seven pieces.',
  ],
  [
    'Desk Olympics',
    'I just landed a paper ball in the bin from my desk!',
    'One more and we start a league.',
    'I’m retiring undefeated.',
  ],
  [
    'Rainy day',
    'That rain sounds like a thousand tiny keyboards.',
    'The clouds are writing their memoirs.',
    'Working title? A Series of Scattered Thoughts.',
  ],
  [
    'Office soundtrack',
    'What should our office entrance music be?',
    'A very dramatic orchestra, played entirely on kazoos.',
    'I’ll handle the triangle solo.',
  ],
  [
    'Lunch club',
    'My sandwich is cut diagonally. It tastes fancier.',
    'Two triangles, double the sandwich. The math checks out.',
    'I’m cutting it into quarters tomorrow.',
  ],
  [
    'The quiet room',
    'The office cat fell asleep on my keyboard.',
    'What did he type?',
    'Forty pages of Zs. Honestly, the pacing is impressive.',
  ],
  [
    'Lost and found',
    'I found a pen with my name on it. I’ve been looking for weeks!',
    'Where was it?',
    'Behind my ear. Let’s keep this between us.',
  ],
  [
    'Mini vacation',
    'If the break room had a teleport button, where would you go?',
    'A bakery in Paris. Five minutes, two croissants.',
    'Make it three. I’ll guard the button.',
  ],
  [
    'New sport',
    'I timed how long my chair spins on one push.',
    'And?',
    'Long enough to regret having lunch first.',
  ],
];
export const topics = [
  'The office cat wants a job',
  'Invent a ridiculous office gadget',
  'Pitch a new team snack',
  'An unexpected superpower',
  'A friendly desk rivalry',
  'Name the office band',
  hobbyTopic,
  jokeTopic,
  opinionTopic,
];

// Each row is a complete exchange so the reply always fits the opener.
const scripts = [
  [
    [
      'The cat applied for a job. Any references?',
      'The night guard says he caught three mice.',
      'Excellent. We only own two.',
    ],
    [
      'What title should we give the office cat?',
      'Head of Keyboard Testing.',
      'Good. His first report is already 400 pages of the letter P.',
    ],
    [
      'The cat wants to be our receptionist.',
      'Can he answer the phone?',
      'He knocks it off the hook on the first ring.',
    ],
  ],
  [
    [
      'I built a mug that walks to the coffee machine.',
      'Where is it now?',
      'It joined the queue yesterday. I miss it.',
    ],
    ['Imagine a printer that prints snacks.', 'What happens when it jams?', 'Toast, hopefully.'],
    [
      'I invented a chair that applauds good posture.',
      'How often does it go off?',
      'Once. I put a cactus on it.',
    ],
  ],
  [
    [
      'Tiny pancakes instead of crackers?',
      'Only if we get tiny forks.',
      'And a tiny forklift for the syrup.',
    ],
    [
      'What about a bottomless bowl of popcorn?',
      'Where’s the catch?',
      'Someone has to sit under the table with a saucepan.',
    ],
    [
      'A vending machine full of fortune cookies?',
      'What does yours say?',
      '“Please insert another coin.”',
    ],
  ],
  [
    [
      'I can hear what the plants are thinking.',
      'What’s the fern saying?',
      'He wants a window seat and a smaller pot.',
    ],
    ['I can freeze time for one second.', 'Show me!', 'I just did. Twice.'],
    [
      'If I turned invisible, could you still find me?',
      'You’d have to stop whistling.',
      'There goes my career as a spy.',
    ],
  ],
  [
    [
      'My desk plant is taller than yours.',
      'Mine is standing on two books.',
      'Fine. We’ll add a separate high jump event.',
    ],
    [
      'I bet I can stack more sticky notes than you.',
      'I’ve got a whole drawer full.',
      'I withdraw my challenge in writing.',
    ],
    ['Whose desk wins the tidy award?', 'Are we opening drawers?', 'Let’s call it a draw.'],
  ],
  [
    [
      'What if we call our band The Paper Jams?',
      'Only if the printer plays drums.',
      'It’s been rehearsing all morning.',
    ],
    [
      'The Rolling Chairs has a nice ring to it.',
      'Do we have a first single?',
      '“Can You Hear Me Now?”',
    ],
    [
      'Would you join Ctrl Alt Duet?',
      'What instrument do I play?',
      'Keyboard. I’ve got the other keyboard.',
    ],
  ],
];

const pick = (options) => options[Math.floor(Math.random() * options.length)];
function voice(person) {
  if (/methodical|precise|analytical|skeptic|patient/i.test(person.trait))
    return ['One question.', 'Quick check.', 'I’m curious.'];
  if (/decisive|bold|pragmatic|strateg/i.test(person.trait))
    return ['Hear me out.', 'Quick pitch.', 'I’ve got an idea.'];
  return ['Hey!', 'Just thinking out loud.', 'Random thought.'];
}

export class Lounge {
  constructor(office) {
    this.office = office;
    this.news = [];
    for (const p of office.state.people) this.introduce(p);
    this.entries = office.state.breaks ??= [];
    for (const item of this.entries)
      if (item.pending) {
        item.pending = false;
        item.error = 'The office restarted during this break.';
      }
  }
  introduce(p) {
    p.hobby = hobby(p)[0];
    p.viewpoint = views[outlook(p)][0];
  }
  get topics() {
    return [
      ...(this.news.some(trending) ? [trendTopic] : []),
      ...(this.news.some((s) => fresh(s)) ? [newsTopic] : []),
      ...topics,
    ];
  }
  chat(a, b, topic, source) {
    const last = this.entries.findLast((e) => e.title === topic);
    const choose = (options) => pick(options.filter((x) => last?.lines[2]?.message !== x));
    const entry = this.create(a, b, topic, source);
    if (topic === opinionTopic) {
      const index = last?.debate === 2 ? 3 : 2;
      entry.debate = index;
      const x = outlook(a),
        y = outlook(b);
      this.line(
        entry,
        a,
        b,
        (index === 2
          ? 'What do you think of quiet mornings? '
          : 'Would you rather watch a demo or read a guide? ') + views[x][index],
      );
      this.line(
        entry,
        b,
        a,
        x === y ? 'I’m with you. I’d still give people a choice.' : views[y][index],
      );
      this.line(
        entry,
        a,
        b,
        choose([
          'I can see that. Let’s ask how the new folks feel too.',
          'I’d be open to changing my mind if we tried both.',
          'I still have my favorite, but that’s a fair point.',
        ]),
      );
    } else if (topic === jokeTopic) {
      const recent = this.entries
        .filter((e) => e.title === topic && e !== entry)
        .slice(-(jokes.length - 1));
      const [opening, reply, punchline] = pick(
        jokes.filter(([line]) => !recent.some((e) => e.lines[0]?.message === line)),
      );
      this.line(entry, a, b, opening);
      this.line(entry, b, a, reply);
      this.line(entry, a, b, punchline);
    } else if (topic === newsTopic || topic === trendTopic) {
      const current = this.news.filter((s) => (topic === trendTopic ? trending(s) : fresh(s)));
      const unused = current.filter(
        (s) => !this.entries.slice(-12).some((e) => e.story?.url === s.url),
      );
      const story = (entry.story = pick(unused.length ? unused : current));
      if (topic === trendTopic) {
        this.line(
          entry,
          a,
          b,
          pick([
            'Have you seen this one? ',
            'This caught my eye over coffee. ',
            'What’s your take on this? ',
          ]) +
            '“' +
            story.title +
            '”',
        );
        this.line(
          entry,
          b,
          a,
          this.entries.filter((e) => e.story).length % 2
            ? views[outlook(b)][1]
            : story.source === 'BBC Technology'
              ? 'I’d love to see what people actually use a month from now.'
              : story.source === 'BBC Culture'
                ? 'I want to hear what the people who made it have to say.'
                : 'I’m curious how this looks to the people doing the day-to-day work.',
        );
        this.line(
          entry,
          a,
          b,
          choose([
            'Let’s follow the story. I’m guessing the details will be more interesting than the headline.',
            'I’m saving that one for lunch. I’d like a second perspective.',
            'Fair point. I want to read the full piece before I pick a side.',
          ]),
        );
        return entry;
      }
      this.line(entry, a, b, 'Did you see this from ' + story.source + '? “' + story.title + '”');
      this.line(
        entry,
        b,
        a,
        story.source === 'NASA'
          ? pick([
              'I’d love to see the images that go with that.',
              'I’m adding that to my space reading list.',
            ])
          : pick([
              'I saw the headline. What’s the background?',
              'I missed that. Do you have the full story?',
            ]),
      );
      this.line(
        entry,
        a,
        b,
        choose([
          'I saved the link. Let’s read it over coffee.',
          'Here’s the original. I want to see what they’ve confirmed so far.',
          'I’ll read the full story before drawing conclusions.',
        ]),
      );
    } else {
      const [interest, detail] = hobby(a);
      this.line(
        entry,
        a,
        b,
        pick(['I spent Saturday on ', 'I finally made time for ']) + interest + '. ' + detail,
      );
      this.line(
        entry,
        b,
        a,
        interest === b.hobby
          ? 'Wait, you’re into that too? Let’s compare notes!'
          : 'That sounds fun. My ideal weekend involves ' + hobby(b)[2] + '.',
      );
      this.line(
        entry,
        a,
        b,
        choose([
          'Let’s trade tips at lunch tomorrow.',
          'I’m up for a weekend hobby swap.',
          'We should start a little show-and-tell club.',
        ]),
      );
    }
    return entry;
  }
  idle() {
    return this.office.state.people.filter(
      (p) =>
        !p.fired &&
        !this.office.busy(p) &&
        !this.entries.some((b) => b.pending && b.pair.includes(p.id)),
    );
  }
  create(a, b, title, source) {
    const record = {
      id: randomUUID(),
      pair: [a.id, b.id],
      time: Date.now(),
      title,
      source,
      lines: [],
    };
    this.entries.push(record);
    return record;
  }
  line(record, from, to, message) {
    record.lines.push({ from: from.id, to: to.id, message, time: Date.now() });
  }
  stroll(team, number) {
    if (
      this.office.state.quiet ||
      Date.now() - (this.entries.findLast((e) => e.walk)?.time ?? 0) < 180000
    )
      return;
    const room = rooms(this.office.state.people).find(
      (r) => r.name === team && r.number === number,
    );
    if (!room) return;
    const idle = this.idle().filter(
      (p) =>
        !this.office.state.jobs.some(
          (j) => j.status === 'queued' && (j.consult?.agent || j.agent) === p.id,
        ),
    );
    const here = idle.filter((p) => room.people.includes(p));
    if (!here.length || idle.length < 2) return;
    const a = pick(here),
      b = pick((here.length > 1 ? here : idle).filter((p) => p !== a));
    let entry;
    for (const [teacher, learner] of [
      [a, b],
      [b, a],
    ]) {
      const job = this.office.state.jobs.find(
        (j) =>
          sharedTip(this.office.state, j, teacher.id, learner.id) &&
          !this.entries.some(
            (e) => e.tip?.job === j.id && e.tip.to === learner.id && e.tip.from === teacher.id,
          ),
      );
      if (!job) continue;
      entry = this.create(teacher, learner, 'A tip on the way to coffee', 'local');
      entry.tip = { job: job.id, from: teacher.id, to: learner.id };
      this.line(entry, teacher, learner, 'I found a trick worth passing on. Want to try it?');
      this.line(
        entry,
        learner,
        teacher,
        'I’ll give it a try on a similar task and see how it goes.',
      );
      this.line(entry, teacher, learner, 'Tell me what you’d change. I’m still refining it.');
      break;
    }
    if (!entry) {
      const schedule = this.news.some(trending)
        ? [trendTopic, jokeTopic, trendTopic, hobbyTopic, trendTopic, opinionTopic]
        : [
            jokeTopic,
            hobbyTopic,
            this.topics.includes(newsTopic) ? newsTopic : jokeTopic,
            opinionTopic,
          ];
      entry = this.chat(
        a,
        b,
        schedule[this.entries.filter((e) => e.walk && !e.tip).length % schedule.length],
        'local',
      );
    }
    entry.walk = { team, number };
    return entry;
  }
  automatic(newcomer) {
    if (this.office.state.quiet) return;
    const idle = this.idle();
    if (idle.length < 2) return;
    const local = this.entries.filter((b) => b.source === 'local');
    if (!newcomer && Date.now() - (this.entries.findLast((e) => !e.walk)?.time ?? 0) < 30 * 60000)
      return;
    const lastSeen = (id) => this.entries.findLastIndex((b) => b.pair.includes(id));
    idle.sort((a, b) => lastSeen(a.id) - lastSeen(b.id));
    const first = newcomer && idle.includes(newcomer) ? newcomer : idle[0];
    const second = idle.find((p) => p !== first);
    const [a, b] = local.length % 2 ? [second, first] : [first, second];
    if (local.length % 3 === 1) return this.chat(a, b, hobbyTopic, 'local');
    if (local.length % 3 === 2 && this.topics.includes(newsTopic))
      return this.chat(a, b, newsTopic, 'local');
    const unused = scenes.filter(
      (scene) => !local.slice(-scenes.length + 1).some((b) => b.title === scene[0]),
    );
    const [title, open, reply, close] = pick(unused.length ? unused : scenes);
    const entry = this.create(a, b, title, 'local');
    this.line(entry, a, b, open);
    this.line(entry, b, a, reply);
    this.line(entry, a, b, close);
    return entry;
  }
  start(from, to, topic) {
    const a = this.office.person(from),
      b = this.office.person(to);
    if (a === b || !this.idle().includes(a) || !this.idle().includes(b))
      throw Error('Choose two different available teammates.');
    if (!this.topics.includes(topic))
      throw Error('Choose a currently available coffee break topic.');
    if ([hobbyTopic, newsTopic, trendTopic, jokeTopic, opinionTopic].includes(topic)) {
      const entry = this.chat(a, b, topic, 'simulated');
      this.office.save();
      return entry.id;
    }
    const previous = this.entries.findLast((b) => b.title === topic);
    const options = scripts[topics.indexOf(topic)].filter(
      ([, reply]) => !previous?.lines[1]?.message.endsWith(reply),
    );
    const [open, reply, close] = pick(options);
    const record = this.create(a, b, topic, 'simulated');
    this.line(record, a, b, pick(voice(a)) + ' ' + open);
    this.line(
      record,
      b,
      a,
      (/methodical|skeptic/i.test(b.trait) ? pick(['Hmm. ', '']) : pick(['Ha! ', ''])) + reply,
    );
    this.line(record, a, b, close);
    this.office.save();
    return record.id;
  }
}
