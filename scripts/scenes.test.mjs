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
import { FILES, Records, SIZES, SUBSCRIBERS } from '../src/scenes/records.ts';
import { Release } from '../src/scenes/release.ts';
import { Search } from '../src/scenes/search.ts';

const ROOM = [1440, 772, { x: 578, y: 20, w: 804, h: 732 }];
const run = (scene, seconds, each = () => {}) => {
  for (let t = 0; t < seconds; t += 1 / 60) { scene.tick(1 / 60); each(t); }
};

// Opening: no request is ever lost, whatever is stopped, and the servers come back
for (const size of [ROOM, [390, 405, { x: 17, y: 12, w: 356, h: 385 }], [760, 354, { x: 17, y: 12, w: 726, h: 334 }], [1920, 472, { x: 800, y: 20, w: 864, h: 432 }]]) {
  const platform = new Platform();
  platform.fill(...size);
  platform.start();
  const nothingLost = () => assert.equal(platform.arrived, platform.served + platform.requests.length + platform.backlog);
  run(platform, 20, () => { nothingLost(); assert.equal(platform.running, 6, 'six servers are not enough for normal traffic'); });
  platform.spike();
  run(platform, 30, () => { if (Math.random() < 0.01) platform.stopOne(); nothingLost(); });
  while (platform.running) platform.stopOne();
  assert.match(platform.said, /No server is left/);
  run(platform, 90, nothingLost);
  assert.equal(platform.running, 6);
  assert.ok(platform.served > 300);
}

// Clusters: alone, only the busy customer waits. Together its work is done sooner.
{
  const drained = (shared) => {
    const clusters = new Clusters();
    clusters.share(shared);
    run(clusters, 8);
    clusters.burst();
    let last = 0;
    run(clusters, 40, (t) => {
      if (clusters.waiting[2] > 2) last = t;
      if (!shared) for (const other of [0, 1, 3]) assert.ok(clusters.waiting[other] <= 2, `customer ${other + 1} waits too`);
    });
    return last;
  };
  const alone = drained(false), together = drained(true);
  assert.ok(together < alone * 0.8, `${together} is not sooner than ${alone}`);
}

// Releases: whatever is rebuilt, production only runs patterns that dev ran before it
{
  const release = new Release(), ran = new Set();
  const pattern = (y) => {
    const dots = release.dots.filter((d) => Math.abs(d.y - y) < 1 && d.x > 340 && d.x < 510 && (d.r === 5 || d.r === 9)).sort((a, b) => a.x - b.x);
    return dots.length === 6 && dots.every((d, i) => Math.abs(d.x - 350 - i * 30) < 0.01) ? dots.map((d) => d.r).join('') : undefined;
  };
  const inProduction = new Set();
  run(release, 90, () => {
    if (Math.random() < 0.01) release.rebuild();
    ran.add(pattern(214));
    const now = pattern(526);
    inProduction.add(now);
    assert.ok(ran.has(now), `production runs ${now}`);
  });
  assert.ok(inProduction.size > 3, 'nothing was released');
}

// Events: both groups read every message once, also after a stop, and set each broken one aside once
{
  const events = new Events();
  run(events, 5);
  events.toggle();
  const before = events.groups[0].next;
  run(events, 8);
  assert.ok(events.groups[0].next > before + 5, 'group A stopped too');
  events.toggle();
  events.break();
  run(events, 20);
  assert.ok(events.newest - events.groups[1].next <= 2, 'group B is still behind');
  for (const group of events.groups) {
    assert.equal(group.next - 3, group.done + group.aside);
    assert.equal(group.aside, [...events.broken].filter((id) => id < group.next).length);
  }
}

// Leak: 2 MB per minute on top of 300 MB, for eight hours
{
  const leak = new Leak();
  leak.start();
  run(leak, 16);
  assert.deepEqual(leak.memory, [300 + 8 * 60 * 2, 300]);
}

// Records: every subscriber is in one of the 72 files
assert.equal(SIZES.length, FILES);
assert.equal(SIZES.reduce((a, b) => a + b), SUBSCRIBERS);
{
  const records = new Records();
  records.start();
  run(records, 14.5);
  assert.equal(records.recorded, SUBSCRIBERS);
}

// Search: reading finds some rows, deleting changes none
{
  const search = new Search(), found = () => search.dots.slice(0, 152).filter((d) => d.a === 1).length;
  search.ask(0);
  run(search, 6);
  assert.ok(found() > 10 && found() < 100);
  assert.match(search.said, new RegExp(`^It only reads, so it runs. ${found()} of the 152`));
  search.ask(2);
  run(search, 4);
  assert.equal(found(), 152);
  assert.match(search.said, /^DELETE would change the data/);
}

// Car: braking stops it and charges the battery
{
  const car = new Car();
  car.start();
  run(car, 8);
  const before = car.charge;
  car.drive(false);
  run(car, 5);
  assert.equal(car.speed, 0);
  assert.ok(car.charge > before);
}

// Everything can be drawn at any time
const jobs = [{ name: 'now', from: [2026, 3] }, { name: 'before', from: [2020, 1], to: [2022, 1] }];
for (const scene of [new Platform(), new Clusters(), new Release(), new Events(), new Leak(), new Records(), new Search(), new Photos(), new Observer(), new Car(), new Career(jobs)]) {
  scene.fill?.(...ROOM);
  scene.start();
  run(scene, 20, () => {
    for (const { x, y, r } of scene.dots) assert.ok(Number.isFinite(x + y + r) && r >= 0, `${scene.constructor.name} has a dot at ${x}, ${y} with radius ${r}`);
    for (const { x, y, w, h } of scene.boxes) assert.ok(Number.isFinite(x + y + w + h), `${scene.constructor.name} has a box at ${x}, ${y}`);
  });
  assert.ok(scene.said || scene instanceof Career, `${scene.constructor.name} says nothing`);
}
console.log('Scenes: all checks passed');
