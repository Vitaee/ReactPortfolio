import { Scene, clamp, ease, mix, over, settle, type Act, type Pen, type Script, type Spot } from '../stage.ts';

/** A phone photographs the scalp, then finds and measures what is in the photo by itself */

const PHONE = { x: 320, y: 300, w: 416, h: 596, r: 50 };
const PHOTO = { x: 128, y: 20, w: 384, h: 456, r: 34 };
const SHUTTER = { x: 320, y: 538, r: 32 };

type Hair = { lean: number; long: number; thick: number };
type Follicle = { x: number; y: number; r: number; hairs: Hair[] };

/** Follicles on a loose grid, all combed in roughly the same direction */
function scalp(): Follicle[] {
  const comb = Math.random() * 1.6 - 0.8, bare = 0.06 + Math.random() * 0.22;
  return Array.from({ length: 72 }, (_, i) => ({
    x: PHOTO.x + 30 + (i % 8) * 46 + (Math.floor(i / 8) % 2) * 10 + Math.random() * 16 - 8,
    y: PHOTO.y + 46 + Math.floor(i / 8) * 47 + Math.random() * 16 - 8,
    r: 4 + Math.random() * 1.6,
    hairs: Array.from({ length: 1 + Math.floor(Math.random() * 2.6) }, (_, n) => ({
      lean: comb + n * 0.45 + Math.random() * 0.3, long: 20 + Math.random() * 12, thick: 1.3 + Math.random() * 2.7,
    })),
  })).filter(() => Math.random() > bare);
}

export class Photos extends Scene {
  acts: Act[] = [{ name: 'Take another photo', play: () => this.#photo() }];
  #field = scalp();
  #last = this.#field;
  #moved = 1; // from the last photo to this one
  #scan = 0;
  #flash = 0;

  constructor() { super(); this.#show(); }

  spot(x: number, y: number): Spot | undefined {
    if (Math.hypot(x - SHUTTER.x, y - SHUTTER.y) > SHUTTER.r) return;
    return { x: SHUTTER.x, y: SHUTTER.y, w: 2 * SHUTTER.r + 10, h: 2 * SHUTTER.r + 10, r: SHUTTER.r + 5, label: 'Photo', press: () => this.play(0) };
  }

  tick(t: number) { super.tick(t); this.#show(); }

  *#photo(): Script {
    this.#last = this.#field;
    this.#field = scalp();
    this.#scan = 0;
    this.say('A doctor takes a photo through the lens.');
    yield* over(0.7, (k) => { this.#moved = k; this.#flash = Math.sin(k * Math.PI); });
    yield* over(0.6);
    this.say('The models look for follicles and hairs, on the phone itself.');
    yield* over(3, (k) => { this.#scan = k; });
    const { follicles, hairs, thick } = this.#count();
    this.say(`${follicles} follicles with ${hairs} hairs. ${Math.round((100 * thick) / hairs)} percent of the hairs are thick.`);
    this.result(`${follicles} follicles`);
    yield* over(2);
  }

  /** What the scan has passed so far */
  #count() {
    const found = this.#field.filter(({ x }) => x < this.#line), hairs = found.flatMap((f) => f.hairs);
    return { follicles: found.length, hairs: hairs.length, thick: hairs.filter((hair) => hair.thick > 2.5).length };
  }
  get #line() { return this.#scan ? PHOTO.x + PHOTO.w * this.#scan : 0; }

  #show() {
    const k = ease(this.#moved);
    this.dots = this.#field.map((f, i) => {
      const from = this.#last[i % this.#last.length];
      return { x: mix(from.x, f.x, k), y: mix(from.y, f.y, k), r: f.r };
    });
    this.boxes = [PHONE];
  }

  under(pen: Pen) {
    const { c, ink } = pen, line = this.#line;
    c.fillStyle = ink.bg;
    c.beginPath();
    c.roundRect(PHOTO.x, PHOTO.y, PHOTO.w, PHOTO.h, PHOTO.r);
    c.fill();
    this.#field.forEach(({ hairs }, i) => {
      const { x, y } = this.dots[i], grown = clamp(this.#moved * 2 - 1);
      for (const { lean, long, thick } of hairs) {
        const tip = long * grown, found = this.#field[i].x < line;
        c.strokeStyle = found && thick > 2.5 ? ink.dot : ink.soft;
        c.lineWidth = thick;
        c.lineCap = 'round';
        c.beginPath();
        c.moveTo(x, y);
        c.quadraticCurveTo(x + Math.sin(lean) * tip * 0.4, y - Math.cos(lean) * tip * 0.8, x + Math.sin(lean + 0.5) * tip, y - Math.cos(lean + 0.5) * tip);
        c.stroke();
      }
    });
  }

  over(pen: Pen) {
    const { c, ink } = pen, line = this.#line, { follicles, hairs } = this.#count();
    c.strokeStyle = ink.go;
    c.lineWidth = 2;
    for (const { x, y } of this.#field) {
      if (x > line) continue;
      const size = 30 * settle(clamp((line - x) / 40));
      c.beginPath();
      c.roundRect(x - size / 2, y - size / 2, size, size, 5);
      c.stroke();
    }
    if (this.#scan > 0 && this.#scan < 1) pen.track([[line, PHOTO.y + 8], [line, PHOTO.y + PHOTO.h - 8]], 3, ink.go);

    pen.hole(SHUTTER.x, SHUTTER.y, SHUTTER.r);
    c.fillStyle = ink.dot;
    c.beginPath();
    c.arc(SHUTTER.x, SHUTTER.y, SHUTTER.r - 7 - 5 * this.#flash, 0, 7);
    c.fill();
    pen.count(follicles, 'follicles', SHUTTER.x - 54, 549, { align: 'right' });
    pen.count(hairs, 'hairs', SHUTTER.x + 54, 549);
  }
}
