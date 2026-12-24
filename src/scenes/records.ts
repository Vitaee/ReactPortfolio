import { Scene, clamp, ease, mix, over, type Act, type Box, type Ink, type Pen, type Room, type Script, type Time } from '../stage.ts';

/** A day of usage records: 245,000 dots, one for each subscriber, cut into files of one hour or of 20 minutes.
 *  Too many for a 2D canvas, so the graphics card moves them. */

export const SUBSCRIBERS = 245_000;
export const FILES = 72, HOURS = 24;
const DAY = 12; // seconds
const BACK = 1.6;
const FLIGHT = 0.075; // of a day
const BROKEN = 12; // the hour whose file gets corrupted

/** A made-up day, quiet at night and busy in the evening, that adds up to exactly 245,000 */
export const SIZES = (() => {
  const busy = Array.from({ length: FILES }, (_, f) => {
    const hour = (f + 0.5) / 3, hill = (at: number, wide: number) => Math.exp(-(((hour - at) / wide) ** 2));
    return 0.22 + 0.8 * hill(12, 4.4) + hill(19.6, 2.7);
  });
  const all = busy.reduce((a, b) => a + b);
  let sum = 0, last = 0;
  return busy.map((n) => { sum += n; const end = Math.round((SUBSCRIBERS * sum) / all), size = end - last; last = end; return size; });
})();
const HOURLY = Array.from({ length: HOURS }, (_, h) => SIZES[3 * h] + SIZES[3 * h + 1] + SIZES[3 * h + 2]);
/** Both ways to cut the day: how many files, how many of the small ones fit into one, and what is in each */
const CUTS = [{ files: HOURS, wide: 3, sizes: HOURLY }, { files: FILES, wide: 1, sizes: SIZES }];

/** For each dot: when it is recorded, its line in the small file, and where it stands before that, like towns on a map at night */
function crowd() {
  const towns = Array.from({ length: 90 }, () => ({ x: 0.03 + Math.random() * 0.94, y: 0.05 + Math.random() * 0.9, size: Math.random() ** 6 + 0.01 }));
  const homes = towns.flatMap((town) => Array<typeof town>(Math.ceil(town.size * 200)).fill(town)); // a random home is more often in a large town
  const data = new Float32Array(SUBSCRIBERS * 4);
  let i = 0;
  SIZES.forEach((size, file) => {
    for (let n = 0; n < size; n++) {
      const town = homes[Math.floor(Math.random() * homes.length)];
      const spread = Math.sqrt(town.size) * 0.042 + (Math.random() < 0.15 ? 0.09 : 0); // some live outside the towns
      let x, y;
      do {
        const far = -Math.log(1 - Math.random()) * spread, angle = Math.random() * 7;
        x = town.x + Math.cos(angle) * far;
        y = town.y + Math.sin(angle) * far * 1.6;
      } while (x < 0 || x > 1 || y < 0 || y > 1);
      data[i++] = (file + (n + Math.random()) / size) / FILES;
      data[i++] = n;
      data[i++] = x;
      data[i++] = y;
    }
  });
  return data;
}

const VERTEX = `#version 300 es
in vec4 dot_;
uniform vec4 crowd, line;
uniform vec4 files;
uniform vec2 view;
uniform float now, cut, broken, starts[${HOURS}];
out float a, bad;
void main() {
  float k = clamp((now - dot_.x) / ${FLIGHT}, 0., 1.), file = min(floor(dot_.x * ${FILES}.), ${FILES - 1}.), hour = floor(file / 3.);
  float n = float(gl_VertexID) - starts[int(hour)];
  bad = hour == ${BROKEN}. ? broken : 0.;
  vec2 large = vec2(hour * 3. * files.z + mod(n, line.x), floor(n / line.x) * line.y);
  large = mix(large, vec2((hour * 3. + fract(dot_.z * 971.) * 2.82) * files.z, fract(dot_.w * 877.) * files.w), bad); // no line is where it was
  vec2 small = vec2(file * files.z + mod(dot_.y, line.z), floor(dot_.y / line.z) * line.w);
  vec2 there = floor(files.xy + mix(large, small, cut) * vec2(1., -1.)) + vec2(.5, -.5);
  vec2 here = floor(crowd.xy + dot_.zw * crowd.zw) + .5;
  vec2 p = vec2(mix(here.x, there.x, smoothstep(0., 1., k)), mix(here.y, there.y, k * k));
  gl_Position = vec4(p.x / view.x * 2. - 1., 1. - p.y / view.y * 2., 0., 1.);
  gl_PointSize = 1.;
  a = mix(clamp(crowd.z * crowd.w / ${SUBSCRIBERS}. * .28, .22, .9), .9, k); // fainter where there are more dots than pixels
}`;
const FRAGMENT = `#version 300 es
precision mediump float;
uniform vec3 color, wrong;
in float a, bad;
out vec4 c;
void main() { c = vec4(mix(color, wrong, bad), 1.) * a; }`;

export class Records extends Scene {
  acts: Act[] = [
    { name: 'One-hour files', play: () => this.#day(0) },
    { name: '20-minute files', play: () => this.#day(1) },
  ];
  time: Time = {
    x: 0, y: 0, w: 1, name: 'Time of the day', at: () => clamp(this.now),
    read: () => `${this.#clock(clamp(this.now))}: ${this.recorded.toLocaleString('en-US')} records in ${this.done} files`,
    seek: (at) => { this.now = at < 1 ? at : 1 + FLIGHT; this.#sought = true; this.play(this.act); this.tick(0); },
  };
  now = 0; // from 0 to 1 over the day, and a little more until the last dot has landed
  cut = 0; // from 0, files of one hour, to 1, files of 20 minutes
  #sought = false;
  #room: Room = { x: 0, y: 0, w: 1, h: 1 };
  #files = { floor: 0, pitch: 1, h: 1 };
  #gl?: WebGL2RenderingContext | null;
  #at: (name: string) => WebGLUniformLocation | null = () => null;

  fill(_w: number, _h: number, room: Room) {
    this.#room = room;
    const { x, y, w, h } = room, floor = y + h - 52;
    this.#files = { floor, pitch: w / FILES, h: h * 0.32 };
    Object.assign(this.time, { x, y: floor + 18, w });
    this.#show();
  }

  get #way() { return CUTS[this.cut < 0.5 ? 0 : 1]; }
  /** The part of the day that has landed. The dots on their way don't count yet. */
  get #landed() { return clamp(this.now - FLIGHT); }
  get done() { return Math.floor(this.#landed * this.#way.files + 1e-9); }
  get recorded() {
    const filled = this.#landed * FILES, file = Math.floor(filled);
    return Math.round(SIZES.slice(0, file).reduce((a, b) => a + b, 0) + (SIZES[file] ?? 0) * (filled - file));
  }
  /** From 0 to 1, right after the file of that hour is full */
  get broken() { return clamp((this.#landed - (BROKEN + 1) / HOURS) / 0.03) * (1 - this.cut); }

  start() {
    this.now = this.cut = 0;
    this.#show();
    super.start();
  }

  *#day(cut: number): Script {
    const lost = HOURLY[BROKEN].toLocaleString('en-US');
    if (cut && this.cut !== cut) { // the same day, cut again
      const from = this.cut;
      this.say('The same day, now in files of 20 minutes.');
      yield* over(1.4, (k) => { this.cut = mix(from, cut, ease(k)); });
      if (this.now > 1) yield* over(1); // to look at it, because the day is over
    } else {
      this.say(cut ? 'Every 20 minutes a file is closed.' : 'Every dot is a record from one subscriber. A file is closed every hour.');
      if (this.now && !this.#sought) { // the next day: everyone goes back
        const from = this.now;
        yield* over(BACK, (k) => { this.now = from * (1 - ease(k)); });
      }
      this.cut = cut;
    }
    this.#sought = false;
    while (this.now < 1 + FLIGHT) {
      if (this.broken) this.say(`One file got corrupted, with ${lost} records in it.`);
      const t: number = yield;
      if (!this.time.held) this.now = Math.min(this.now + t / DAY, 1 + FLIGHT);
    }
    this.say(cut ? `All ${FILES} short files arrived whole.` : 'Long files got corrupted, so the day is cut into shorter ones.');
    this.result(`${Math.round(this.broken)} of ${this.done} broken`);
  }

  tick(t: number) { super.tick(t); this.#show(); }

  #show() {
    const { x } = this.#room, { floor, pitch, h } = this.#files;
    this.boxes = CUTS.flatMap(({ files, wide }, i): Box[] => {
      const a = i ? this.cut : 1 - this.cut, w = pitch * (wide - 0.18);
      return a ? Array.from({ length: files }, (_, f) => ({ x: x + pitch * wide * f + w / 2, y: floor - h / 2, w, h, r: Math.min(pitch * 0.25, 4), a })) : [];
    });
  }

  paint(ink: Ink) {
    const gl = this.#gl, at = this.#at, { x, y, w } = this.#room, { floor, pitch, h: high } = this.#files;
    if (!gl) return;
    const glass = gl.canvas as HTMLCanvasElement, dense = glass.width / glass.clientWidth;
    const lines = CUTS.flatMap(({ wide, sizes }) => {
      const columns = Math.max(1, Math.floor(pitch * (wide - 0.18) * dense)), line = (high * dense * columns) / Math.max(...sizes);
      return [columns, line >= 1 ? Math.floor(line) : line]; // the height of a line, in whole pixels if there is room
    });
    const colour = (value: string) => (value.match(/[\d.]+/g) ?? ['255', '255', '255']).map((n) => +n / 255);
    gl.viewport(0, 0, glass.width, glass.height);
    gl.clear(gl.COLOR_BUFFER_BIT);
    gl.uniform2f(at('view'), glass.width, glass.height);
    gl.uniform4f(at('files'), x * dense, Math.round(floor * dense), pitch * dense, high * dense);
    gl.uniform4f(at('crowd'), x * dense, (y + 48) * dense, w * dense, (floor - high - y - 100) * dense);
    gl.uniform4f(at('line'), lines[0], lines[1], lines[2], lines[3]);
    gl.uniform1f(at('now'), this.now);
    gl.uniform1f(at('cut'), this.cut);
    gl.uniform1f(at('broken'), this.broken);
    gl.uniform3fv(at('color'), colour(ink.dot).slice(0, 3));
    gl.uniform3fv(at('wrong'), colour(ink.bad).slice(0, 3));
    gl.drawArrays(gl.POINTS, 0, SUBSCRIBERS);
  }

  load(glass: HTMLCanvasElement) {
    const gl = this.#gl = glass.getContext('webgl2', { antialias: false });
    if (!gl) return;
    const program = gl.createProgram();
    for (const [type, source] of [[gl.VERTEX_SHADER, VERTEX], [gl.FRAGMENT_SHADER, FRAGMENT]] as const) {
      const shader = gl.createShader(type)!;
      gl.shaderSource(shader, source);
      gl.compileShader(shader);
      gl.attachShader(program, shader);
    }
    gl.linkProgram(program);
    gl.useProgram(program);
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
    gl.bufferData(gl.ARRAY_BUFFER, crowd(), gl.STATIC_DRAW);
    const dot = gl.getAttribLocation(program, 'dot_');
    gl.enableVertexAttribArray(dot);
    gl.vertexAttribPointer(dot, 4, gl.FLOAT, false, 0, 0);
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    this.#at = (name) => gl.getUniformLocation(program, name);
    let sum = 0;
    gl.uniform1fv(this.#at('starts'), HOURLY.map((size) => (sum += size) - size)); // the first dot of each hour
  }

  #clock(part: number) { return `${String(Math.floor(part * 24)).padStart(2, '0')}:${String(Math.floor(part * 1440 + 0.01) % 60).padStart(2, '0')}`; }

  over(pen: Pen) {
    const { x, y, w } = this.#room, { floor, pitch, h } = this.#files, { files, wide, sizes } = this.#way, filled = this.#landed * files;
    const left = (f: number) => x + pitch * wide * f, size = pitch * (wide - 0.18);
    if (this.#gl === null) sizes.forEach((n, f) => { // no graphics card to use: plain bars
      const bar = clamp(filled - f) * (n / Math.max(...sizes)) * h;
      pen.c.fillStyle = f === BROKEN && this.broken ? pen.ink.bad : pen.ink.dot;
      pen.c.fillRect(left(f), floor - bar, size, bar);
    });
    pen.count(this.recorded, 'records', x, y + 28);
    pen.count(this.done, 'files', x + w, y + 28, { align: 'right' });
    for (const part of [0, 0.25, 0.5, 0.75, 1]) {
      pen.text(this.#clock(part), x + w * part, floor + 46, { size: 14, align: part === 1 ? 'right' : part ? 'center' : 'left' });
    }
    if (this.broken) pen.cross(left(BROKEN) + size / 2, floor - h - 16, 7);
    const [mx, my] = this.mouse ?? [-1, 0], under = my > floor - h && my < floor ? Math.floor((mx - x) / (pitch * wide)) : -1;
    if (under >= 0 && under < files) { // what is in the file under the mouse
      const first = under < files / 2, n = Math.round(sizes[under] * clamp(filled - under)).toLocaleString('en-US');
      pen.track([[left(under) + 2, floor + 5], [left(under) + size - 2, floor + 5]], 3, pen.ink.go);
      pen.text(`${this.#clock(under / files)} to ${this.#clock((under + 1) / files)}: ${n} records`, first ? left(under) : left(under) + size, floor - h - 34, { align: first ? 'left' : 'right', color: pen.ink.ink });
    }
  }
}
