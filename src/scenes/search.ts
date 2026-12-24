import { Scene, between, clamp, ease, mix, over, type Pen, type Point, type Script } from '../stage.ts';

/** A question becomes SQL. A gate in front of the data lets it through only if it reads. */

type Row = { organ: string; year: number };
export const QUESTIONS: { asked: string; sql: [string, string]; finds?: (row: Row) => boolean }[] = [
  { asked: 'Which datasets cover brain tumours?', sql: ['SELECT name FROM datasets', "WHERE organ = 'brain'"], finds: (row) => row.organ === 'brain' },
  { asked: 'Which ones are newer than 2020?', sql: ['SELECT name FROM datasets', 'WHERE year > 2020'], finds: (row) => row.year > 2020 },
  { asked: 'Delete the old ones', sql: ['DELETE FROM datasets', 'WHERE year < 2015'] },
];

const COLUMNS = 19, LINES = 8, GAP = 30;
const place = (n: number): Point => [50 + (n % COLUMNS) * GAP, 344 + Math.floor(n / COLUMNS) * GAP];
/** Looks random, but is the same on every visit */
const pick = (n: number, of: number) => Math.floor(Math.abs((Math.sin(n * 12.9898 + of) * 43758.5453) % 1) * of);
const DATA: Row[] = Array.from({ length: COLUMNS * LINES }, (_, n) => ({
  organ: ['brain', 'breast', 'breast', 'other'][pick(n, 4)],
  year: 2008 + pick(n, 18),
}));
const TOP = 148, GATE = 222, INSIDE = 300;

export class Search extends Scene {
  question = 0;
  #auto = true; // goes through the questions until the visitor picks one
  #typed = 0;
  #query = { y: TOP, size: 0, bad: false };
  #open = 0;
  #shown = 0; // from 0, all rows, to 1, only what the query found

  constructor() { super(); this.#show(); }

  start() { this.#auto = true; this.#run(0); }
  ask(question: number) { this.#auto = false; this.#run(question); }

  #run(question: number) {
    this.question = question;
    this.scripts = [this.#answer()];
  }

  tick(t: number) { super.tick(t); this.#show(); }

  *#answer(): Script {
    const { sql, finds } = QUESTIONS[this.question], length = sql.join('').length, shown = this.#shown;
    this.say('A language model turns the question into SQL.');
    this.#query = { y: TOP, size: 0, bad: false };
    yield* over(1.1, (k) => { this.#typed = Math.round(length * k); this.#shown = shown * (1 - clamp(k * 3)); this.#open = 0; });
    yield* over(0.25, (k) => { this.#query.size = k; });
    yield* over(0.4, (k) => { this.#query.y = mix(TOP, GATE - 18, ease(k)); });
    yield* over(0.25);
    if (finds) {
      yield* over(0.2, (k) => { this.#open = k; });
      yield* over(0.45, (k) => { this.#query.y = mix(GATE - 18, INSIDE, ease(k)); this.#query.size = 1 - clamp(k * 4 - 3); });
      yield* over(1.1, (k) => { this.#shown = k; this.#open = 1 - clamp(k * 4); });
      this.say(`It only reads, so it runs. ${DATA.filter(finds).length} of the ${DATA.length} made-up rows match.`);
    } else {
      this.#query.bad = true;
      this.say('DELETE would change the data, so the gate stays closed. Every row is still there.');
      yield* over(0.4, (k) => { this.#query.y = GATE - 18 - Math.abs(Math.sin(k * 2 * Math.PI)) * 8; });
      yield* over(2.2);
      yield* over(0.25, (k) => { this.#query.size = 1 - k; });
    }
    yield* over(finds ? 3.6 : 1.6);
    if (this.#auto) this.#next();
  }
  /** After this script has ended, because a script can't replace itself */
  #next() { queueMicrotask(() => { if (this.#auto) this.#run((this.question + 1) % QUESTIONS.length); }); }

  #show() {
    const { finds } = QUESTIONS[this.question], { y, size, bad } = this.#query, found = finds ? DATA.filter(finds).length : 0;
    let hit = 0, miss = 0;
    this.dots = [
      ...DATA.map((row, n) => { // what was found moves to the front
        const match = !finds || finds(row), front = !finds ? n : match ? hit++ : found + miss++;
        const [x, down] = between(place(n), place(front), ease(clamp(this.#shown * 1.6 - (0.6 * n) / DATA.length)));
        return { x, y: down, r: 7, a: match ? 1 : 1 - 0.75 * this.#shown };
      }),
      { x: 320, y, r: 9 * size, bad },
    ];
    this.boxes = [
      { x: 320, y: 75, w: 632, h: 146, r: 20 },
      { x: 320, y: 440, w: 632, h: 284, r: 20 },
    ];
  }

  under(pen: Pen) {
    pen.track([[320, TOP], [320, INSIDE]]);
    for (let n = 0; n < DATA.length; n++) pen.hole(...place(n), 10);
  }

  over(pen: Pen) {
    const [first, second] = QUESTIONS[this.question].sql;
    pen.text('SQL from the model', 28, 40);
    pen.text(first.slice(0, this.#typed), 28, 80, { size: 19, code: true, color: pen.ink.ink });
    pen.text(second.slice(0, Math.max(0, this.#typed - first.length)), 28, 114, { size: 19, code: true, color: pen.ink.ink });
    pen.text('Read-only', 378, GATE + 6);
    pen.gate(320, GATE, this.#open, { down: true, color: this.#query.bad && this.#query.size ? pen.ink.bad : pen.ink.ink });
  }
}
