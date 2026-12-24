import { Route, Scene, clamp, ease, mix, over, type Dot, type Pen, type Point, type Script } from '../stage.ts';

/** An image is built once and goes from place to place. It is a row of dots here, and the pattern is its digest. */

const PLACES = ['Build', 'Dev', 'Staging', 'Production'];
const TAGS = ['', 'beta-x.y.z', 'rc-x.y.z', 'vX.Y.Z'];
const SAID = [
  'GitHub Actions builds the image once. Its pattern of dots stands for the digest.',
  'A beta tag deploys it to dev without anyone doing it by hand.',
  'Staging gets the same image for the final checks.',
  'Production gets it only because dev already ran this digest.',
];
const Y = [58, 214, 370, 526];
const SLOTS = 6, GAP = 30, FIRST = 350, LAST = FIRST + (SLOTS - 1) * GAP;
const LEFT = 32, RIGHT = 608, GATE = 196;
const BOX = { x: 390, w: 344, h: 100, r: 20 };

/** The way into each place: out of the one before it, and back between the rows */
const WAYS = Y.map((y, i) => new Route(i
  ? [[FIRST, Y[i - 1]], [RIGHT, Y[i - 1]], [RIGHT, y - 78], [LEFT, y - 78], [LEFT, y], [LAST, y]]
  : [[FIRST, y], [LAST, y]]));
/** And one from outside, for an image that never was in dev */
const OUTSIDE = new Route([[-170, Y[3]], [LAST, Y[3]]]);

type Image = { code: boolean[]; way: Route; s: number; size: number };
type Check = { image: Image; other: Image; slots: number };

/** Six dots, some large and some small, and never the same twice in a row */
const digest = (last: boolean[]): boolean[] => {
  const code = last.map(() => Math.random() < 0.5), large = code.filter(Boolean).length;
  return large < 2 || large > 4 || code.every((big, i) => big === last[i]) ? digest(last) : code;
};

export class Release extends Scene {
  h = 584;
  busy = false; // an image from outside is at the gate
  #homes: Image[] = []; // what runs in each place
  #moving: Image[] = [];
  #open = [0, 0, 0, 0];
  #checks: Check[] = [];

  constructor() { super(); this.start(); }

  start() {
    const code = [true, false, true, true, false, true];
    this.#homes = WAYS.map((way) => ({ code, way, s: way.length, size: 1 }));
    this.#moving = [];
    this.#checks = [];
    this.#open = [0, 0, 0, 0];
    this.busy = false;
    this.scripts = [this.#release()];
    this.#show();
  }

  tick(t: number) { super.tick(t); this.#show(); }

  *#release(): Script {
    for (;;) {
      const code = digest(this.#homes[0].code);
      this.say(SAID[0]);
      yield* this.#put(0, { code, way: WAYS[0], s: 0, size: 1 }, 1);
      for (const to of [1, 2, 3]) {
        yield* over(0.8);
        while (this.busy) yield;
        this.say(SAID[to]);
        const way = WAYS[to], image = { code, way, s: (SLOTS - 1) * GAP, size: 1 };
        yield* this.#drive(image, way.length - LAST + GATE - 24, 1.9);
        yield* this.#check({ image, other: this.#homes[to === 3 ? 1 : 0], slots: 0 });
        yield* over(0.2, (k) => { this.#open[to] = k; });
        yield* this.#put(to, image, 0.8);
        yield* over(0.2, (k) => { this.#open[to] = 1 - k; });
      }
      yield* over(2.4);
    }
  }

  /** Someone built the same version again, so two of the dots are different */
  rebuild() {
    if (this.busy) return;
    this.busy = true;
    this.scripts.push(this.#refuse());
    this.say('Someone built the same version again and sends it straight to production.');
  }

  *#refuse(): Script {
    while (this.#moving.some(({ way }) => way === WAYS[3])) yield; // the other image goes first
    const other = this.#homes[1], image = { code: other.code.map((big, i) => (i === 1 || i === 4 ? !big : big)), way: OUTSIDE, s: 0, size: 1 };
    yield* this.#drive(image, OUTSIDE.length - LAST + GATE - 24, 1.3);
    const check = { image, other, slots: 0 };
    yield* this.#check(check, true);
    this.say('It has another digest than the one dev ran, so the gate stays closed.');
    yield* over(2.6);
    yield* over(0.3, (k) => { image.size = 1 - k; });
    this.#checks = this.#checks.filter((c) => c !== check);
    this.#moving = this.#moving.filter((m) => m !== image);
    this.busy = false;
  }

  *#drive(image: Image, to: number, seconds: number): Script {
    const from = image.s;
    this.#moving.push(image);
    yield* over(seconds, (k) => { image.s = mix(from, to, ease(k)); });
  }

  /** Compares the two images dot by dot */
  *#check(check: Check, stays = false): Script {
    this.#checks.push(check);
    yield* over(0.15);
    for (check.slots = 1; check.slots < SLOTS; check.slots++) yield* over(0.1);
    yield* over(0.35);
    if (!stays) this.#checks = this.#checks.filter((c) => c !== check);
  }

  /** Moves an image into its place, where it takes over from the last one */
  *#put(to: number, image: Image, seconds: number): Script {
    const from = image.s, last = this.#homes[to];
    if (!this.#moving.includes(image)) this.#moving.push(image);
    yield* over(0.2, (k) => { last.size = 1 - k; });
    yield* over(seconds, (k) => { image.s = mix(from, image.way.length, ease(k)); });
    this.#homes[to] = image;
    this.#moving = this.#moving.filter((m) => m !== image);
  }

  #dots({ code, way, s, size }: Image): Dot[] {
    return code.map((big, i) => {
      const [x, y] = way.at(s - i * GAP);
      return { x, y, r: (big ? 9 : 5) * size * (way === WAYS[0] ? clamp((s - i * GAP) / 30 + (s === way.length ? 1 : 0)) : 1), a: clamp(x / 24) };
    });
  }

  #show() {
    this.dots = [...this.#homes, ...this.#moving].flatMap((image) => this.#dots(image));
    this.boxes = Y.map((y) => ({ ...BOX, y }));
  }

  under(pen: Pen) {
    const all: Point[] = WAYS.flatMap((way) => way.points);
    pen.track([...all, [LAST + 20, Y[3]]]);
    pen.track([[11, Y[3]], [LEFT + 24, Y[3]]]); // past the curve, so that they join
    for (const y of Y) for (let i = 0; i < SLOTS; i++) pen.hole(FIRST + i * GAP, y);
  }

  over(pen: Pen) {
    const tight = 13 / pen.scale > 20;
    Y.forEach((y, i) => {
      pen.text(PLACES[i], BOX.x - BOX.w / 2 + 18, y - 24, { color: pen.ink.ink });
      pen.text(TAGS[i], BOX.x + BOX.w / 2 - 18, y - 24, { align: 'right', code: true, size: tight ? 0 : 15 });
      if (i) pen.gate(GATE, y, this.#open[i], { color: i === 3 && this.busy && this.#checks.length ? pen.ink.bad : pen.ink.ink });
    });
    for (const { image, other, slots } of this.#checks) {
      const pair = [this.#dots(image), this.#dots(other)];
      for (let i = 0; i < slots; i++) for (const dots of pair) {
        const same = image.code[i] === other.code[i];
        if (dots[i].r > 1) pen.ring(dots[i].x, dots[i].y, 13, same ? pen.ink.go : pen.ink.bad);
        if (!same && dots === pair[0]) pen.cross(dots[i].x, dots[i].y - 26, 6);
      }
    }
  }
}
