import { Scene, clamp, ease, type Ink, type Pen, type Room } from '../stage.ts';

/** A day of usage records: 245,000 dots, one for each subscriber, cut into files of 20 minutes.
 *  Too many for a 2D canvas, so the graphics card moves them. */

export const SUBSCRIBERS = 245_000;
export const FILES = 72;
const DAY = 13; // seconds
const REST = 6;
const BACK = 1.8;
const FLIGHT = 0.075; // of a day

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
const LARGEST = Math.max(...SIZES);

/** For each dot: when it is recorded, its line in the file, and where it stands before that, like towns on a map at night */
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
uniform vec4 crowd;
uniform vec3 files;
uniform vec2 view, line;
uniform float now;
out float a;
void main() {
  float k = clamp((now - dot_.x) / ${FLIGHT}, 0., 1.), file = min(floor(dot_.x * ${FILES}.), ${FILES - 1}.);
  vec2 there = vec2(floor(files.x + file * files.z) + mod(dot_.y, line.x), files.y - 1. - floor(dot_.y / line.x) * line.y) + .5;
  vec2 here = floor(crowd.xy + dot_.zw * crowd.zw) + .5;
  vec2 p = vec2(mix(here.x, there.x, smoothstep(0., 1., k)), mix(here.y, there.y, k * k));
  gl_Position = vec4(p.x / view.x * 2. - 1., 1. - p.y / view.y * 2., 0., 1.);
  gl_PointSize = 1.;
  a = mix(clamp(crowd.z * crowd.w / ${SUBSCRIBERS}. * .28, .22, .9), .9, k); // fainter where there are more dots than pixels
}`;
const FRAGMENT = `#version 300 es
precision mediump float;
uniform vec3 color;
in float a;
out vec4 c;
void main() { c = vec4(color, 1.) * a; }`;

export class Records extends Scene {
  now = 0; // from 0 to 1 over the day, and a little more until the last dot has landed
  #rest = 0;
  #back = 0;
  #room: Room = { x: 0, y: 0, w: 1, h: 1 };
  #files = { floor: 0, pitch: 1, h: 1 };
  #gl?: WebGL2RenderingContext | null;
  #at: (name: string) => WebGLUniformLocation | null = () => null;

  fill(_w: number, _h: number, room: Room) {
    this.#room = room;
    const { x, y, w, h } = room, floor = y + h - 28, pitch = w / FILES, high = h * 0.34;
    this.#files = { floor, pitch, h: high };
    this.boxes = SIZES.map((_, f) => ({ x: x + pitch * (f + 0.41), y: floor - high / 2, w: pitch * 0.82, h: high, r: Math.min(pitch * 0.25, 4) }));
  }

  /** Full files, and how full the next one is. The dots on their way don't count yet. */
  get filled() { return clamp(this.now - FLIGHT) * FILES; }
  get recorded() {
    const file = Math.floor(this.filled);
    return Math.round(SIZES.slice(0, file).reduce((a, b) => a + b, 0) + (SIZES[file] ?? 0) * (this.filled - file));
  }

  start() {
    this.now = this.#rest = this.#back = 0;
    this.say('Every dot is a record from one subscriber. The day itself is made up.');
  }

  tick(t: number) {
    if (this.#back) { // the next day: everyone goes back
      this.#back = Math.max(0, this.#back - t);
      this.now = (1 + FLIGHT) * ease(this.#back / BACK);
      if (!this.#back) this.start();
    } else if (this.now < 1 + FLIGHT) {
      this.now += t / DAY;
      if (this.filled >= FILES) this.say('The day is 72 files now, one for every 20 minutes.');
    } else if ((this.#rest += t) > REST) this.#back = BACK;
  }

  paint(ink: Ink) {
    const gl = this.#gl, at = this.#at, { x, y, w, h } = this.#room, { floor, pitch, h: high } = this.#files;
    if (!gl) return;
    const glass = gl.canvas as HTMLCanvasElement, dense = glass.width / glass.clientWidth, columns = Math.max(1, Math.floor(pitch * 0.82 * dense));
    const room = (high * dense * columns) / LARGEST; // height of a line, in whole pixels if there is room
    gl.viewport(0, 0, glass.width, glass.height);
    gl.clear(gl.COLOR_BUFFER_BIT);
    gl.uniform2f(at('view'), glass.width, glass.height);
    gl.uniform3f(at('files'), x * dense, Math.round(floor * dense), pitch * dense);
    gl.uniform4f(at('crowd'), x * dense, (y + 48) * dense, w * dense, (h * 0.96 - high - 100) * dense);
    gl.uniform2f(at('line'), columns, room >= 1 ? Math.floor(room) : room);
    gl.uniform1f(at('now'), this.now);
    const [r, g, b] = (ink.dot.match(/[\d.]+/g) ?? ['255', '255', '255']).map((n) => +n / 255);
    gl.uniform3f(at('color'), r, g, b);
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
  }

  over(pen: Pen) {
    const { x, y, w } = this.#room, { floor, pitch, h } = this.#files, { filled } = this, middle = (f: number) => x + pitch * (f + 0.41);
    if (this.#gl === null) SIZES.forEach((size, f) => { // no graphics card to use: plain bars
      if (filled > f) pen.track([[middle(f), floor - clamp(filled - f) * (size / LARGEST) * h], [middle(f), floor]], pitch * 0.7, pen.ink.dot);
    });
    pen.count(this.recorded, 'records', x, y + 28);
    pen.count(Math.floor(filled), 'files', x + w, y + 28, { align: 'right' });
    const clock = (part: number) => `${String(Math.floor(part * 24)).padStart(2, '0')}:${String(Math.round(part * 1440) % 60).padStart(2, '0')}`;
    for (const part of [0, 0.25, 0.5, 0.75, 1]) {
      pen.text(clock(part), x + w * part, floor + 24, { size: 14, align: part === 1 ? 'right' : part ? 'center' : 'left' });
    }
    // The file under the mouse
    const [mx, my] = this.mouse ?? [-1, 0], file = Math.floor((mx - x) / pitch);
    if (file < 0 || file >= FILES || my < floor - h || my > floor) return;
    const left = file < FILES / 2, count = Math.round(SIZES[file] * clamp(filled - file)).toLocaleString('en-US');
    pen.track([[middle(file) - pitch * 0.3, floor + 5], [middle(file) + pitch * 0.3, floor + 5]], 3, pen.ink.go);
    pen.text(`${clock(file / FILES)} to ${clock((file + 1) / FILES)}: ${count} records`, x + pitch * (left ? file : file + 1), floor - h - 12, { align: left ? 'left' : 'right', color: pen.ink.ink });
  }
}
