import { Route, Scene, clamp, over, type Act, type Pen, type Script } from '../stage.ts';

/** One slow request: the app asks the database twelve times, and a log line says so. Then the same request after the fix. */

const ITEMS = 12;
const APP = { x: 126, y: 88, w: 236, h: 148, r: 20 }, DATABASE = { ...APP, x: 514 };
const LOOP = new Route([[126, 114], [52, 114], [52, 62], [588, 62], [588, 114], [126, 114]]);
const LEFT = 20, STEP = 50, TRACE = 212, LINE = 20;
const LOG = ['WARNING db.n_plus_one', 'count 12, /app/orders.py line 41'];

export class Observer extends Scene {
  acts: Act[] = [
    { name: 'As written', play: () => this.#request(ITEMS) },
    { name: 'After the fix', play: () => this.#request(1) },
  ];
  #trips = 0; // finished ones, and how much of the current one
  #calls = ITEMS;
  #found = 0; // bars marked as the same query
  #typed = 0;

  constructor() { super(); this.#show(); }

  tick(t: number) { super.tick(t); this.#show(); }

  *#request(calls: number): Script {
    this.#calls = calls;
    this.#trips = this.#found = this.#typed = 0;
    this.say(calls > 1 ? 'The app loads an order, then asks for its 12 items one by one.' : 'The app asks for all 12 items of the order in one query.');
    yield* over(0.8);
    for (let trip = 0; trip < calls; trip++) {
      yield* over(calls > 1 ? Math.max(0.27, 1 - trip * 0.18) : 1.3, (k) => { this.#trips = trip + k; });
    }
    yield* over(0.3);
    if (calls > 1) {
      yield* over(0.7, (k) => { this.#found = Math.round(k * ITEMS); });
      yield* over(0.8, (k) => { this.#typed = Math.round(k * LOG.join('').length); });
      this.say('The same query 12 times. The log line names the cause and the line of code.');
    } else this.say('One trip to the database, so there is nothing to report.');
    this.result(calls > 1 ? `${calls} queries` : '1 query');
    yield* over(2);
  }

  #show() {
    const [x, y] = LOOP.at((this.#trips % 1) * LOOP.length), done = Math.floor(this.#trips);
    this.dots = [
      { x, y, r: 9 },
      ...Array.from({ length: done }, (_, i) => ({ x: LEFT + (i + 1) * STEP - 6, y: TRACE + 30 + i * LINE, r: 6, bad: i < this.#found })),
    ];
    this.boxes = [APP, DATABASE, { x: 320, y: 540, w: 632, h: 120, r: 20 }];
  }

  /** The request itself, and below it one bar for each query it made */
  #trace(pen: Pen, trips: number) {
    pen.track([[LEFT, TRACE], [LEFT + Math.max(trips * STEP - 6, 0), TRACE]], 12, pen.ink.soft);
    for (let i = 0; i < Math.ceil(trips); i++) {
      const start = LEFT + i * STEP, y = TRACE + 30 + i * LINE;
      pen.track([[start, y], [start + (STEP - 6) * clamp(trips - i), y]], 12);
    }
  }

  under(pen: Pen) {
    const { c } = pen, whole = c.globalAlpha;
    pen.track(LOOP.points);
    if (this.#calls < ITEMS) { // what it was before the fix, to compare
      c.globalAlpha = whole * 0.25;
      this.#trace(pen, ITEMS);
      c.globalAlpha = whole;
    }
    this.#trace(pen, this.#trips);
  }

  over(pen: Pen) {
    const [first, second] = LOG, asked = Math.ceil(this.#trips), once = this.#calls === 1;
    pen.text('App', APP.x, 94, { align: 'center', color: pen.ink.ink });
    pen.text('Database', DATABASE.x, 94, { align: 'center', color: pen.ink.ink });
    pen.text('GET /orders/{order_id}', LEFT - 6, TRACE - 18, { code: true });
    pen.count(asked, asked === 1 ? 'query' : 'queries', LEFT + ITEMS * STEP, TRACE - 16, { align: 'right' });
    if (once) pen.text('Before the fix', LEFT + (ITEMS - 1) * STEP - 14, TRACE + 30 + (ITEMS - 1) * LINE + 6, { align: 'right' });
    pen.text(once ? 'Log: no warning' : 'Log', 28, 510);
    pen.text(first.slice(0, this.#typed), 28, 544, { size: 19, code: true, color: pen.ink.bad });
    pen.text(second.slice(0, Math.max(0, this.#typed - first.length)), 28, 575, { size: 19, code: true, color: pen.ink.ink });
  }
}
