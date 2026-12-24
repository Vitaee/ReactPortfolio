import { Route, Scene, clamp, ease, mix, type Pen, type Point } from '../stage.ts';

/** One cluster per customer, or one that all of them share. A burst from one customer shows what each choice costs. */

const CUSTOMERS = 4;
const SOCKETS = 8; // per customer
const WIDTH = 300, HEIGHT = 116, LEFT = 260; // of one cluster
const GAP = 32; // between clusters, until they merge
const MIDDLE = 294;
const QUEUE = 210; // how far a request comes before it needs a place

type Work = { customer: number; leg: 'queue' | 'to' | 'work' | 'out'; s: number; row: number; socket: number; wait: number };

export class Clusters extends Scene {
  h = 580;
  warm = 5;
  shared = false;
  work: Work[] = [];
  waiting = [0, 0, 0, 0]; // requests of each customer that find no place
  #merged = 0;
  #next = [0, 0.3, 0.6, 0.2];
  #backlog = [0, 0, 0, 0];
  #burst = 0;

  start() { this.share(this.shared); }

  share(on: boolean) {
    this.shared = on;
    this.say(on ? 'Every customer can use every place in the cluster.' : 'Each customer has places that nobody else can use.');
  }

  burst() {
    this.#burst = 4;
    this.say('Customer 3 sends eight times as much work for four seconds.');
  }

  #y(row: number) { return MIDDLE + (row - (CUSTOMERS - 1) / 2) * mix(HEIGHT + GAP, HEIGHT, ease(this.#merged)); }
  #socket(n: number): Point { return [LEFT + 72 + (n % 4) * 62, n < 4 ? -35 : 35]; }

  #to(w: Work) {
    const [x, dy] = this.#socket(w.socket), from = this.#y(w.customer), y = this.#y(w.row), turn = LEFT + 26;
    return new Route([[QUEUE, from], [turn, from], ...(w.row === w.customer ? [] : [[turn, y] as Point]), [x, y], [x, y + dy]], 12);
  }
  #out(w: Work) {
    const [x, dy] = this.#socket(w.socket), y = this.#y(w.row);
    return new Route([[x, y + dy], [x, y], [660, y]], 12);
  }

  tick(t: number) {
    this.#merged = clamp(this.#merged + (this.shared ? t : -t) / 0.9);
    this.#burst = Math.max(0, this.#burst - t);
    const step = 260 * t, gap = 20;

    for (let c = 0; c < CUSTOMERS; c++) {
      this.#next[c] -= t * (c === 2 && this.#burst ? 12 : 1.5);
      while (this.#next[c] < 0) { this.#next[c] += 0.6 + Math.random() * 0.8; this.#backlog[c]++; }
      const queue = this.work.filter((w) => w.customer === c && w.leg === 'queue');
      if (this.#backlog[c] && (queue[queue.length - 1]?.s ?? gap) >= gap) {
        const w: Work = { customer: c, leg: 'queue', s: 0, row: 0, socket: 0, wait: 0 };
        this.work.push(w);
        queue.push(w);
        this.#backlog[c]--;
      }
      let free = QUEUE;
      this.waiting[c] = this.#backlog[c];
      for (const w of queue) {
        const before = w.s;
        w.s = Math.min(w.s + step, free);
        if (w.s >= QUEUE && this.#give(w)) continue;
        if (w.s - before < step * 0.5) this.waiting[c]++;
        free = w.s - gap;
      }
    }
    for (const w of this.work) {
      if (w.leg === 'to' && (w.s += step) >= this.#to(w).length) w.leg = 'work';
      else if (w.leg === 'work' && (w.wait -= t) <= 0) Object.assign(w, { leg: 'out', s: 0 });
      else if (w.leg === 'out') w.s += step;
    }
    this.work = this.work.filter((w) => w.leg !== 'out' || w.s < this.#out(w).length);

    const stuck = this.waiting.filter((n) => n > 2).length;
    if (stuck > 2) this.say('That is too much for one cluster. Now every customer waits.');
    else if (stuck && !this.shared) this.say('Customer 3 waits, although the other three clusters have room.');
    else if (this.shared && this.#burst && this.#burst < 3) this.say('The extra work from customer 3 spreads over the whole cluster.');
    this.#show();
  }

  /** A place in the customer's own cluster, or anywhere once the cluster is shared */
  #give(w: Work) {
    if (this.#merged > 0 && this.#merged < 1) return false;
    const rows = this.shared ? [0, 1, 2, 3].sort((a, b) => Math.abs(a - w.customer) - Math.abs(b - w.customer)) : [w.customer];
    for (const row of rows) {
      const taken = this.work.filter((o) => o.row === row && (o.leg === 'to' || o.leg === 'work')).map((o) => o.socket);
      const socket = [0, 4, 1, 5, 2, 6, 3, 7].find((n) => !taken.includes(n));
      if (socket === undefined) continue;
      Object.assign(w, { leg: 'to', s: 0, row, socket, wait: 0.9 + Math.random() * 1.2 });
      return true;
    }
    return false;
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
    for (let i = 0; i < CUSTOMERS; i++) pen.text(`Customer ${i + 1}`, 2, this.#y(i) - 21);
  }
}
