import { Route, Scene, clamp, ease, mix, over, until, type Act, type Pen, type Point, type Script } from '../stage.ts';

/** One cluster per customer, or one that all of them share. The same rush of work shows what each choice costs. */

const CUSTOMERS = 4;
const BUSY = 2; // the one that sends more
const RUSH = 2; // seconds of it
const SOCKETS = 6; // per customer
const WIDTH = 300, HEIGHT = 116, LEFT = 260; // of one cluster
const GAP = 32; // between clusters, until they merge
const MIDDLE = 294;
const QUEUE = 210; // how far a request comes before it needs a place
const SPEED = 260;

const TRIES = [
  {
    name: 'One cluster each', shared: false, load: 5,
    said: ['Four customers, each with a cluster of its own.', 'Customer 3 sends five times as much for two seconds.', 'Its requests wait, although the other three clusters have room.'],
    end: (s: string) => `Customer 3 waited up to ${s} seconds. The other three noticed nothing.`,
  },
  {
    name: 'One shared cluster', shared: true, load: 5,
    said: ['The same places, now in one cluster that all four use.', 'Customer 3 sends the same again.', 'Its requests spread over the whole cluster.'],
    end: (s: string) => (s === '0.0' ? 'This time no request had to wait.' : `This time customer 3 waited up to ${s} seconds.`),
  },
  {
    name: 'Overload it', shared: true, load: 15, others: true, // it is their wait that counts here
    said: ['The shared cluster has a limit too.', 'Customer 3 sends fifteen times as much for two seconds.', 'The cluster is full, so all four customers wait.'],
    end: (s: string) => `One busy customer made the other three wait too, up to ${s} seconds.`,
  },
];

type Work = { customer: number; since: number; leg: 'queue' | 'to' | 'work' | 'out'; s: number; row: number; socket: number; wait: number };

export class Clusters extends Scene {
  h = 580;
  warm = 5;
  again = false;
  acts: Act[] = TRIES.map((one) => ({ name: one.name, play: () => this.#try(one) }));
  shared = false;
  work: Work[] = [];
  /** How long a request of each customer has been standing now, and how long one had to at most since the act began. In seconds. */
  waits = [0, 0, 0, 0];
  longest = [0, 0, 0, 0];
  #measuring = false; // so that the stage and the list of acts show the same numbers
  #clock = 0;
  #merged = 0;
  #next = [0, 0.3, 0.6, 0.2];
  #backlog: number[][] = [[], [], [], []]; // when the ones that don't fit on the track arrived
  #load = 1;
  #rush = 0;

  *#try({ shared, load, others, said, end }: (typeof TRIES)[number]): Script {
    this.shared = shared;
    this.#rush = 0;
    this.#backlog = this.#backlog.map(() => []); // left over, if the last act was cut short
    this.say(said[0]);
    yield* over(1.6);
    // Every act starts from normal traffic: nobody waits, and 13 or 14 of the 24 places are taken
    yield* until(() => Math.max(...this.waits) < 0.3 && this.work.filter((w) => w.leg === 'to' || w.leg === 'work').length < 15);
    this.longest = [0, 0, 0, 0];
    this.#measuring = true;
    this.#load = load;
    this.#rush = RUSH;
    this.say(said[1]);
    yield* over(RUSH);
    const late = this.#clock;
    this.say(said[2]);
    yield* over(1.5);
    // Done as soon as the last request of the rush has its place
    yield* until(() => !(this.#backlog[BUSY][0] < late) && !this.work.some((w) => w.leg === 'queue' && w.customer === BUSY && w.since < late));
    this.#measuring = false;
    const s = Math.max(...this.longest.filter((_, c) => (c === BUSY) !== !!others)).toFixed(1);
    this.result(others ? `others wait ${s} s` : `${s} s wait`);
    this.say(end(s));
  }

  #y(row: number) { return MIDDLE + (row - (CUSTOMERS - 1) / 2) * mix(HEIGHT + GAP, HEIGHT, ease(this.#merged)); }
  #socket(n: number): Point { return [LEFT + 72 + (n % 3) * 78, n < 3 ? -35 : 35]; }

  #to(w: Work) {
    const [x, dy] = this.#socket(w.socket), from = this.#y(w.customer), y = this.#y(w.row), turn = LEFT + 26;
    return new Route([[QUEUE, from], [turn, from], ...(w.row === w.customer ? [] : [[turn, y] as Point]), [x, y], [x, y + dy]], 12);
  }
  #out(w: Work) {
    const [x, dy] = this.#socket(w.socket), y = this.#y(w.row);
    return new Route([[x, y + dy], [x, y], [660, y]], 12);
  }

  tick(t: number) {
    super.tick(t);
    this.#clock += t;
    this.#merged = clamp(this.#merged + (this.shared ? t : -t) / 0.9);
    this.#rush = Math.max(0, this.#rush - t);
    const step = SPEED * t, gap = 18;

    for (let c = 0; c < CUSTOMERS; c++) {
      const backlog = this.#backlog[c];
      this.#next[c] -= t * 1.5 * (c === BUSY && this.#rush ? this.#load : 1);
      while (this.#next[c] < 0) { this.#next[c] += 0.85 + Math.random() * 0.3; backlog.push(this.#clock); }
      const queue = this.work.filter((w) => w.customer === c && w.leg === 'queue');
      if (backlog.length && (queue[queue.length - 1]?.s ?? gap) >= gap) {
        const w: Work = { customer: c, since: backlog.shift()!, leg: 'queue', s: 0, row: 0, socket: 0, wait: 0 };
        this.work.push(w);
        queue.push(w);
      }
      let free = QUEUE;
      for (const w of queue) {
        w.s = Math.min(w.s + step, free);
        free = w.s - gap;
      }
      // Whatever is not as far as it could be has been standing for the rest of the time
      this.waits[c] = Math.max(0, ...queue.map((w) => this.#clock - w.since - w.s / SPEED), this.#clock - (backlog[0] ?? this.#clock));
      if (this.#measuring) this.longest[c] = Math.max(this.longest[c], this.waits[c]);
    }
    // Whoever came first gets the next free place
    for (const w of this.work.filter(({ leg, s }) => leg === 'queue' && s >= QUEUE).sort((a, b) => a.since - b.since)) this.#give(w);

    for (const w of this.work) {
      if (w.leg === 'to' && (w.s += step) >= this.#to(w).length) w.leg = 'work';
      else if (w.leg === 'work' && (w.wait -= t) <= 0) Object.assign(w, { leg: 'out', s: 0 });
      else if (w.leg === 'out') w.s += step;
    }
    this.work = this.work.filter((w) => w.leg !== 'out' || w.s < this.#out(w).length);
    this.#show();
  }

  /** A place in the customer's own cluster, or anywhere once the cluster is shared */
  #give(w: Work) {
    const rows = this.#merged === 1 ? [0, 1, 2, 3].sort((a, b) => Math.abs(a - w.customer) - Math.abs(b - w.customer)) : [w.customer];
    for (const row of rows) {
      const taken = this.work.filter((o) => o.row === row && (o.leg === 'to' || o.leg === 'work')).map((o) => o.socket);
      const socket = [0, 3, 1, 4, 2, 5].find((n) => !taken.includes(n));
      if (socket === undefined) continue;
      Object.assign(w, { leg: 'to', s: 0, row, socket, wait: 1.2 + Math.random() * 0.6 });
      return;
    }
  }

  #show() {
    this.dots = this.work.map((w) => {
      const [x, y] = w.leg === 'queue' ? [w.s, this.#y(w.customer)]
        : w.leg === 'out' ? this.#out(w).at(w.s) : this.#to(w).at(w.leg === 'to' ? w.s : Infinity);
      return { x, y, r: 8, a: clamp((655 - x) / 40) * clamp(x / 20) };
    });
    const joined = clamp(this.#merged * 4 - 3);
    this.boxes = [
      ...Array.from({ length: CUSTOMERS }, (_, i) => ({ x: LEFT + WIDTH / 2, y: this.#y(i), w: WIDTH, h: HEIGHT, r: 20 })),
      ...(joined ? [{ x: LEFT + WIDTH / 2, y: MIDDLE, w: WIDTH, h: HEIGHT * CUSTOMERS, r: 20, a: joined }] : []),
    ];
  }

  under(pen: Pen) {
    for (let i = 0; i < CUSTOMERS; i++) {
      const y = this.#y(i);
      pen.track([[11, y], [629, y]]);
      for (let n = 0; n < SOCKETS; n++) {
        const [x, dy] = this.#socket(n);
        pen.track([[x, y], [x, y + dy]]);
        pen.hole(x, y + dy);
      }
    }
    // Once merged, a track between the rows lets a request reach any of them
    if (this.#merged > 0.7) pen.track([[LEFT + 26, this.#y(0)], [LEFT + 26, mix(this.#y(0), this.#y(CUSTOMERS - 1), (this.#merged - 0.7) / 0.3)]]);
  }

  over(pen: Pen) {
    this.longest.forEach((s, i) => {
      const y = this.#y(i);
      pen.text(`Customer ${i + 1}`, 2, y - 21);
      pen.count(`${s.toFixed(1)} s`, 'wait', 2, y + 42, { size: 26, color: s < 1 ? pen.ink.soft : pen.ink.ink });
    });
  }
}
