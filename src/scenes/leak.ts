import { Scene, clamp, type Pen } from '../stage.ts';

/** Memory before and after the fix. A dot is 2 MB, so the pile on the left has the real size of the leak. */

const MB = 2; // per dot
const LEVEL = 300 / MB;
const PER_MINUTE = 2 / MB;
const MINUTES = 8 * 60;
const SECONDS = 15; // for the eight hours
const R = 5.2;
const PER_ROW = 23;
const WIDTH = (2 * PER_ROW + 1) * R + 14, HEIGHT = 340, FLOOR = 500, TOP = FLOOR - HEIGHT - 50;
const JARS = [150, 490];

/** Where the nth dot of a pile comes to rest: rows that touch, every second one shifted by half a dot */
const rest = (n: number, jar: number) => {
  const row = Math.floor(n / PER_ROW);
  return { x: JARS[jar] - WIDTH / 2 + 7 + ((n % PER_ROW) * 2 + 1 + (row % 2)) * R, y: FLOOR - 7 - R - row * R * 1.74, r: R };
};

type Falling = { x: number; y: number; r: number; v: number; n: number; jar: number };

export class Leak extends Scene {
  h = 560;
  minute = 0;
  #falling: Falling[] = [];
  #freed: Falling[] = [];

  constructor() { super(); this.#show(); }

  /** Megabytes before and after the fix */
  get memory() { return [LEVEL + Math.floor(this.minute * PER_MINUTE), LEVEL].map((dots) => dots * MB); }

  start() {
    this.minute = 0;
    this.#falling = [];
    this.#freed = [];
    this.say('Every dot is 2 MB. Eight hours pass in 15 seconds.');
    this.#show();
  }

  tick(t: number) {
    const before = Math.floor(this.minute);
    this.minute = Math.min(this.minute + (t * MINUTES) / SECONDS, MINUTES);
    for (let m = before; m < Math.floor(this.minute); m++) {
      this.#drop(LEVEL + m, 0);
      // After the fix memory is still taken, but it is given back
      const n = LEVEL - 1 - (m * 7) % PER_ROW;
      if (m % 3 || this.#falling.some((f) => f.jar && f.n === n)) continue;
      this.#drop(n, 1);
      this.#freed.push({ ...rest((m * 5) % PER_ROW, 1), v: 0, n: 0, jar: 1 });
    }
    if (this.minute === MINUTES) this.say(`After eight hours: ${this.memory[0].toLocaleString('en-US')} MB with the leak, ${this.memory[1]} MB without it.`);
    for (const f of [...this.#falling, ...this.#freed]) { f.v += 1400 * t; f.y += f.v * t; }
    this.#falling = this.#falling.filter((f) => f.y < rest(f.n, f.jar).y);
    this.#freed = this.#freed.filter((f) => f.y < 640);
    this.#show();
  }

  #drop(n: number, jar: number) { this.#falling.push({ ...rest(n, jar), y: TOP, v: 0, n, jar }); }

  #show() {
    const inAir = new Set(this.#falling.map((f) => `${f.n} ${f.jar}`));
    const pile = (jar: number) => Array.from({ length: this.memory[jar] / MB }, (_, n) => n).filter((n) => !inAir.has(`${n} ${jar}`)).map((n) => rest(n, jar));
    this.dots = [...pile(1), ...pile(0), ...this.#falling, ...this.#freed.map((f) => ({ ...f, a: clamp((590 - f.y) / 80) }))];
    this.boxes = JARS.map((x) => ({ x, y: FLOOR - HEIGHT / 2, w: WIDTH, h: HEIGHT, r: 20 }));
  }

  over(pen: Pen) {
    JARS.forEach((x, i) => {
      const memory = `${this.memory[i].toLocaleString('en-US')} MB`;
      pen.count(memory, i ? 'after the fix' : 'before the fix', x - WIDTH / 2, 60, { color: i ? pen.ink.ink : pen.ink.bad });
    });
    const time = `${Math.floor(this.minute / 60)} h ${String(Math.floor(this.minute % 60)).padStart(2, '0')} min`;
    pen.text(time, JARS[0] - WIDTH / 2, 540);
  }
}
