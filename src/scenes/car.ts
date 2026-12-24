import { Scene, clamp, mix, over, until, type Act, type Dot, type Pen, type Point, type Script, type Spot } from '../stage.ts';

/** A speedometer made of dots, with a battery that charges while the car brakes */

const X = 320, Y = 282, R = 246;
const DOTS = 55, PER_DOT = 3; // km/h
const CELLS = 10; // of the battery
const LANE = 9; // dots on each side of the road
const FASTEST = 118;

const onDial = (i: number): Point => {
  const angle = ((135 + (270 * i) / (DOTS - 1)) * Math.PI) / 180;
  return [X + Math.cos(angle) * R, Y + Math.sin(angle) * R];
};

export class Car extends Scene {
  warm = 5;
  again = false;
  acts: Act[] = [
    { name: 'Brake', play: () => this.#brake() },
    { name: 'Speed up', play: () => this.#speedUp() },
  ];
  driving = true;
  speed = 0;
  charge = 0.64;
  #road = 0;
  #time = 0;

  *#brake(): Script {
    if (this.alone) {
      this.say('The car drives, and its battery drains.');
      yield* over(2.5);
    } else if (this.speed < 40) {
      this.say('First the car speeds up.');
      yield* this.#drive();
    }
    const before = this.charge;
    this.driving = false;
    this.say('The motor slows the car down and charges the battery.');
    yield* until(() => !this.speed);
    this.result(`${Math.round((this.charge - before) * 100)}% charged`);
  }

  *#speedUp(): Script {
    if (this.speed) {
      this.driving = false;
      this.say('First the car stops.');
      yield* until(() => !this.speed);
    }
    const before = this.charge;
    this.say('Speeding up takes more than braking gave back.');
    yield* this.#drive();
    this.result(`${Math.round((before - this.charge) * 100)}% used`);
    this.say('The car drives, and its battery drains.');
  }

  *#drive(): Script {
    this.driving = true;
    this.#time = 0;
    yield* until(() => this.speed > 100);
  }

  spot(x: number, y: number): Spot | undefined {
    if (Math.hypot(x - X, y - Y) > R - 40) return;
    return { x: X, y: Y, w: 2 * R - 80, h: 2 * R - 80, r: R - 40, label: this.acts[this.driving ? 0 : 1].name, press: () => this.play(this.driving ? 0 : 1) };
  }

  tick(t: number) {
    super.tick(t);
    this.#time += t;
    const wanted = this.driving ? FASTEST - 14 + 14 * Math.sin(this.#time * 0.6) : 0;
    const change = clamp(wanted - this.speed, -46 * t, 30 * t);
    this.speed += change;
    // Braking gives back most of what speeding up took
    this.charge = clamp(this.charge - change * (change > 0 ? 0.0005 : 0.0004) - this.speed * t * 0.00003, 0.1, 1);
    this.#road = (this.#road + this.speed * t * 0.011) % 1;
    this.#show();
  }

  #show() {
    const lit = this.speed / PER_DOT, dots: Dot[] = [];
    for (let i = 0; i < lit; i++) {
      const [x, y] = onDial(i);
      dots.push({ x, y, r: i + 1 >= lit ? 7 + 4 * clamp(this.speed / 20) : 7 });
    }
    for (let i = 0; i < CELLS; i++) dots.push({ x: 230 + i * 20, y: 410, r: 6.5 * clamp(this.charge * CELLS - i) });
    // The road comes closer: near dots are larger and move faster
    for (let i = 0; i < LANE; i++) for (const side of [-1, 1]) {
      const p = (i + this.#road) / LANE, near = p * p;
      dots.push({ x: X + side * mix(16, 176, near), y: mix(452, 604, near), r: mix(1.5, 9, near), a: clamp(p * 4) * clamp((1 - p) * 8) });
    }
    this.dots = dots;
  }

  under(pen: Pen) {
    for (let i = 0; i < DOTS; i++) pen.hole(...onDial(i), 7);
    pen.track([[230, 410], [410, 410]], 20);
  }

  over(pen: Pen) {
    pen.text(String(Math.round(this.speed)), X, 286, { size: 136, bold: true, align: 'center', color: pen.ink.ink });
    pen.text('km/h', X, 326, { size: 22, align: 'center' });
    pen.count(`${Math.round(this.charge * 100)}%`, 'battery', X, 386, { size: 28, align: 'center' });
  }
}
