import { Scene, clamp, ease, over, settle, type Act, type Box, type Dot, type Pen, type Point, type Script, type Time } from '../stage.ts';

/** Eight hours of a container that leaks, and of one that doesn't. A dot is 2 MB, and the box is as high as the memory it may use.
 *  Everything follows from the time and that limit, so the slider can go anywhere, also back. */

const MB = 2; // per dot
const LEVEL = 300, PER_MINUTE = 2; // MB
const MINUTES = 8 * 60, SECONDS = 12; // what they take here
const R = 6, PER_ROW = 19, ROW = R * 1.74, EDGE = 7;
const WIDTH = (2 * PER_ROW + 1) * R + 2 * EDGE, FLOOR = 380;
const JARS = [8 + WIDTH / 2, 632 - WIDTH / 2]; // before and after the fix
const CHART = { x: 8, w: 624, floor: 540, h: 112, most: 1024 };
const LINE = 566; // of the slider

const high = (limit: number) => 2 * (EDGE + R) + (Math.ceil(limit / MB / PER_ROW) - 1) * ROW;
const clock = (minute: number) => `${Math.floor(minute / 60)} h ${Math.floor(minute % 60)} min`;
const spot = (minute: number, mb: number): Point => [CHART.x + (CHART.w * minute) / MINUTES, CHART.floor - (CHART.h * mb) / CHART.most];
const fallen = (seconds: number) => 700 * Math.max(0, seconds) ** 2;

/** Where the nth dot of a pile comes to rest: rows that touch, every second one shifted by half a dot */
const rest = (n: number, jar: number): Dot => {
  const row = Math.floor(n / PER_ROW);
  return { x: JARS[jar] - WIDTH / 2 + EDGE + ((n % PER_ROW) * 2 + 1 + (row % 2)) * R, y: FLOOR - EDGE - R - row * ROW, r: R };
};

export class Leak extends Scene {
  h = 604;
  acts: Act[] = [
    { name: 'With 512 MB', play: () => this.#hours(512) },
    { name: 'With 1 GB', play: () => this.#hours(1024) },
  ];
  time: Time = {
    x: CHART.x, y: LINE, w: CHART.w, name: 'Time', at: () => this.now,
    read: () => `${clock(this.now * MINUTES)}: ${this.memory[0]} MB before the fix, ${LEVEL} MB after it`,
    seek: (at) => { this.now = this.#from = at; this.play(this.act); this.tick(0); },
  };
  now = 0; // from 0 to 1 over the eight hours
  limit = 512; // MB
  #from = 0;
  #seen = 0; // how far the chart is drawn
  #gone = 0; // what has leaked makes room for the next act
  #after = 0; // seconds since the end, so that the last dots still land
  #high = high(512);

  constructor() { super(); this.#show(); }

  /** Minutes until the limit is reached */
  get #lasts() { return (this.limit - LEVEL) / PER_MINUTE; }
  get #age() { return (this.now * MINUTES) % this.#lasts; }
  get kills() { return Math.floor((this.now * MINUTES) / this.#lasts); }
  /** Megabytes before and after the fix */
  get memory() { return [LEVEL + Math.floor(this.#age) * PER_MINUTE, LEVEL]; }

  start() {
    this.now = this.#seen = 0;
    this.#show();
    super.start();
  }

  *#hours(limit: number): Script {
    if (!this.#from) {
      if (this.now) yield* over(0.3, (k) => { this.#gone = k; });
      this.now = this.#seen = 0;
    }
    this.limit = limit;
    this.#from = this.#gone = 0;
    while (this.now < 1) {
      this.#caption();
      const t: number = yield;
      if (!this.time.held) this.now = Math.min(this.now + t / SECONDS, 1);
    }
    this.#caption();
    this.result(`killed ${this.#often}`);
  }
  get #often() { return this.kills === 1 ? 'once' : `${this.kills} times`; }

  #caption() {
    const small = this.limit === 512, { kills } = this, first = clock(this.#lasts);
    if (this.now === 1) this.say(`Killed ${this.#often} in eight hours. ${small ? `After the fix, memory stays at ${LEVEL} MB.` : 'More memory only delays it.'}`);
    else if (kills) this.say(small ? `After ${first} the container is full, so it's killed and starts again.` : `1 GB lasts ${first}. Then the container is killed all the same.`);
    else this.say(small ? 'Every dot is 2 MB, and the leak adds one every minute.' : 'Twice the memory, and the same leak.');
  }

  tick(t: number) {
    super.tick(t);
    this.#after = this.now < 1 ? 0 : this.#after + t;
    this.#high += (high(this.limit) - this.#high) * (1 - Math.exp(-9 * t));
    this.#show();
  }

  /** Seconds since the container started, the last time it did */
  get #since() { return (this.#age * SECONDS) / MINUTES + this.#after; }

  #show() {
    const since = this.#since, top = FLOOR - this.#high + R, minute = this.now * MINUTES, dots: Dot[] = [];
    const drop = (n: number, jar: number, seconds: number, r = R) => {
      const to = rest(n, jar);
      if (seconds > 0) dots.push({ ...to, y: Math.min(to.y, top + fallen(seconds)), r, a: clamp(seconds * 12) });
    };
    const leave = (n: number, jar: number, seconds: number) => {
      const { x, y } = rest(n, jar), down = y + fallen(seconds);
      dots.push({ x, y: down, r: R, a: clamp((FLOOR + 40 - down) / 40) });
    };

    // Before the fix: 300 MB, one dot more every minute, and all of them gone when the box is full
    const own = LEVEL / MB, leaked = Math.floor(this.#age);
    for (let n = 0; n < own; n++) drop(n, 0, this.kills ? since - 0.45 - n * 0.002 : 9);
    for (let n = 0; n < leaked; n++) drop(own + n, 0, since - (n * SECONDS) / MINUTES, R * (1 - this.#gone));
    if (this.kills && since < 0.6) for (let n = 0; n < this.limit / MB; n++) leave(n, 0, since);

    // After it: memory is still taken, but it is given back
    const falling = new Set<number>();
    for (let m = Math.floor(minute); m >= 0 && m > minute - 27; m--) {
      if (m % 3) continue;
      const seconds = ((minute - m) * SECONDS) / MINUTES + this.#after, n = own - 1 - ((m * 7) % PER_ROW);
      if (top + fallen(seconds) < rest(n, 1).y) { falling.add(n); drop(n, 1, seconds); }
      leave((m * 5) % PER_ROW, 1, seconds);
    }
    for (let n = 0; n < own; n++) if (!falling.has(n)) dots.push(rest(n, 1));

    this.dots = dots;
    this.#seen = Math.max(this.#seen, this.now);
    this.boxes = JARS.flatMap((x, jar): Box[] => {
      const box = { x, y: FLOOR - this.#high / 2, w: WIDTH, h: this.#high, r: 20 };
      const k = jar || !this.kills ? 1 : since < 0.35 ? 1 - ease(clamp(since / 0.3)) : settle(clamp((since - 0.35) / 0.5));
      return [{ ...box, line: 'bad', a: jar || !this.#killed ? 0 : 1 }, { ...box, w: WIDTH * k, h: this.#high * k }];
    });
  }
  /** Just now */
  get #killed() { return this.kills > 0 && this.#since < 0.7; }

  /** The memory of the leaking container up to a minute */
  #line(minute: number): Point[] {
    const lasts = this.#lasts, points = [spot(0, LEVEL)];
    for (let end = lasts; end <= minute; end += lasts) points.push(spot(end, this.limit), spot(end, LEVEL));
    return [...points, spot(minute, LEVEL + (minute % lasts) * PER_MINUTE)];
  }

  under(pen: Pen) {
    const { c, ink } = pen, whole = c.globalAlpha, now = this.now * MINUTES;
    pen.track([spot(0, this.limit), spot(MINUTES, this.limit)], 1.5, ink.soft);
    for (const [minute, a] of [[this.#seen * MINUTES, 0.35], [now, 1]]) { // what the slider went past stays, a little fainter
      c.globalAlpha = whole * a * (1 - this.#gone);
      pen.track([spot(0, LEVEL), spot(minute, LEVEL)], 3, ink.dot);
      pen.track(this.#line(minute), 3, ink.bad);
      for (let end = this.#lasts; end <= minute; end += this.#lasts) pen.cross(...spot(end, this.limit), 6);
    }
    c.globalAlpha = whole;
    pen.track([[spot(now, 0)[0], CHART.floor - CHART.h - 8], [spot(now, 0)[0], LINE]], 1.5, ink.soft);
  }

  over(pen: Pen) {
    const top = FLOOR - this.#high, limit = `${this.limit.toLocaleString('en-US')} MB`, now = this.now * MINUTES, [x] = spot(now, 0);
    JARS.forEach((middle, i) => {
      pen.text(i ? 'After the fix' : 'Before the fix', middle - WIDTH / 2, top - 46);
      pen.count(this.memory[i], `of ${limit}`, middle - WIDTH / 2, top - 14, { color: i ? pen.ink.ink : pen.ink.bad });
    });
    if (this.#killed) pen.cross(JARS[0], FLOOR - this.#high / 2, 26);
    pen.text(limit, CHART.x, spot(0, this.limit)[1] - 7);
    // The time under the slider, instead of the end that it comes near to
    const y = LINE + Math.max(32, 26 / pen.scale); // the slider's thumb is as large on a phone
    pen.text(clock(now), clamp(x, CHART.x + 64, CHART.x + CHART.w - 64), y, { align: 'center', color: pen.ink.ink });
    if (x > 200) pen.text('0 h', CHART.x, y);
    if (x < 440) pen.text('8 h', CHART.x + CHART.w, y, { align: 'right' });
  }
}
