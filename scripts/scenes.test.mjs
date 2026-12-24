// Checks that the scenes do what the page says about them. Run it with: npm test
import assert from 'node:assert/strict';
import { Career } from '../src/scenes/career.ts';
import { Car } from '../src/scenes/car.ts';
import { Clusters } from '../src/scenes/clusters.ts';
import { Events } from '../src/scenes/events.ts';
import { Leak } from '../src/scenes/leak.ts';
import { Observer } from '../src/scenes/observer.ts';
import { Photos } from '../src/scenes/photos.ts';
import { Platform } from '../src/scenes/platform.ts';
import { FILES, HOURS, Records, SIZES, SUBSCRIBERS } from '../src/scenes/records.ts';
import { Release } from '../src/scenes/release.ts';
import { Search } from '../src/scenes/search.ts';

const ROOM = [1440, 772, { x: 578, y: 80, w: 804, h: 676 }];
const PHONE = [390, 422, { x: 17, y: 64, w: 356, h: 350 }], SIDEWAYS = [760, 254, { x: 340, y: 48, w: 400, h: 200 }], LOW = [1920, 472, { x: 800, y: 80, w: 864, h: 376 }];
const STEP = 1 / 60;
const run = (scene, seconds, each = () => {}) => {
  for (let t = 0; t < seconds; t += STEP) { scene.tick(STEP); each(); }
};
const ready = (scene, room = ROOM) => {
  scene.fill?.(...room);
  run(scene, scene.warm);
  return scene;
};
/** Plays an act for a visitor who picked it, and returns what came out of it */
const play = (scene, i, each) => {
  scene.play(i);
  scene.acts[i].result = undefined;
  for (let t = 0; !scene.acts[i].result; t += STEP) {
    assert.ok(t < 60, `"${scene.acts[i].name}" never ends`);
    run(scene, STEP / 2, each);
  }
  return scene.acts[i].result;
};
const all = () => [new Platform(), new Clusters(), new Release(), new Events(), new Leak(), new Records(), new Search(), new Photos(), new Observer(), new Car()];

// Every scene tells its whole story by itself, in order. Then it either rests or starts again. All of it can be drawn at any time.
for (const scene of [...all(), new Career([{ name: 'now', from: [2026, 3] }, { name: 'before', from: [2020, 1], to: [2022, 1] }])]) {
  const { name } = scene.constructor, order = [];
  const drawable = () => {
    for (const { x, y, r } of scene.dots) assert.ok(Number.isFinite(x + y + r) && r >= 0, `${name} has a dot at ${x}, ${y} with radius ${r}`);
    for (const { x, y, w, h } of scene.boxes) assert.ok(Number.isFinite(x + y + w + h), `${name} has a box at ${x}, ${y}`);
    if (scene.said) assert.ok(scene.said.endsWith('.') && scene.said.length <= 78, `${name} says too much for two lines on a phone: ${scene.said}`);
  };
  ready(scene).start();
  run(scene, 1);
  assert.ok(scene.said, `${name} says nothing`);
  for (let t = 0; scene.acts.some((act) => !act.result); t += STEP) {
    assert.ok(t < 60, `${name} is still not done with its story`);
    if (order[order.length - 1] !== scene.act) order.push(scene.act);
    run(scene, STEP / 2, drawable);
  }
  assert.deepEqual(order, scene.acts.map((_, i) => i), `${name} mixes up its acts`);
  run(scene, 8, drawable);
  if (scene.acts.length) assert.equal(scene.on, scene.again, name);
}

// Whoever picks an act gets that one, and nothing else after it
for (const scene of all()) {
  ready(scene).start();
  run(scene, 1);
  const last = scene.acts.length - 1;
  play(scene, last);
  run(scene, 8);
  assert.equal(scene.act, last, `${scene.constructor.name} goes on to another act`);
}

// Opening: no request is ever lost, whatever is stopped, and the servers come back
for (const size of [ROOM, PHONE, SIDEWAYS, LOW]) {
  const platform = ready(new Platform(), size), stop = () => platform.stop(platform.servers.findIndex((s) => s.state === 'on'));
  run(platform, 20, () => {
    assert.equal(platform.lost, 0);
    assert.equal(platform.running, 6, 'six servers are not enough for normal traffic');
  });
  assert.match(play(platform, 0), /^\d+ moved, 0 lost$/);
  const traffic = play(platform, 1);
  if (size === ROOM || size === PHONE) assert.equal(traffic, '9 servers'); // a low stage has longer ways, and may need fewer
  run(platform, 20, () => { if (Math.random() < 0.01) stop(); assert.equal(platform.lost, 0); });
  while (platform.running) stop();
  assert.match(platform.said, /No server is left/);
  run(platform, 90, () => assert.equal(platform.lost, 0));
  assert.equal(platform.running, 6);
  assert.ok(platform.served > 300);
  platform.play(1);
  run(platform, 1);
  platform.play(0);
  run(platform, 2.4, () => assert.match(platform.said, /^A server stopped/, 'the peak hides what the visitor just did'));
}

// Clusters: alone, only the busy customer waits. Sharing helps it, until it is too much for everyone. The order doesn't matter.
for (const order of [[0, 1, 2], [2, 1, 0], [1, 2, 0], [0, 2, 1]]) {
  const clusters = ready(new Clusters()), waited = [];
  for (const act of order) {
    const result = play(clusters, act), [a, b, busy, d] = clusters.longest;
    waited[act] = { result, busy, others: Math.max(a, b, d) };
  }
  const [alone, shared, overload] = waited;
  assert.ok(alone.busy > 2.5 && alone.others < 1, JSON.stringify(alone));
  assert.ok(shared.busy < 1 && shared.others < 1, JSON.stringify(shared));
  assert.ok(overload.others > 1, JSON.stringify(overload));
  assert.equal(alone.result, `${alone.busy.toFixed(1)} s wait`);
  assert.equal(shared.result, `${shared.busy.toFixed(1)} s wait`);
  assert.equal(overload.result, `others wait ${overload.others.toFixed(1)} s`);
}

// Releases: production only runs images that dev ran before it, and never a rebuilt one
{
  const release = new Release(), code = (place) => release.homes[place].code.join(), ran = new Set();
  const safe = () => { ran.add(code(1)); assert.ok(ran.has(code(3)), 'production runs an image that dev never ran'); };
  for (let i = 0; i < 5; i++) {
    const before = code(3);
    assert.equal(play(release, 0, safe), 'refused');
    assert.equal(code(3), before);
    assert.equal(play(release, 1, safe), 'deployed');
    assert.notEqual(code(3), before);
    assert.equal(new Set([0, 1, 2, 3].map(code)).size, 1);
    release.play(i % 2); // cut short
    run(release, 1 + i, safe);
  }
}

// Events: both groups read every message once, also after a stop, and set each broken one aside once
{
  const events = ready(new Events());
  for (let i = 0; i < 3; i++) {
    assert.equal(play(events, 0), 'set aside');
    const a = events.groups[0].next, result = play(events, 1), [, missed, read] = result.match(/^(\d+) missed, (\d+) read$/);
    assert.equal(missed, read);
    assert.ok(events.groups[0].next > a + 5, 'group A stopped too');
  }
  assert.equal(events.broken.size, 3);
  for (const group of events.groups) {
    assert.equal(group.next - 3, group.done + group.failed);
    assert.equal(group.failed, 3);
  }
}

// Leak: 2 MB per minute on top of 300 MB, for eight hours. Twice the memory only delays it.
{
  const leak = new Leak();
  assert.equal(play(leak, 0), 'killed 4 times'); // 480 minutes / 106
  assert.equal(play(leak, 1), 'killed once'); // 480 / 362
  leak.time.seek(0.5); // four hours
  assert.deepEqual(leak.memory, [300 + 240 * 2, 300]);
  assert.match(leak.time.read(), /^4 h 0 min: 780 MB before the fix/);
  leak.time.seek(361.5 / 480);
  assert.equal(leak.kills, 0);
  leak.time.seek(362.5 / 480);
  assert.equal(leak.kills, 1);
  assert.deepEqual(leak.memory, [300, 300]);
}

// Records: every subscriber is in one file, whichever way the day is cut, and only the long ones break
assert.equal(SIZES.length, FILES);
assert.equal(SIZES.reduce((a, b) => a + b), SUBSCRIBERS);
{
  const records = ready(new Records());
  for (const [act, files, broken] of [[0, HOURS, 1], [1, FILES, 0]]) {
    assert.equal(play(records, act), `${broken} of ${files} broken`);
    assert.equal(records.recorded, SUBSCRIBERS);
    assert.equal(records.done, files);
    assert.equal(records.broken, broken);
  }
  records.time.seek(0.5);
  assert.ok(records.recorded > 0 && records.recorded < SUBSCRIBERS);
  assert.match(records.time.read(), /^12:00: [\d,]+ records in \d+ files$/);
}

// The time of a scene stands still while someone holds its slider, and goes on from there
for (const scene of [new Leak(), new Records()]) {
  ready(scene).start();
  run(scene, 1);
  for (const at of [0.7, 0.2, 0]) {
    scene.time.held = true;
    scene.time.seek(at);
    run(scene, 1);
    assert.equal(scene.time.at(), at);
    scene.time.held = false;
    run(scene, 1);
    assert.ok(scene.time.at() > at && scene.time.at() < at + 0.15, `${scene.constructor.name} went from ${at} to ${scene.time.at()}`);
  }
}

// Search: reading finds some rows, deleting changes none
{
  const search = new Search(), rows = () => search.dots.slice(0, 152), found = () => rows().filter((d) => d.a === 1).length;
  for (const act of [0, 1]) {
    const result = play(search, act);
    assert.ok(found() > 10 && found() < 100);
    assert.equal(result, `${found()} rows`);
    assert.equal(search.said, `${found()} of the 152 rows match.`);
  }
  assert.equal(play(search, 2), 'refused');
  assert.equal(found(), 152);
}

// Observer: twelve trips to the database, or one
assert.deepEqual([0, 1].map((act) => play(new Observer(), act)), ['12 queries', '1 query']);

// Car: braking charges the battery, and speeding up takes more than that. Both work whether it drives or stands.
{
  const car = ready(new Car()), percent = (act) => Number(play(car, act).match(/^(\d+)% (charged|used)$/)[1]);
  for (const order of [[0, 1], [1, 0], [0, 0], [1, 1]]) for (const act of order) {
    const result = percent(act);
    assert.ok(act ? result > 4 : result > 1 && result <= 4, `act ${act} gives ${result}%`);
    assert.equal(car.speed > 0, act === 1);
  }
}
console.log('Scenes: all checks passed');
