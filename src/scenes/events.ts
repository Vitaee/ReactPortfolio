import { Scene, clamp, ease, settle, until, type Act, type Box, type Dot, type Pen, type Point, type Script, type Spot } from '../stage.ts';

/** A stream that two groups of workers read. Each keeps its own place in it, and sets a message aside after three failed tries. */

const PLACES = 12, STREAM = 300;
const at = (place: number) => 40 + place * 42;
const GROUP_Y = [112, 488];
const HEAD = { w: 132, h: 120, r: 20 };
const ASIDE = { x: [573, 611], top: 142, gap: 46, places: 8 }; // a column for each group
const TICK = 0.85; // seconds between two messages
const LIFT = 0.2, WORK = 0.2, TRY = 0.45, TRIES = 3;
const DOWN = 5; // seconds until a stopped group is back

type Failed = { y: number; from: Point; flown: number };
/** `held` counts the seconds since the group took its current message, and is 0 between two messages */
type Group = { next: number; held: number; x: number; stopped: boolean; since: number; done: number; failed: number; aside: Failed[] };

export class Events extends Scene {
  warm = 11;
  again = false;
  acts: Act[] = [
    { name: 'Send a broken message', play: () => this.#break() },
    { name: 'Stop group B', play: () => this.#stop() },
  ];
  newest = 4;
  broken = new Set<number>();
  groups: Group[] = GROUP_Y.map(() => ({ next: 3, held: 0, x: at(1), stopped: false, since: 9, done: 0, failed: 0, aside: [] }));
  #breakNext = false;
  #clock = 0;
  #finished: { group: number; t: number }[] = [];

  *#break(): Script {
    this.say('Every dot is a message. The next one is broken.');
    this.#breakNext = true;
    yield* until(() => !this.#breakNext);
    const id = this.newest;
    yield* until(() => this.groups.some((g) => g.next === id && g.held > LIFT));
    this.say('Each group tries it three times.');
    yield* until(() => this.groups.every((g) => g.next > id));
    this.say('Each group set it aside and went on with the next one.');
    this.result('set aside');
  }

  *#stop(): Script {
    const b = this.groups[1];
    Object.assign(b, { stopped: true, since: 0, held: 0 }); // what it held is still in the stream
    this.say('Group B stopped. Group A keeps its own place, so it goes on.');
    yield* until(() => !b.stopped);
    const last = this.newest, missed = last - b.next, before = b.done + b.failed;
    this.say('Group B is back and goes on from where it stopped.');
    yield* until(() => b.next >= last);
    this.say(`Group B has read all ${missed} messages it had missed.`);
    this.result(`${missed} missed, ${b.done + b.failed - before} read`);
  }

  spot(x: number, y: number): Spot | undefined {
    const b = this.groups[1];
    if (Math.abs(x - b.x) > HEAD.w / 2 || Math.abs(y - GROUP_Y[1]) > HEAD.h / 2) return;
    return { x: b.x, y: GROUP_Y[1], ...HEAD, label: b.stopped ? 'Start' : 'Stop', press: () => { if (b.stopped) b.since = DOWN; else this.play(1); } };
  }

  /** Where a message is now. It moves on by one place whenever a new one arrives. */
  #x(id: number) { return at(this.newest - id - 1 + ease(clamp(this.#clock / 0.3))); }

  tick(t: number) {
    super.tick(t);
    this.#clock += t;
    if (this.#clock >= TICK) {
      this.#clock -= TICK;
      this.newest++;
      if (this.#breakNext) { this.broken.add(this.newest); this.#breakNext = false; }
    }
    this.groups.forEach((g, i) => this.#read(g, i, t));
    for (const f of this.#finished) f.t += t / 0.25;
    this.#finished = this.#finished.filter((f) => f.t < 1);
    this.#show();
  }

  #read(g: Group, i: number, t: number) {
    g.aside.forEach((f, n) => {
      f.flown = Math.min(f.flown + t / 0.6, 1);
      f.y += (ASIDE.top + n * ASIDE.gap - f.y) * (1 - Math.exp(-10 * t));
    });
    const bad = this.broken.has(g.next), late = this.newest - g.next > 1;
    const pace = late && !bad ? t * 2.6 : t; // a group that is behind reads faster
    g.since += t;
    if (g.stopped && g.since > DOWN) Object.assign(g, { stopped: false, since: 0 });
    const x = clamp(this.#x(g.next), at(1), at(PLACES - 2)), way = x - g.x;
    g.x = Math.abs(way) < 4 ? x : g.x + way * (1 - Math.exp(-15 * pace));
    if (g.stopped || g.since < 0.4) return;
    if (g.held) g.held += pace;
    else if (g.next < this.newest && g.x === x && this.#x(g.next) >= at(1) - 1) g.held = pace;
    if (g.held < LIFT + (bad ? TRIES * TRY : WORK)) return;

    if (bad) {
      g.failed++;
      if (g.aside.length === ASIDE.places) g.aside.shift();
      g.aside.push({ y: ASIDE.top + g.aside.length * ASIDE.gap, from: [g.x, GROUP_Y[i]], flown: 0 });
    } else {
      g.done++;
      this.#finished.push({ group: i, t: 0 });
    }
    g.held = 0;
    g.next++;
  }

  #size(g: Group) { return g.stopped ? 1 - ease(clamp(g.since / 0.3)) : settle(clamp(g.since / 0.4)); }

  #show() {
    const read = Math.min(...this.groups.map((g) => g.next)), dots: Dot[] = [];
    for (let id = this.newest; id > this.newest - PLACES - 1 && id > 0; id--) {
      const x = this.#x(id);
      dots.push({ x, y: STREAM, r: 8, bad: this.broken.has(id), a: clamp((x + 4) / 30) * clamp((530 - x) / 30) * (id < read ? 0.45 : 1) });
    }
    this.groups.forEach((g, i) => {
      for (const { y, from, flown } of g.aside) {
        const k = ease(flown);
        dots.push({ x: from[0] + (ASIDE.x[i] - from[0]) * k, y: from[1] + (y - from[1]) * k - Math.sin(k * Math.PI) * 40, r: 8, bad: true });
      }
      if (!g.held) return;
      const bad = this.broken.has(g.next), k = ease(clamp(g.held / LIFT)), tried = (g.held - LIFT) / TRY;
      const hop = bad && tried > 0 ? Math.abs(Math.sin(tried * Math.PI)) * 12 : 0;
      dots.push({ x: g.x, y: STREAM + (GROUP_Y[i] - STREAM) * k + (i ? -hop : hop), r: 8, bad });
    });
    for (const { group, t } of this.#finished) dots.push({ x: this.groups[group].x, y: GROUP_Y[group], r: 8 * (1 - ease(t)) });
    this.dots = dots;
    const high = (ASIDE.places - 1) * ASIDE.gap;
    this.boxes = [
      ...this.groups.flatMap((g, i): Box[] => {
        const k = this.#size(g), place = { x: g.x, y: GROUP_Y[i], ...HEAD };
        return [{ ...place, line: 'soft', a: clamp(1 - k) }, { ...place, w: HEAD.w * k, h: HEAD.h * k }];
      }),
      { x: (ASIDE.x[0] + ASIDE.x[1]) / 2, y: ASIDE.top + high / 2, w: 90, h: high + 54, r: 20 },
    ];
  }

  under(pen: Pen) {
    pen.track([[11, STREAM], [519, STREAM]]);
    for (let i = 0; i < PLACES; i++) pen.hole(at(i), STREAM);
    this.groups.forEach((g, i) => {
      for (let n = 0; n < ASIDE.places; n++) pen.hole(ASIDE.x[i], ASIDE.top + n * ASIDE.gap);
      if (this.#size(g) < 0.5) return;
      pen.track([[g.x, STREAM], [g.x, GROUP_Y[i]]]);
      pen.hole(g.x, GROUP_Y[i]);
    });
  }

  over(pen: Pen) {
    this.groups.forEach((g, i) => {
      const y = GROUP_Y[i], late = this.newest - g.next, tried = Math.ceil((g.held - LIFT) / TRY);
      pen.text(`Group ${'AB'[i]}`, g.x, i ? y + 45 : y - 32, { align: 'center', color: g.stopped ? pen.ink.soft : pen.ink.ink });
      pen.text('AB'[i], ASIDE.x[i], ASIDE.top - 38, { align: 'center' });
      if (late > 1) pen.text(`${late - 1} behind`, g.x, i ? y + 90 : y - 74, { align: 'center' });
      if (!g.held || !this.broken.has(g.next)) return;
      for (let n = 0; n < TRIES; n++) { // one mark for each try
        pen.c.fillStyle = n < tried ? pen.ink.bad : pen.ink.track;
        pen.c.beginPath();
        pen.c.arc(g.x + 32 + n * 12, y, 4, 0, 7);
        pen.c.fill();
      }
    });
    pen.text('Stream', 2, STREAM + 44);
    pen.text('Set aside', 638, ASIDE.top - 68, { align: 'right' });
  }
}
