import { Route, Scene, clamp, over, type Pen, type Script } from '../stage.ts';

/** One slow request: the app asks the database twelve times, and a log line says so */

const ITEMS = 12;
const APP = { x: 126, y: 88, w: 236, h: 148, r: 20 }, DATABASE = { ...APP, x: 514 };
const LOOP = new Route([[126, 114], [52, 114], [52, 62], [588, 62], [588, 114], [126, 114]]);
const LEFT = 20, STEP = 50, TRACE = 212, LINE = 20;
const LOG = ['WARNING db.n_plus_one', 'count 12, /app/orders.py line 41'];

export class Observer extends Scene {
  fixed = false;
  #trips = 0; // finished ones, and how much of the current one
  #found = 0; // bars marked as the same query
  #typed = 0;
  #calls = ITEMS;

  constructor() { super(); this.#show(); }

  start() { this.scripts = [this.#request()]; }
  fix(on: boolean) { this.fixed = on; this.start(); }

  tick(t: number) { super.tick(t); this.#show(); }

  *#request(): Script {
    for (;;) {
      this.#trips = this.#found = this.#typed = 0;
      this.#calls = this.fixed ? 1 : ITEMS;
      this.say(this.fixed ? 'The app asks for all 12 order items in one query.' : 'The app loads an order, then asks for its 12 items one by one.');
      yield* over(0.5);
      for (let trip = 0; trip < this.#calls; trip++) {
        yield* over(this.fixed ? 1.3 : Math.max(0.27, 1 - trip * 0.18), (k) => { this.#trips = trip + k; });
      }
      yield* over(0.3);
      if (this.fixed) this.say('One trip to the database, so there is nothing to report.');
      else {
        yield* over(0.7, (k) => { this.#found = Math.round(k * ITEMS); });
        yield* over(0.8, (k) => { this.#typed = Math.round(k * LOG.join('').length); });
        this.say('The same query 12 times. The log line names the cause and the line of code.');
      }
      yield* over(5);
    }
  }

  #show() {
    const [x, y] = LOOP.at((this.#trips % 1) * LOOP.length), done = Math.floor(this.#trips);
    this.dots = [
      { x, y, r: 9 },
      ...Array.from({ length: done }, (_, i) => ({ x: LEFT + (i + 1) * STEP - 6, y: TRACE + 30 + i * LINE, r: 6, bad: i < this.#found })),
    ];
    this.boxes = [APP, DATABASE, { x: 320, y: 540, w: 632, h: 120, r: 20 }];
  }

  under(pen: Pen) {
    pen.track(LOOP.points);
    // The request itself, and below it one bar for each query it made
    pen.track([[LEFT, TRACE], [LEFT + Math.max(this.#trips * STEP - 6, 0), TRACE]], 12, pen.ink.soft);
    for (let i = 0; i < Math.ceil(this.#trips); i++) {
      const start = LEFT + i * STEP, y = TRACE + 30 + i * LINE;
      pen.track([[start, y], [start + (STEP - 6) * clamp(this.#trips - i), y]], 12);
    }
  }

  over(pen: Pen) {
    const [first, second] = LOG;
    pen.text('App', APP.x, 94, { align: 'center', color: pen.ink.ink });
    pen.text('Database', DATABASE.x, 94, { align: 'center', color: pen.ink.ink });
    pen.text('GET /orders/{order_id}', LEFT - 6, TRACE - 18, { code: true });
    const asked = Math.ceil(this.#trips);
    pen.count(asked, asked === 1 ? 'query' : 'queries', LEFT + ITEMS * STEP, TRACE - 16, { align: 'right' });
    pen.text(this.fixed ? 'Log: no warning' : 'Log', 28, 510);
    pen.text(first.slice(0, this.#typed), 28, 544, { size: 19, code: true, color: pen.ink.bad });
    pen.text(second.slice(0, Math.max(0, this.#typed - first.length)), 28, 575, { size: 19, code: true, color: pen.ink.ink });
  }
}
