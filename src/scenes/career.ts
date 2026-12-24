import { Scene, clamp, ease, mix, type Dot, type Pen, type Spot } from '../stage.ts';

/** Every job as a track, with a dot for every month */

export type Span = { name: string; from: [year: number, month: number]; to?: [year: number, month: number] };

const TOP = 104, ROW = 74, LEFT = 14, WIDTH = 612;

export class Career extends Scene {
  h = 580;
  readonly #rows: { name: string; from: number; to: number }[];
  readonly #end: number; // months from January 2020 to the end of this year
  #job = 0;
  #since = 9;

  constructor(jobs: Span[]) {
    super();
    const months = ([year, month]: [number, number]) => (year - 2020) * 12 + month - 1, today = new Date();
    const now = months([today.getFullYear(), today.getMonth() + 1]);
    this.#end = (today.getFullYear() - 2019) * 12;
    this.#rows = jobs.map(({ name, from, to }) => ({ name, from: months(from), to: to ? months(to) : now }));
    this.#show();
  }

  /** Brings one job forward: its months roll into place again */
  point(job: number) {
    if (job === this.#job) return;
    this.#job = job;
    this.#since = 0;
  }

  /** What the page does when someone presses a job */
  open?: (job: number) => void;

  start() { this.#since = 9; this.say('Every dot is a month.'); }
  tick(t: number) { this.#since += t; this.#show(); }

  spot(_x: number, y: number): Spot | undefined {
    const job = Math.round((y - TOP) / ROW);
    if (this.#rows[job]) return { x: 320, y: TOP + job * ROW - 9, w: 636, h: ROW - 14, r: 14, label: 'Read about it', press: () => this.open?.(job) };
  }

  #x(month: number) { return LEFT + (WIDTH * (month + 0.5)) / this.#end; }

  #show() {
    this.dots = this.#rows.flatMap(({ from, to }, row) => Array.from({ length: to - from + 1 }, (_, i): Dot => {
      const now = row === this.#job, k = now ? ease(clamp((this.#since - (to - from - i) * 0.012) / 0.45)) : 1;
      return { x: mix(this.#x(from), this.#x(from + i), k), y: TOP + row * ROW, r: now ? 3.3 : 2.6, a: now ? 1 : 0.55 };
    }));
  }

  under(pen: Pen) {
    for (let year = 0; year * 12 < this.#end; year++) {
      const x = LEFT + (WIDTH * year * 12) / this.#end;
      pen.track([[x, 44], [x, TOP + (this.#rows.length - 1) * ROW + 22]], 1.5, pen.ink.box);
    }
    this.#rows.forEach(({ from, to }, row) => pen.track([[this.#x(from), TOP + row * ROW], [this.#x(to), TOP + row * ROW]], 14));
  }

  over(pen: Pen) {
    for (let year = 0; year * 12 < this.#end; year++) pen.text(String(2020 + year), LEFT + (WIDTH * year * 12) / this.#end, 32, { size: 14 });
    this.#rows.forEach(({ name, from, to }, row) => {
      const right = from > this.#end / 2;
      pen.text(name, this.#x(right ? to : from) + (right ? 7 : -7), TOP + row * ROW - 18, {
        align: right ? 'right' : 'left', color: row === this.#job ? pen.ink.ink : pen.ink.soft, bold: row === this.#job,
      });
    });
  }
}
