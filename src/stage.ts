/** The stage: one canvas on which the same dots and boxes act out every system on the page.
 *  A scene only says where its dots and boxes are. When the scene changes, they travel to their new places. */

export type Point = readonly [x: number, y: number];
export type Dot = { x: number; y: number; r: number; bad?: boolean; a?: number };
/** x and y are the centre. With `line` the box is only an outline: a place where something could be, or was. */
export type Box = { x: number; y: number; w: number; h: number; r: number; a?: number; line?: 'soft' | 'bad' };
/** The part of the stage beside the text. x and y are its top left corner. */
export type Room = { x: number; y: number; w: number; h: number };
/** Something to press. It looks the same in every scene: a ring and a verb. */
export type Spot = { x: number; y: number; w: number; h: number; r: number; label: string; press: () => void };

const TRAVEL = 1.15; // seconds from one scene to the next
const FADE = 0.5; // the same for visitors who asked for less motion

export const clamp = (n: number, low = 0, high = 1) => Math.min(Math.max(n, low), high);
export const mix = (a: number, b: number, k: number) => a + (b - a) * k;
export const between = (a: Point, b: Point, k: number): Point => [mix(a[0], b[0], k), mix(a[1], b[1], k)];
export const ease = (k: number) => (k < 0.5 ? 4 * k ** 3 : 1 - (2 - 2 * k) ** 3 / 2);
/** Grows a little too far, then settles */
export const settle = (k: number) => 1 + 2.7 * (k - 1) ** 3 + 1.7 * (k - 1) ** 2;
const distance = (a: Point, b: Point) => Math.hypot(a[0] - b[0], a[1] - b[1]);

/** What happens in a scene, step by step. Every `yield` waits for the next frame and returns its length. */
export type Script = Generator<void, void, number>;
export function* over(seconds: number, each: (k: number) => void = () => {}): Script {
  for (let t = 0; t < seconds; t += yield) each(t / seconds);
  each(1);
}

/** A line with rounded corners. The track is drawn from it and the dots run along it, so they always agree. */
export class Route {
  readonly points: Point[];
  readonly length: number;
  readonly #ends: number[] = [0];

  constructor(corners: Point[], radius = 24) {
    this.points = [corners[0]];
    corners.slice(1, -1).forEach((corner, i) => {
      const cut = (to: Point) => between(corner, to, Math.min(radius / (distance(corner, to) || 1), 0.5));
      const a = cut(corners[i]), b = cut(corners[i + 2]);
      for (let k = 0; k <= 1; k += 0.125) this.points.push(between(between(a, corner, k), between(corner, b, k), k));
    });
    this.points.push(corners[corners.length - 1]);
    for (let i = 1; i < this.points.length; i++) this.#ends.push(this.#ends[i - 1] + distance(this.points[i - 1], this.points[i]));
    this.length = this.#ends[this.#ends.length - 1];
  }

  at(s: number): Point {
    let i = 1;
    while (i < this.points.length - 1 && this.#ends[i] < s) i++;
    return between(this.points[i - 1], this.points[i], clamp((s - this.#ends[i - 1]) / (this.#ends[i] - this.#ends[i - 1] || 1)));
  }
}

/** The page's colours by role. Both themes define the same eight, see index.css. */
const INKS = ['bg', 'ink', 'soft', 'box', 'track', 'dot', 'bad', 'go'] as const;
export type Ink = Record<(typeof INKS)[number], string>;

/** What scenes draw with, in their own coordinates. The defaults keep every scene in the same style. */
export class Pen {
  readonly c: CanvasRenderingContext2D;
  readonly ink = {} as Ink;
  scale = 1;

  constructor(c: CanvasRenderingContext2D) { this.c = c; }

  /** A groove for dots to run in, or any other thick line */
  track(points: Point[], width = 22, color = this.ink.track) {
    const { c } = this;
    c.lineWidth = width;
    c.lineCap = c.lineJoin = 'round';
    c.strokeStyle = color;
    c.beginPath();
    for (const [x, y] of points) c.lineTo(x, y);
    c.stroke();
  }

  hole(x: number, y: number, r = 14) {
    this.c.fillStyle = this.ink.track;
    this.c.beginPath();
    this.c.arc(x, y, r, 0, 7);
    this.c.fill();
  }

  ring(x: number, y: number, r: number, color = this.ink.go) {
    this.c.strokeStyle = color;
    this.c.lineWidth = 2;
    this.c.beginPath();
    this.c.arc(x, y, r, 0, 7);
    this.c.stroke();
  }

  /** Never smaller than 13 pixels on the screen, however small the scene is drawn */
  text(text: string, x: number, y: number, { size = 16, align = 'left' as CanvasTextAlign, color = this.ink.soft, bold = false, code = false } = {}) {
    this.c.font = `${bold ? 700 : 400} ${Math.max(size, 13 / this.scale)}px ${code ? 'ui-monospace, Menlo, Consolas, monospace' : 'B612, system-ui, sans-serif'}`;
    this.c.textAlign = align;
    this.c.fillStyle = color;
    this.c.fillText(text, x, y);
  }

  /** A number and what it counts, written the same way in every scene: 22 served */
  count(n: number | string, name: string, x: number, y: number, { size = 32, align = 'left' as 'left' | 'center' | 'right', color = this.ink.ink } = {}) {
    const number = typeof n === 'number' ? n.toLocaleString('en-US') : n, small = Math.max(size / 2, 14), gap = size * 0.26;
    this.text(number, 0, -1e4, { size, bold: true }); // off the canvas, to set the font for measuring
    const wide = this.c.measureText(number).width;
    this.text(name, 0, -1e4, { size: small });
    const left = x - (wide + gap + this.c.measureText(name).width) * { left: 0, center: 0.5, right: 1 }[align];
    this.text(number, left, y, { size, bold: true, color });
    this.text(name, left + wide + gap, y, { size: small });
  }

  cross(x: number, y: number, r: number, color = this.ink.bad) {
    const { c } = this;
    c.strokeStyle = color;
    c.lineWidth = r * 0.42;
    c.lineCap = 'round';
    c.beginPath();
    c.moveTo(x - r, y - r); c.lineTo(x + r, y + r);
    c.moveTo(x + r, y - r); c.lineTo(x - r, y + r);
    c.stroke();
  }

  /** Two bars that close a track, and slide apart as `open` goes from 0 to 1 */
  gate(x: number, y: number, open: number, { down = false, color = this.ink.ink } = {}) {
    for (const side of [-1, 1]) {
      const near = side * (4 + open * 16), far = side * (26 + open * 16);
      this.track(down ? [[x + near, y], [x + far, y]] : [[x, y + near], [x, y + far]], 6, color);
    }
  }
}

export abstract class Scene {
  w = 640;
  h = 600;
  dots: Dot[] = [];
  boxes: Box[] = [];
  /** Seconds to run before anyone sees the scene, so it is never empty */
  warm = 0;
  /** Goes on while other scenes are shown */
  keep = false;
  /** Where the mouse is, if it is on the stage */
  mouse?: Point;
  /** What just happened, in words. The page shows it, and reads the scene again whenever it changes. */
  said = '';
  protected scripts: Script[] = [];
  readonly #ears = new Set<() => void>();

  readonly listen = (ear: () => void) => {
    this.#ears.add(ear);
    return () => { this.#ears.delete(ear); };
  };
  protected say(text: string) {
    if (text === this.said) return;
    this.said = text;
    for (const ear of this.#ears) ear();
  }

  /** Only for scenes that are laid out for the size of the stage instead of being scaled into the room beside the text */
  fill?(w: number, h: number, room: Room): void;
  /** Runs each time the scene comes on */
  start(): void {}
  /** `t` is the time since the last call, in seconds */
  tick(t: number) { this.scripts = this.scripts.filter((script) => !script.next(t).done); }
  /** Tracks and holes, above the boxes and below the dots */
  under?(pen: Pen): void;
  /** Labels, above everything */
  over?(pen: Pen): void;
  /** For a scene with more dots than a 2D canvas can draw. `load` takes a moment, so it runs once, before anything moves. */
  load?(glass: HTMLCanvasElement): void;
  paint?(ink: Ink): void;
  spot?(x: number, y: number): Spot | undefined;
}

type View = { scene: Scene; scale: number; x: number; y: number };
type Cast = { dots: Dot[]; boxes: Box[] };

export class Stage {
  speed = 1;
  calm = false;
  readonly #canvas: HTMLCanvasElement;
  readonly #glass: HTMLCanvasElement;
  readonly #room: HTMLElement;
  readonly #pen: Pen;
  readonly #style: CSSStyleDeclaration;
  readonly #background: Scene[];
  readonly #listening = new AbortController();
  #view?: View;
  #old?: View;
  #from: Cast = { dots: [], boxes: [] };
  #seen: Cast = { dots: [], boxes: [] };
  #since = 0;
  #last = performance.now();
  #loop = 0;
  #mouse?: MouseEvent;

  /** `room` is the part of the stage beside the text. Of all `scenes`, some go on in the background. */
  constructor(canvas: HTMLCanvasElement, glass: HTMLCanvasElement, room: HTMLElement, scenes: Scene[]) {
    this.#canvas = canvas;
    this.#glass = glass;
    this.#room = room;
    this.#background = scenes.filter((scene) => scene.keep);
    this.#pen = new Pen(canvas.getContext('2d')!);
    this.#style = getComputedStyle(canvas); // stays up to date by itself
    for (const scene of scenes) scene.load?.(glass);

    const { signal } = this.#listening;
    canvas.addEventListener('pointermove', (e) => { this.#mouse = e.pointerType === 'mouse' ? e : undefined; }, { signal });
    canvas.addEventListener('pointerleave', () => { this.#mouse = undefined; }, { signal });
    canvas.addEventListener('click', (e) => {
      if (this.#view && this.#since >= TRAVEL) this.#view.scene.spot?.(...this.#local(e))?.press();
    }, { signal });
    this.#loop = requestAnimationFrame(this.#frame);
  }

  show(scene: Scene) {
    if (scene === this.#view?.scene) return;
    this.#old = this.#view;
    this.#from = this.#seen;
    this.#view = this.#place(scene);
    this.#since = 0;
    scene.start();
    if (this.speed) return;
    // While paused nobody can watch it happen, so the scene is shown some seconds in
    this.#since = TRAVEL;
    if (!scene.keep) for (let t = 0; t < 6; t += 1 / 30) scene.tick(1 / 30);
  }

  resize() {
    const { clientWidth: w, clientHeight: h } = this.#canvas;
    for (const canvas of [this.#canvas, this.#glass]) {
      canvas.width = w * this.#dense;
      canvas.height = h * this.#dense;
    }
    if (this.#view) this.#view = this.#place(this.#view.scene);
    this.#old = undefined; // it was placed for the old size
    if (this.#seen.boxes.length) this.#since = TRAVEL;
  }

  end() {
    cancelAnimationFrame(this.#loop);
    this.#listening.abort();
  }

  /** Canvas pixels per screen pixel */
  get #dense() { return Math.min(devicePixelRatio, this.#canvas.clientWidth < 700 ? 3 : 2); }

  #place(scene: Scene): View {
    const { offsetLeft: x, offsetTop: y, offsetWidth: w, offsetHeight: h } = this.#room;
    scene.fill?.(this.#canvas.clientWidth, this.#canvas.clientHeight, { x, y, w, h });
    for (; scene.warm > 0; scene.warm -= 1 / 30) scene.tick(1 / 30);
    if (scene.fill) return { scene, scale: 1, x: 0, y: 0 };
    const scale = Math.min(w / scene.w, h / scene.h);
    return { scene, scale, x: x + (w - scene.w * scale) / 2, y: y + (h - scene.h * scale) / 2 };
  }

  #local(e: MouseEvent): Point {
    const box = this.#canvas.getBoundingClientRect(), { scale, x, y } = this.#view!;
    return [(e.clientX - box.left - x) / scale, (e.clientY - box.top - y) / scale];
  }

  // ponytail: draws every frame, even while paused; skip frames without changes if battery use matters
  #frame = (time: number) => {
    this.#loop = requestAnimationFrame(this.#frame);
    const t = clamp((time - this.#last) / 1000, 0, 0.05);
    this.#last = time;
    if (!this.#view) return;
    const { scene } = this.#view;
    this.#since += t * (this.calm ? TRAVEL / FADE : 1);
    scene.mouse = this.#mouse && this.#local(this.#mouse);
    // A new scene starts once its dots have arrived, so they never chase a moving target
    if (this.#since >= TRAVEL && this.speed) scene.tick(t * this.speed);
    if (this.speed) for (const other of this.#background) if (other !== scene && other.dots.length) other.tick(t * this.speed);
    for (const name of INKS) this.#pen.ink[name] = this.#style.getPropertyValue(`--${name}`);
    this.#draw(clamp(this.#since / TRAVEL));
  };

  #on({ scale, x, y }: Omit<View, 'scene'>, alpha: number) {
    const { c } = this.#pen, dense = this.#dense;
    c.setTransform(dense * scale, 0, 0, dense * scale, dense * x, dense * y);
    c.globalAlpha = clamp(alpha); // a value above 1 would be ignored
    this.#pen.scale = scale;
  }

  /** `k` goes from 0 to 1 while the scene changes, and stays at 1 */
  #draw(k: number) {
    const pen = this.#pen, { c } = pen, view = this.#view!, { scene, x, y, scale } = view, screen = { x: 0, y: 0, scale: 1 };
    const { clientWidth: w, clientHeight: h } = this.#canvas;
    this.#on(screen, 1);
    c.clearRect(0, 0, w, h);

    const now: Cast = {
      dots: scene.dots.map((d) => ({ ...d, x: x + d.x * scale, y: y + d.y * scale, r: d.r * scale })),
      boxes: scene.boxes.map((b) => ({ ...b, x: x + b.x * scale, y: y + b.y * scale, w: b.w * scale, h: b.h * scale, r: b.r * scale })),
    };
    this.#seen = k < 1 ? { dots: this.#travel(this.#from.dots, now.dots, k), boxes: this.#travel(this.#from.boxes, now.boxes, k) } : now;

    // Many dots at once, on a canvas of their own above this one
    const leaving = k < 0.4 && this.#old?.scene.paint ? this.#old.scene : undefined;
    const painted = leaving ?? (scene.paint && k > 0.4 ? scene : undefined);
    painted?.paint!(pen.ink);
    this.#glass.style.opacity = String(leaving ? 1 - k / 0.4 : painted ? (k - 0.4) / 0.6 : 0);

    for (const box of this.#seen.boxes) this.#box(box);
    if (k < 0.3 && this.#old) {
      this.#on(this.#old, 1 - k / 0.3);
      this.#old.scene.under?.(pen);
      this.#old.scene.over?.(pen);
    }
    if (k > 0.4) {
      c.save();
      if (k < 1 && !this.calm) { // tracks are laid from left to right
        this.#on(screen, 1);
        c.beginPath();
        c.rect(0, 0, w * ease((k - 0.4) / 0.6), h);
        c.clip();
      }
      this.#on(view, this.calm ? k : 1);
      scene.under?.(pen);
      c.restore();
    }
    this.#on(screen, 1);
    for (const dot of this.#seen.dots) this.#dot(dot);
    if (k <= 0.7) return;
    this.#on(view, (k - 0.7) / 0.3);
    scene.over?.(pen);
    this.#ring(scene, scale);
  }

  /** Around whatever the mouse could press */
  #ring(scene: Scene, scale: number) {
    const spot = scene.mouse && scene.spot?.(...scene.mouse), { c, ink } = this.#pen;
    this.#canvas.style.cursor = spot ? 'pointer' : '';
    if (!spot) return;
    c.strokeStyle = ink.go;
    c.lineWidth = 2.5 / scale;
    c.beginPath();
    c.roundRect(spot.x - spot.w / 2, spot.y - spot.h / 2, spot.w, spot.h, spot.r);
    c.stroke();
    const y = spot.y - spot.h / 2 - 12 / scale, style = { size: 15 / scale, align: 'center', color: ink.ink } as const;
    this.#pen.text(spot.label, 0, -1e4, style); // off the canvas, to set the font for measuring
    const wide = c.measureText(spot.label).width + 14 / scale;
    c.fillStyle = ink.bg; // a plate, because the verb can lie on a track
    c.beginPath();
    c.roundRect(spot.x - wide / 2, y - 16 / scale, wide, 22 / scale, 6 / scale);
    c.fill();
    this.#pen.text(spot.label, spot.x, y, style);
  }

  /** Everything on its way from one scene to the next. If there are more now, they split off from the old ones; if there are fewer, they join. */
  #travel<T extends Dot | Box>(from: T[], to: T[], k: number): T[] {
    if (!from.length || !to.length || this.calm) {
      return [...from.map((f) => ({ ...f, a: (f.a ?? 1) * (1 - k) })), ...to.map((t) => ({ ...t, a: (t.a ?? 1) * k }))];
    }
    const n = Math.max(from.length, to.length);
    return Array.from({ length: n }, (_, i) => {
      const a = from[i % from.length], b = to[i % to.length], box = 'w' in a && 'w' in b;
      const late = box ? 0 : 0.35 * (i / n); // boxes move together, dots leave one after another
      const p = ease(clamp((k - late) / 0.65)), lift = box ? 0 : Math.sin(p * Math.PI) * 0.14; // dots fly in an arc
      return {
        ...(p < 0.5 ? a : b),
        x: mix(a.x, b.x, p) + (b.y - a.y) * lift,
        y: mix(a.y, b.y, p) - (b.x - a.x) * lift,
        r: mix(a.r, b.r, p),
        a: mix(a.a ?? 1, b.a ?? 1, p),
        ...(box && { w: mix(a.w, b.w, p), h: mix(a.h, b.h, p) }),
      };
    });
  }

  #box({ x, y, w, h, r, a = 1, line }: Box) {
    const { c, ink } = this.#pen;
    if (w <= 0 || h <= 0) return;
    c.globalAlpha = clamp(a);
    c.beginPath();
    c.roundRect(x - w / 2, y - h / 2, w, h, r);
    if (!line) {
      c.fillStyle = ink.box;
      c.fill();
      return;
    }
    c.setLineDash([5, 6]);
    c.lineWidth = 1.5;
    c.strokeStyle = ink[line];
    c.stroke();
    c.setLineDash([]);
  }

  #dot({ x, y, r, bad, a = 1 }: Dot) {
    const { c, ink } = this.#pen;
    if (a <= 0 || r <= 0) return;
    c.globalAlpha = clamp(a);
    // A failed dot gets an edge and a cross, so it stands out on a track in both themes and without seeing its colour
    for (const [color, size] of bad ? [[ink.bg, r * 1.3], [ink.bad, r]] as const : [[ink.dot, r]] as const) {
      c.fillStyle = color;
      c.beginPath();
      c.arc(x, y, size, 0, 7);
      c.fill();
    }
    if (bad) this.#pen.cross(x, y, r * 0.4, ink.bg);
  }
}
