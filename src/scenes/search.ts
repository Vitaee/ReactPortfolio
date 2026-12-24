import { Scene, between, clamp, ease, mix, over, type Act, type Pen, type Point, type Script } from '../stage.ts';

/** A question becomes SQL. A gate in front of the data lets it through only if it reads. */

type Row = { organ: string; year: number };
/** `key` is the part of the question that becomes `part` of the SQL */
type Question = { name: string; asked: string; key: string; sql: [string, string]; part: string; finds?: (row: Row) => boolean };
const QUESTIONS: Question[] = [
  {
    name: 'Brain tumour data', asked: 'Which datasets cover brain tumours?', key: 'brain tumours',
    sql: ['SELECT name FROM datasets', "WHERE organ = 'brain'"], part: "organ = 'brain'", finds: (row) => row.organ === 'brain',
  },
  {
    name: 'Data after 2020', asked: 'Which ones are newer than 2020?', key: 'newer than 2020',
    sql: ['SELECT name FROM datasets', 'WHERE year > 2020'], part: 'year > 2020', finds: (row) => row.year > 2020,
  },
  { name: 'Delete old data', asked: 'Delete the old ones', key: 'Delete', sql: ['DELETE FROM datasets', 'WHERE year < 2015'], part: 'DELETE' },
];

const COLUMNS = 19, LINES = 8, GAP = 30;
const place = (n: number): Point => [50 + (n % COLUMNS) * GAP, 366 + Math.floor(n / COLUMNS) * GAP];
/** Looks random, but is the same on every visit */
const pick = (n: number, of: number) => Math.floor(Math.abs((Math.sin(n * 12.9898 + of) * 43758.5453) % 1) * of);
const DATA: Row[] = Array.from({ length: COLUMNS * LINES }, (_, n) => ({
  organ: ['brain', 'breast', 'breast', 'other'][pick(n, 4)],
  year: 2008 + pick(n, 18),
}));
const LEFT = 28, ASKED = 44, SQL = [98, 132]; // the lines of text
const TOP = 164, GATE = 236, INSIDE = 316;

export class Search extends Scene {
  h = 604;
  acts: Act[] = QUESTIONS.map((question) => ({ name: question.name, play: () => this.#answer(question) }));
  question = QUESTIONS[0];
  #marked = 0; // the key of the question
  #typed = 0; // characters of the SQL
  #flown = 0; // the key, on its way into the SQL
  #query = { y: TOP, size: 0, bad: false };
  #open = 0;
  #lit = 0; // from 0, all rows, to 1, only the ones that match
  #moved = 0; // and those to the front

  constructor() { super(); this.#show(); }

  tick(t: number) { super.tick(t); this.#show(); }

  get found() { return DATA.filter((row) => this.question.finds?.(row) ?? true).length; }

  *#answer(question: Question): Script {
    const { sql, part, finds } = question, all = sql.join(''), start = all.indexOf(part);
    const type = (from: number, to: number) => over((to - from) / 45, (k) => { this.#typed = Math.round(mix(from, to, k)); });
    const { size } = this.#query, lit = this.#lit, moved = this.#moved;
    if (size || lit) yield* over(0.4, (k) => { this.#query.size = size * (1 - k); this.#lit = lit * (1 - k); this.#moved = moved * (1 - k); });
    this.question = question;
    this.#query = { y: TOP, size: 0, bad: false };
    this.#marked = this.#typed = this.#flown = this.#open = this.#lit = this.#moved = 0;
    this.say('A language model turns the question into SQL.');
    yield* over(0.7);
    yield* over(0.3, (k) => { this.#marked = k; });
    yield* type(0, start);
    yield* over(0.7, (k) => { this.#flown = k; });
    yield* type(start + part.length, all.length);
    yield* over(0.25, (k) => { this.#query.size = k; });
    yield* over(0.4, (k) => { this.#query.y = mix(TOP, GATE - 18, ease(k)); });
    if (!finds) {
      this.#query.bad = true;
      this.say('DELETE would change the data, so the gate stays closed.');
      yield* over(0.4, (k) => { this.#query.y = GATE - 18 - Math.abs(Math.sin(k * 2 * Math.PI)) * 8; });
      this.result('refused');
      yield* over(1);
      return;
    }
    this.say('It only reads, so the gate opens.');
    yield* over(0.4);
    yield* over(0.2, (k) => { this.#open = k; });
    yield* over(0.45, (k) => { this.#query.y = mix(GATE - 18, INSIDE, ease(k)); this.#query.size = 1 - clamp(k * 4 - 3); });
    yield* over(0.5, (k) => { this.#lit = k; this.#open = 1 - k; });
    this.say(`${this.found} of the ${DATA.length} rows match.`);
    this.result(`${this.found} rows`);
    yield* over(0.6);
    yield* over(1.1, (k) => { this.#moved = k; });
  }

  #show() {
    const { finds } = this.question, { y, size, bad } = this.#query, { found } = this;
    let hit = 0, miss = 0;
    this.dots = [
      ...DATA.map((row, n) => { // what was found lights up where it is, and then moves to the front
        const match = !finds || finds(row), front = !finds ? n : match ? hit++ : found + miss++;
        const [x, down] = between(place(n), place(front), ease(clamp(this.#moved * 1.6 - (0.6 * n) / DATA.length)));
        return { x, y: down, r: 7, a: match ? 1 : 1 - 0.75 * this.#lit };
      }),
      { x: 320, y, r: 9 * size, bad },
    ];
    this.boxes = [
      { x: 320, y: TOP / 2, w: 632, h: TOP - 4, r: 20 },
      { x: 320, y: 452, w: 632, h: 300, r: 20 },
    ];
  }

  under(pen: Pen) {
    pen.track([[320, TOP], [320, INSIDE]]);
    for (let n = 0; n < DATA.length; n++) pen.hole(...place(n), 10);
  }

  over(pen: Pen) {
    const { asked, key, sql, part, finds } = this.question, { ink } = pen, plain = { size: 21, color: ink.ink }, code = { size: 20, code: true, color: ink.ink };
    const color = finds ? ink.go : ink.bad, line = sql.findIndex((text) => text.includes(part));
    const from: Point = [LEFT + pen.wide(asked.slice(0, asked.indexOf(key)), plain), ASKED];
    const to: Point = [LEFT + pen.wide(sql[line].slice(0, sql[line].indexOf(part)), code), SQL[line]];
    const under = ([x, y]: Point, wide: number, k: number) => { if (k) pen.track([[x, y + 8], [x + wide * k, y + 8]], 2.5, color); };

    pen.text(asked, LEFT, ASKED, plain);
    under(from, pen.wide(key, plain), this.#marked);
    sql.forEach((text, i) => pen.text(text.slice(0, Math.max(0, this.#typed - i * sql[0].length)), LEFT, SQL[i], code));
    if (this.#flown) { // the words of the visitor turn into code on their way down
      const k = ease(this.#flown), [x, y] = between(from, to, k), { c } = pen, whole = c.globalAlpha;
      if (k < 1) {
        c.globalAlpha = whole * (1 - k);
        pen.text(key, x, y, { ...plain, color });
        c.globalAlpha = whole * k;
      }
      if (k < 1 || !finds) pen.text(part, x, y, { ...code, color });
      c.globalAlpha = whole;
      under(to, pen.wide(part, code), clamp(k * 5 - 4));
    }
    pen.text('Read-only', 378, GATE + 6);
    pen.gate(320, GATE, this.#open, { down: true, color: this.#query.bad && this.#query.size ? ink.bad : ink.ink });
    if (finds && this.#lit) pen.count(this.found, `of ${DATA.length} rows`, LEFT, 338, { size: 24 });
    else pen.count(DATA.length, 'rows', LEFT, 338, { size: 24 });
  }
}
