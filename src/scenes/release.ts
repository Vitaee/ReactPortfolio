import { Route, Scene, clamp, ease, mix, over, type Act, type Dot, type Pen, type Point, type Script } from '../stage.ts';

/** An image is built once and goes from place to place. It is a row of dots here, and the pattern is its digest. */

const PLACES = ['Build', 'Dev', 'Staging', 'Production'];
const TAGS = ['', 'beta-x.y.z', 'rc-x.y.z', 'vX.Y.Z'];
const SAID = [
  'GitHub Actions builds a new version, once.',
  'A beta tag sends the image to dev.',
  'Staging gets the same image.',
  'Production is next. The gate compares the image with the one in dev.',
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

/** Six dots, some large and some small, in a pattern that no place has yet */
const digest = (homes: Image[]): boolean[] => {
  const code = Array.from({ length: SLOTS }, () => Math.random() < 0.5), large = code.filter(Boolean).length;
  return large < 2 || large > 4 || homes.some((home) => home.code.join() === code.join()) ? digest(homes) : code;
};

export class Release extends Scene {
  h = 604;
  acts: Act[] = [
    { name: 'Send a rebuilt image', play: () => this.#rebuild() },
    { name: 'Release a new version', play: () => this.#release() },
  ];
  homes: Image[] = []; // what runs in each place
  #moving?: Image;
  #open = 0; // the gate
  /** The pattern from dev flies to the image at the gate as `k` goes to 1. `done` counts the checks that have an answer. */
  #check?: { k: number; done: number };

  constructor() { super(); this.#reset(); }

  start() { this.#reset(); super.start(); }
  #reset() {
    const code = [true, false, true, true, false, true];
    this.homes = WAYS.map((way) => ({ code, way, s: way.length, size: 1 }));
    this.#moving = this.#check = undefined;
    this.#open = 0;
    this.#show();
  }

  tick(t: number) { super.tick(t); this.#show(); }

  /** Takes away what the last act left at the gate, or halfway */
  *#clear(): Script {
    const image = this.#moving;
    this.#check = undefined;
    for (const home of this.homes) home.size = 1;
    if (image) yield* over(0.3, (k) => { image.size = 1 - k; });
    this.#moving = undefined;
    this.#open = 0;
  }

  /** The same version, but two of its dots are different */
  *#rebuild(): Script {
    yield* this.#clear();
    const image = this.#moving = { code: this.homes[1].code.map((big, i) => (i === 1 || i === 4 ? !big : big)), way: OUTSIDE, s: 0, size: 1 };
    this.say('Someone rebuilt the same version and sends it straight to production.');
    yield* this.#drive(image, OUTSIDE.length - LAST + GATE - 24, 1.6);
    yield* this.#compare();
    this.say("It isn't the image that dev ran, so the gate stays closed.");
    this.result('refused');
  }

  *#release(): Script {
    yield* this.#clear();
    const code = digest(this.homes);
    for (const to of [0, 1, 2, 3]) {
      const way = WAYS[to], last = this.homes[to], image = this.#moving = { code, way, s: to && (SLOTS - 1) * GAP, size: 1 };
      this.say(SAID[to]);
      if (!to) yield* over(0.2, (k) => { last.size = 1 - k; });
      if (to === 3) {
        yield* this.#drive(image, way.length - LAST + GATE - 24, 1.5);
        yield* this.#compare();
        this.say("It's the image that dev ran, and the migrations match. The gate opens.");
        yield* over(0.2, (k) => { this.#open = k; });
      }
      // The last one makes room just before the new one is there
      yield* this.#drive(image, way.length, to ? 1.9 - this.#open : 1, () => { if (to) last.size = clamp((way.length - 170 - image.s) / 60); });
      this.homes[to] = image;
      this.#moving = this.#check = undefined;
      yield* over(0.4, (k) => { this.#open = Math.min(this.#open, 1 - k); });
    }
    this.say('Dev, staging and production now run the same image.');
    this.result('deployed');
  }

  *#drive(image: Image, to: number, seconds: number, each = () => {}): Script {
    const from = image.s;
    yield* over(seconds, (k) => { image.s = mix(from, to, ease(k)); each(); });
  }

  /** The image at the gate either fits into the pattern from dev or it doesn't */
  *#compare(): Script {
    const check = this.#check = { k: 0, done: 0 };
    yield* over(1, (k) => { check.k = k; });
    for (check.done = 1; check.done < (this.#fits ? 2 : 1); check.done++) yield* over(0.4);
    yield* over(0.6);
  }
  get #fits() { return this.#moving!.code.every((big, i) => big === this.homes[1].code[i]); }

  #dots({ code, way, s, size }: Image): Dot[] {
    return code.map((big, i) => {
      const [x, y] = way.at(s - i * GAP);
      return { x, y, r: (big ? 9 : 5) * size * (way === WAYS[0] ? clamp((s - i * GAP) / 30 + (s === way.length ? 1 : 0)) : 1), a: clamp(x / 24) };
    });
  }

  #show() {
    this.dots = [...this.homes, ...(this.#moving ? [this.#moving] : [])].flatMap((image) => this.#dots(image));
    this.boxes = Y.map((y) => ({ ...BOX, y }));
  }

  under(pen: Pen) {
    const all: Point[] = WAYS.flatMap((way) => way.points);
    pen.track([...all, [LAST + 20, Y[3]]]);
    pen.track([[11, Y[3]], [LEFT + 24, Y[3]]]); // past the curve, so that they join
    for (const y of Y) for (let i = 0; i < SLOTS; i++) pen.hole(FIRST + i * GAP, y);
  }

  over(pen: Pen) {
    const tight = 13 / pen.scale > 20, check = this.#check, refused = !!check?.done && !this.#fits;
    Y.forEach((y, i) => {
      pen.text(PLACES[i], BOX.x - BOX.w / 2 + 18, y - 24, { color: pen.ink.ink });
      if (!tight) pen.text(TAGS[i], BOX.x + BOX.w / 2 - 18, y - 24, { align: 'right', code: true, size: 15 });
    });
    pen.gate(GATE, Y[3], this.#open, { color: refused ? pen.ink.bad : pen.ink.ink });
    if (!check) return;

    const dev = this.homes[1], from = this.#dots(dev), to = this.#dots(this.#moving!);
    dev.code.forEach((big, i) => {
      const k = ease(clamp(check.k * 1.4 - i * 0.08)), wrong = refused && big !== this.#moving!.code[i];
      pen.ring(mix(from[i].x, to[i].x, k), mix(from[i].y, to[i].y, k), big ? 13 : 9, wrong ? pen.ink.bad : pen.ink.go);
      if (wrong) pen.cross(to[i].x, to[i].y - 26, 6);
    });
    [refused ? 'Digest differs' : 'Digest matches', 'Migrations match'].slice(0, check.done)
      .forEach((word, i) => pen.text(word, 8, Y[3] + 42 + i * 28, { color: refused ? pen.ink.bad : pen.ink.go }));
  }
}
