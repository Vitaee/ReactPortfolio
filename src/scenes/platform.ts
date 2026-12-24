import { Route, Scene, clamp, ease, over, settle, until, type Act, type Box, type Pen, type Point, type Room, type Script, type Spot } from '../stage.ts';

/** The opening: requests arrive, servers work on them, and stopping a server never loses one */

const RUNNING = 6; // servers in normal traffic; the other places fill up when a queue forms
const ROWS = 3;
const COLUMNS = 3;
const SOCKETS = 4; // requests one server works on at once

type Server = { x: number; y: number; state: 'on' | 'off' | 'spare' | 'leaving'; since: number; to: Route[]; out: Route[] };
type Request = { leg: 'queue' | 'to' | 'work' | 'out' | 'back'; s: number; wait: number; server: number; socket: number; from: Point };

export class Platform extends Scene {
  warm = 9;
  keep = true;
  again = false;
  acts: Act[] = [
    { name: 'Stop a server', play: () => this.#fail() },
    { name: 'Send more traffic', play: () => this.#spike() },
  ];
  arrived = 0;
  served = 0;
  stopped = 0; // by the visitor
  servers: Server[] = [];
  requests: Request[] = [];
  backlog = 0; // arrived, but the queue on the screen is full
  /** The one with the ring, so that the eye can follow a single request all the way */
  followed?: Request;
  #waiting = 0;
  #u = 8; // everything is sized in dot radii
  #speed = 1; // of the dots, in pixels per second
  #entry = new Route([[0, 0], [1, 0]]);
  #tracks: Point[][] = [];
  #next = 0;
  #burst = 0;
  #pressure = 0;
  #quiet = 0;

  get running() { return this.servers.filter((s) => s.state === 'on').length; }
  /** Counted, not claimed: whatever arrived and is neither served nor still here */
  get lost() { return this.arrived - this.served - this.requests.length - this.backlog; }

  fill(w: number, _h: number, room: Room) {
    const wide = room.x > w * 0.2; // there is text beside it
    const u = this.#u = clamp(Math.min(w / (wide ? 165 : 76), room.h / 66), 3, wide ? 10 : 8);
    const gate = wide ? room.x + room.w * 0.12 : 5 * u;
    const top = room.y + this.#size * 0.9 + 13 * u, bottom = room.y + room.h - 8.2 * u;
    const row = (r: number) => top + (r * (bottom - top)) / (ROWS - 1);
    const enter = row(wide ? ROWS - 1 : 1); // below the text, or through the middle
    this.#entry = new Route([[-3 * u, enter], [gate, enter]]);

    const first = gate + (wide ? 15 : 12.4) * u, last = room.x + room.w - 7.2 * u, step = (last - first) / (COLUMNS - 1);
    this.#speed = Math.max(34 * u, (last - gate) / 1.8); // seconds to the farthest server, so six are enough on any screen
    this.servers = Array.from({ length: ROWS * COLUMNS }, (_, i) => {
      const x = first + step * (i % COLUMNS), y = row(Math.floor(i / COLUMNS)), old = this.servers[i];
      const start: Point[] = y === enter ? [[gate, enter]] : [[gate, enter], [gate, y]];
      const sockets = [[-1, -1], [1, -1], [-1, 1], [1, 1]].map(([dx, dy]): Point => [x + dx * 3.5 * u, y + dy * 4.4 * u]);
      return {
        x, y,
        state: old?.state ?? (i % COLUMNS === 1 ? 'spare' : 'on'), // the middle column waits
        since: old?.since ?? 9,
        to: sockets.map((s) => new Route([...start, [s[0], y], s], 1.8 * u)),
        out: sockets.map((s) => new Route([s, [s[0], y], [w + 3 * u, y]], 1.8 * u)),
      };
    });
    this.#tracks = [
      [[-3 * u, enter], [gate, enter]],
      [[gate, bottom], [gate, top]],
      ...Array.from({ length: ROWS }, (_, r): Point[] => [[gate, row(r)], [w + 3 * u, row(r)]]),
    ];
    this.#show();
  }

  /** Once the story has been told, the scene only runs when it comes back, as at the end of the page */
  start() { if (!this.acts.every((act) => act.result)) super.start(); }

  *#fail(): Script {
    if (this.alone) {
      this.say('Every dot is a request. Follow the one with the ring.');
      this.followed = this.requests.find((q) => q.leg === 'queue' && q.s < this.#entry.length * 0.6); // already on its way, so nobody waits for it
      yield* until(() => this.followed?.leg === 'work');
      yield* over(0.4);
    }
    const on = this.servers.map((_, i) => i).filter((i) => this.servers[i].state === 'on').sort((a, b) => this.#busy(b) - this.#busy(a));
    const i = on.find((n) => n === this.followed?.server && this.followed.leg !== 'out') ?? on[0];
    if (i === undefined) return;
    const moved = this.stop(i);
    yield* until(() => this.servers[i].state === 'on');
    this.result(`${moved} moved, ${this.lost} lost`);
  }

  *#spike(): Script {
    this.#burst = 3;
    this.say(`Four times the traffic now, for ${this.running} servers.`);
    let most = 0;
    yield* over(3, () => { most = Math.max(most, this.running); });
    yield* until(() => { most = Math.max(most, this.running); return this.#waiting < 2; });
    this.result(`${most} servers`);
  }

  /** Returns how many requests lost their server */
  stop(i: number) {
    const server = this.servers[i];
    if (server?.state !== 'on') return 0;
    Object.assign(server, { state: 'off', since: 0 });
    if (!this.alone) this.stopped++;
    const hit = this.requests.filter((q) => q.server === i && (q.leg === 'to' || q.leg === 'work'));
    for (const q of hit) Object.assign(q, { from: this.#at(q), leg: 'back', s: 0 });
    this.say(!this.running ? 'No server is left. Requests wait until a new one starts.'
      : !hit.length ? 'A server stopped. It had no requests at that moment.'
      : `A server stopped. ${hit.length === 1 ? 'Its request goes' : `Its ${hit.length} requests go`} to the others.`);
    return hit.length;
  }

  spot(x: number, y: number): Spot | undefined {
    const u = this.#u, size = { w: 14.4 * u, h: 16.4 * u, r: 2.6 * u };
    const i = this.servers.findIndex((s) => s.state === 'on' && Math.abs(s.x - x) < size.w / 2 && Math.abs(s.y - y) < size.h / 2);
    return i < 0 ? undefined : { x: this.servers[i].x, y: this.servers[i].y, ...size, label: 'Stop', press: () => this.stop(i) };
  }

  #busy(i: number) { return this.requests.filter((q) => q.server === i && (q.leg === 'to' || q.leg === 'work')).length; }

  tick(t: number) {
    super.tick(t);
    const u = this.#u, step = this.#speed * t, gap = 2.5 * u;

    this.#burst = Math.max(0, this.#burst - t);
    this.#next -= t * (this.#burst ? 24 : 6);
    while (this.#next < 0) { this.#next += 0.6 + Math.random() * 0.8; this.arrived++; this.backlog++; }
    const queue = this.requests.filter((q) => q.leg === 'queue');
    if (this.backlog && (queue[queue.length - 1]?.s ?? gap) >= gap) {
      const q: Request = { leg: 'queue', s: 0, wait: 0, server: -1, socket: 0, from: [0, 0] };
      this.requests.push(q);
      queue.push(q);
      this.backlog--;
      this.followed ??= q;
    }

    // Requests that lost their server go first, then the queue moves up
    for (const q of this.requests) if (q.leg === 'back' && (q.s += t / 0.6) >= 1) this.#give(q);
    let free = this.#entry.length, waiting = this.backlog;
    for (const q of queue) {
      const before = q.s;
      q.s = Math.min(q.s + step, free);
      if (q.s >= this.#entry.length && this.#give(q)) continue;
      if (q.s - before < step * 0.5) waiting++;
      free = q.s - gap;
    }

    for (const q of this.requests) {
      if (q.leg === 'to' && (q.s += step) >= this.servers[q.server].to[q.socket].length) q.leg = 'work';
      else if (q.leg === 'work' && (q.wait -= t) <= 0) Object.assign(q, { leg: 'out', s: 0 });
      else if (q.leg === 'out') q.s += step;
    }
    const left = this.requests.filter((q) => q.leg !== 'out' || q.s < this.servers[q.server].out[q.socket].length);
    this.served += this.requests.length - left.length;
    this.requests = left;
    if (this.followed && !left.includes(this.followed)) this.followed = undefined; // the next one to come in gets the ring

    this.#waiting = waiting;
    this.#heal(t);
    this.#show();
  }

  /** Hands a request to the server with the most room */
  #give(q: Request) {
    let best = -1, room = 0;
    this.servers.forEach((s, i) => {
      const free = s.state === 'on' && s.since > 0.5 ? SOCKETS - this.#busy(i) + Math.random() * 0.5 : 0;
      if (free >= 1 && free > room) { best = i; room = free; }
    });
    if (best < 0) return false;
    const taken = this.requests.filter((o) => o.server === best && (o.leg === 'to' || o.leg === 'work')).map((o) => o.socket);
    Object.assign(q, { leg: 'to', s: 0, server: best, socket: [0, 1, 2, 3].find((n) => !taken.includes(n)), wait: 0.8 + Math.random() * 1.3 });
    return true;
  }

  /** Replaces stopped servers, and adds or removes extra ones with the traffic */
  #heal(t: number) {
    this.servers.forEach((s, i) => {
      s.since += t;
      if (s.state === 'off' && s.since > 2.6) {
        Object.assign(s, { state: 'on', since: 0 });
        this.say('A new server took its place. No request was lost.');
      }
      if (s.state === 'leaving' && !this.#busy(i)) Object.assign(s, { state: 'spare', since: 0 });
    });
    this.#pressure = this.#waiting > 5 ? this.#pressure + t : 0;
    this.#quiet = this.#waiting ? 0 : this.#quiet + t;
    const spare = this.servers.find((s) => s.state === 'spare'), replacing = this.servers.some((s) => s.state === 'off');
    if (this.#pressure > 0.7 && spare) {
      Object.assign(spare, { state: 'on', since: 0 });
      this.#pressure = 0;
      if (!replacing) this.say('A queue is forming, so more servers start.'); // first there is time to read about the one that stopped
    }
    if (this.#quiet > 5 && this.running > RUNNING && !replacing) {
      this.servers.filter((s) => s.state === 'on').sort((a, b) => a.since - b.since)[0].state = 'leaving';
      this.#quiet = 3.5;
      this.say('Traffic is back to normal, so the extra servers stop.');
    }
  }

  #at(q: Request): Point {
    if (q.leg === 'queue') return this.#entry.at(q.s);
    if (q.leg === 'back') {
      const [x, y] = this.#entry.at(this.#entry.length), k = ease(clamp(q.s));
      return [q.from[0] + (x - q.from[0]) * k, q.from[1] + (y - q.from[1]) * k - Math.sin(k * Math.PI) * 9 * this.#u];
    }
    const { to, out } = this.servers[q.server];
    return q.leg === 'out' ? out[q.socket].at(q.s) : to[q.socket].at(q.leg === 'to' ? q.s : Infinity);
  }

  /** 0 when there is no server, 1 when it stands there */
  #there({ state, since }: Server) {
    return state === 'on' ? settle(clamp(since / 0.5)) : state === 'leaving' ? 1 : 1 - ease(clamp(since / 0.3));
  }
  /** Of the three numbers */
  get #size() { return clamp(3.6 * this.#u, 20, 32); }

  #show() {
    const u = this.#u;
    this.dots = this.requests.map((q) => { const [x, y] = this.#at(q); return { x, y, r: u, bad: q.leg === 'back' && q.s < 0.8 }; });
    this.boxes = this.servers.flatMap((s): Box[] => {
      const place = { x: s.x, y: s.y, w: 14.4 * u, h: 16.4 * u, r: 2.6 * u }, k = this.#there(s), hit = s.state === 'off' && s.since < 1.4;
      return [
        { ...place, line: hit ? 'bad' : 'soft', a: s.state === 'off' ? 1 : 0.45 * clamp(1 - k) },
        { ...place, w: place.w * k, h: place.h * k },
      ];
    });
  }

  under(pen: Pen) {
    const u = this.#u;
    for (const track of this.#tracks) pen.track(track, 2.9 * u);
    for (const s of this.servers) {
      const k = this.#there(s);
      if (k < 0.6) continue;
      for (const { points } of s.to) {
        const [x, y] = points[points.length - 1];
        pen.track([[x, s.y], [x, y]], 2.9 * u * k);
        pen.hole(x, y, 1.75 * u * k);
      }
    }
  }

  over(pen: Pen) {
    const u = this.#u, q = this.followed;
    for (const s of this.servers) if (s.state === 'off' && s.since < 1.4) pen.cross(s.x, s.y - 4.4 * u, 1.6 * u);
    if (q) pen.ring(...this.#at(q), 2 * u, q.leg === 'back' ? pen.ink.bad : pen.ink.go);
    // Three numbers above the three columns
    const size = this.#size, above = ({ x, y }: Server): Point => [x - 7.2 * u, y - 13 * u];
    pen.count(this.served, 'served', ...above(this.servers[0]), { size });
    pen.count(this.lost, 'lost', ...above(this.servers[1]), { size });
    pen.count(this.running, 'servers', ...above(this.servers[2]), { size });
  }
}
