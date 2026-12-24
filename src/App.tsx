import { useEffect, useRef, useState, useSyncExternalStore, type CSSProperties, type MouseEvent, type ReactNode } from 'react';
import { setCalm, setDark, useCalm, useDark } from './settings';
import { Stage, type Scene, type Time } from './stage';
import { Career, type Span } from './scenes/career';
import { Car } from './scenes/car';
import { Clusters } from './scenes/clusters';
import { Events } from './scenes/events';
import { Leak } from './scenes/leak';
import { Observer } from './scenes/observer';
import { Photos } from './scenes/photos';
import { Platform } from './scenes/platform';
import { Records } from './scenes/records';
import { Release } from './scenes/release';
import { Search } from './scenes/search';

const EMAIL = 'canilguu@gmail.com';
const GITHUB = 'https://github.com/Vitaee';
const LINKEDIN = 'https://www.linkedin.com/in/can-ilgu-657730198/';

const JOBS: (Span & { place: string; role: string; when: string; text: string })[] = [
  {
    name: 'ARQH', place: 'Zurich', role: 'Senior Full Stack Engineer, remote', from: [2026, 3], when: 'March 2026 to now',
    text: 'The Azure platforms and Python services above, and logistics dashboards for Swiss regional transport operators in Next.js and TypeScript.',
  },
  {
    name: 'NATO CMRE', place: 'La Spezia', role: 'Senior Backend Engineer, remote contract', from: [2026, 10], to: [2026, 11], when: 'October to November 2026',
    text: 'Refactored a Python backend during its move to containers.',
  },
  {
    name: 'GenfoQuest Analytica', place: 'İzmir', role: 'Full Stack Engineer', from: [2025, 9], to: [2026, 3], when: 'September 2025 to March 2026',
    text: 'Led a developer and an intern. Besides the two products above, I took over an RNA-seq analysis platform and added tests and CI.',
  },
  {
    name: 'Vodafone Northern Cyprus', place: 'Nicosia', role: 'Invoice Assurance & Software Support Specialist', from: [2023, 9], to: [2026, 1], when: 'September 2023 to January 2026',
    text: 'Built the pipeline above and a Java API gateway, tuned billing SQL and trained 3 to 4 new colleagues.',
  },
  {
    name: 'Part-time and contract work', place: 'remote', role: 'Bluedot, Özgür Yazılım and others', from: [2022, 3], to: [2024, 8], when: 'March 2022 to August 2024',
    text: "Moved a PHP backend to AWS Lambda, upgraded a Django system for Türkiye's Ministry of Trade, and ran Kubernetes for solar forecasting at Budapest University of Technology and Economics.",
  },
  {
    name: 'Günsel Electric Vehicles', place: 'Cyprus', role: 'Software Engineer, promoted from intern', from: [2021, 5], to: [2023, 8], when: 'May 2021 to August 2023',
    text: 'The instrument cluster and infotainment work above.',
  },
  {
    name: 'First developer jobs', place: 'remote', role: 'Jobs and internships during my degree', from: [2020, 1], to: [2022, 1], when: 'January 2020 to January 2022',
    text: 'APIs, scrapers and mobile features in Django, FastAPI, Node.js and Flutter.',
  },
];

// @refresh reset (after a change in the code these are new, so the stage has to start again with them)
const platform = new Platform(), clusters = new Clusters(), release = new Release(), events = new Events(), leak = new Leak(), records = new Records();
const search = new Search(), photos = new Photos(), observer = new Observer(), car = new Car(), career = new Career(JOBS);

/** In the order of the page. The names are the ones in the bar. */
const SECTIONS: { id: string; name: string; scene: Scene }[] = [
  { id: 'top', name: 'Start', scene: platform },
  { id: 'clusters', name: 'Clusters', scene: clusters },
  { id: 'releases', name: 'Releases', scene: release },
  { id: 'events', name: 'Events', scene: events },
  { id: 'leak', name: 'Leak', scene: leak },
  { id: 'records', name: 'Records', scene: records },
  { id: 'search', name: 'Search', scene: search },
  { id: 'photos', name: 'Photos', scene: photos },
  { id: 'observer', name: 'Observer', scene: observer },
  { id: 'car', name: 'Car', scene: car },
  { id: 'experience', name: 'Experience', scene: career },
  { id: 'contact', name: 'Contact', scene: platform },
];

/** Reads the scene again whenever it says that something changed */
const useScene = (scene: Scene) => useSyncExternalStore(scene.listen, () => scene.version, () => 0);

/** What there is to see in a scene, each with what came out of it the last time. The scene goes through them by itself, so nobody has to press anything. */
function Acts({ scene }: { scene: Scene }) {
  useScene(scene);
  const { acts, act, on } = scene;
  return (
    <div className="acts live" role="group" aria-label="What the scene shows" data-on={on || undefined} style={{ '--acts': acts.length, '--act': act } as CSSProperties}>
      {acts.map(({ name, result }, i) => (
        <button key={name} type="button" aria-pressed={on && i === act} onClick={() => scene.play(i)}>
          {name} {result && <span key={result}>{result}</span>}
        </button>
      ))}
    </div>
  );
}

/** What is happening on the stage. Screen readers hear it once the visitor has picked something. */
function Caption({ scene }: { scene: Scene }) {
  useScene(scene);
  return <p className="said" aria-live={scene.alone ? 'off' : 'polite'}><span key={scene.said}>{scene.said}</span></p>;
}

/** Connects a scene that has a time with the slider in its section. Time stands still while someone holds the slider, or is on it with the keyboard. */
function slide(time: Time, slider: HTMLInputElement) {
  time.slider = slider;
  slider.oninput = () => time.seek(slider.valueAsNumber);
  slider.onpointerdown = () => { time.held = true; };
  slider.onfocus = () => { time.held ||= slider.matches(':focus-visible'); };
  slider.onpointerup = slider.onpointercancel = slider.onblur = () => { time.held = false; };
}

/** Every section of the page has these parts, in this order. `note` is about the scene, so it needs JavaScript too. */
function Step({ id, title, where, text, note, more, stack }: {
  id: string; title: string; where: ReactNode; text: ReactNode; note: string; more?: [string, ReactNode]; stack: ReactNode;
}) {
  const { scene } = SECTIONS.find((section) => section.id === id)!;
  return (
    <section className="step" id={id} data-scene={id} aria-labelledby={`${id}-title`}>
      <div>
        <h2 id={`${id}-title`}>{title}</h2>
        <p className="where">{where}</p>
        <p>{text}</p>
        <Acts scene={scene} />
        {/* Lies on the line that the scene keeps free for it (see Stage) */}
        {scene.time && <input type="range" className="time live" aria-label={scene.time.name} min={0} max={1} step="any" defaultValue={0} />}
        <p className="note live">{note}</p>
        {more && <details><summary>{more[0]}</summary>{more[1]}</details>}
        <p className="note">{stack}</p>
      </div>
    </section>
  );
}

function CopyAddress() {
  const [label, setLabel] = useState('Copy the address');
  const copy = () => navigator.clipboard.writeText(EMAIL)
    .then(() => setLabel('Copied'), () => setLabel('Copying is blocked here'))
    .then(() => setTimeout(setLabel, 2500, 'Copy the address'));
  return <button type="button" onClick={copy} aria-live="polite">{label}</button>;
}

const often = (ear: () => void) => { const timer = setInterval(ear, 200); return () => clearInterval(timer); };
const visit = () => {
  const { served, stopped } = platform;
  const stops = stopped ? `You stopped ${stopped === 1 ? 'one server' : `${stopped} servers`}, and no request was lost.` : 'No request was lost.';
  return `${served.toLocaleString('en-US')} requests served while you were here. ${stops}`;
};

export default function App() {
  const canvas = useRef<HTMLCanvasElement>(null), glass = useRef<HTMLCanvasElement>(null), room = useRef<HTMLDivElement>(null), stage = useRef<Stage>(null);
  const [now, setNow] = useState(0), [paused, setPaused] = useState(false);
  const dark = useDark(), calm = useCalm();
  const visited = useSyncExternalStore(often, visit, () => '');

  useEffect(() => {
    const show = stage.current = new Stage(canvas.current!, glass.current!, room.current!, SECTIONS.map(({ scene }) => scene));
    const sizes = new ResizeObserver(() => show.resize());
    sizes.observe(canvas.current!);
    // On small phones the stage starts below the first screen, so the opening's story waits until it has come up
    const view = new IntersectionObserver(([{ intersectionRatio }]) => { platform.unseen = intersectionRatio < 0.6; }, { threshold: 0.6 });
    view.observe(canvas.current!);
    for (const { id, scene } of SECTIONS) if (scene.time) slide(scene.time, document.querySelector(`#${id} .time`)!);

    // The scene follows the last section, or job, that has scrolled up far enough to be read
    const marks = [...document.querySelectorAll<HTMLElement>('[data-scene]')];
    let current: HTMLElement | undefined, wait = 0;
    const line = (mark: HTMLElement) => innerHeight * (mark.dataset.job && getComputedStyle(canvas.current!.parentElement!).position === 'fixed' ? 0.36 : 0.7);
    career.open = (job) => {
      const mark = marks.find((m) => m.dataset.job === String(job))!;
      scrollBy({ top: mark.getBoundingClientRect().top - line(mark) + innerHeight * 0.06, behavior: show.calm ? 'instant' : 'smooth' });
    };
    const follow = () => {
      const mark = marks.filter((m) => m.getBoundingClientRect().top < line(m)).pop() ?? marks[0];
      if (mark === current) return;
      current = mark;
      clearTimeout(wait);
      wait = window.setTimeout(() => { // sections that only rush past are left out
        const next = SECTIONS.findIndex(({ id }) => id === mark.dataset.scene);
        show.show(SECTIONS[next].scene);
        career.point(Number(mark.dataset.job ?? 0));
        for (const other of marks) other.toggleAttribute('data-now', other.id === mark.dataset.scene);
        setNow(next);
      }, 90);
    };
    follow();
    addEventListener('scroll', follow, { passive: true });
    addEventListener('resize', follow);
    return () => {
      show.end();
      sizes.disconnect();
      view.disconnect();
      clearTimeout(wait);
      removeEventListener('scroll', follow);
      removeEventListener('resize', follow);
    };
  }, []);

  useEffect(() => { Object.assign(stage.current!, { speed: paused ? 0 : calm ? 0.6 : 1, calm }); }, [paused, calm]);
  useEffect(() => { // the browser's own bars take the colour of the theme
    document.querySelectorAll<HTMLMetaElement>('meta[name="theme-color"]').forEach((meta, i) => { meta.media = dark === !i ? 'all' : 'not all'; });
  }, [dark]);

  /** Using anything in a scene starts it again if it was paused, and brings it into view if it's still further down on a phone */
  const use = (e: MouseEvent) => {
    if (!(e.target as Element).closest('.acts button, .stage')) return;
    setPaused(false);
    const hidden = canvas.current!.getBoundingClientRect().bottom - innerHeight;
    if (hidden > 0) scrollBy({ top: hidden, behavior: calm ? 'instant' : 'smooth' });
  };

  return (
    <>
      <a className="skip" href="#main">Skip to content</a>
      <header>
        <a className="name" href="#top">Can İlgu</a>
        <nav aria-label="Contact and profiles">
          <a href={`mailto:${EMAIL}`}>Email</a>
          <a href={GITHUB}>GitHub</a>
          <a href={LINKEDIN}>LinkedIn</a>
        </nav>
        <div className="choice theme" role="group" aria-label="Theme">
          <button type="button" aria-pressed={dark} onClick={() => setDark(true)}>Dark</button>
          <button type="button" aria-pressed={!dark} onClick={() => setDark(false)}>Light</button>
        </div>
      </header>

      <main id="main" onClick={use}>
        <section className="opening" id="top" data-scene="top">
          <div>
            <h1>Can İlgu <span>Senior Software Engineer</span></h1>
            <p className="lead">
              I've been a software engineer for 6+ years, mostly on backends. At ARQH in Zurich I built one Azure platform and
              most of a second. <span className="live">A simplified version is running on this page.</span>
            </p>
            <Acts scene={platform} />
            <p className="note less">
              Your system asks for less motion.{' '}
              <button type="button" className="plain" onClick={() => setCalm(!calm)}>{calm ? 'Show full motion' : 'Show less motion'}</button>
            </p>
            <p className="note">İzmir, Türkiye (UTC+3). Open to remote work or relocation.</p>
          </div>
        </section>

        <div className="stage">
          <canvas ref={canvas} aria-hidden="true" />
          <canvas ref={glass} aria-hidden="true" />
          <Caption scene={SECTIONS[now].scene} />
          <div className="room" ref={room} />
        </div>

        <nav className="bar" aria-label="Sections">
          <button type="button" className="play" onClick={() => setPaused(!paused)}>
            <svg viewBox="0 0 16 16" aria-hidden="true"><path d={paused ? 'M3 1.5v13L14 8z' : 'M3 2h3.5v12H3zM9.5 2H13v12H9.5z'} /></svg>
            {paused ? 'Play' : 'Pause'}
          </button>
          <button type="button" className="here" popoverTarget="sections" aria-label={`Sections, now ${SECTIONS[now].name}`}>{SECTIONS[now].name}</button>
          <ol id="sections" popover="auto" style={{ '--now': now } as CSSProperties}>
            {SECTIONS.map(({ id, name }, i) => (
              <li key={id}>
                <a href={`#${id}`} aria-current={i === now ? 'location' : undefined} onClick={(e) => e.currentTarget.closest('ol')!.togglePopover(false)}>{name}</a>
              </li>
            ))}
          </ol>
        </nav>

        <Step
          id="clusters"
          title="One cluster per customer, or one for all"
          where="ARQH, Zurich. 2026 to now"
          text={<>
            For ARQH I built an Azure platform that gives each customer its own cluster, and most of a second one that customers
            share. I proposed sharing because the newer product runs many AI agents, which ran short of memory and request capacity.
          </>}
          note="Every dot is a request. The seconds are measured in this model, not in production."
          more={["When I'd pick each", (
            <dl className="trade">
              <dt>Separation</dt><dd><b>Each</b> Own nodes, network and secrets</dd><dd><b>Shared</b> Row-level security in PostgreSQL</dd>
              <dt>Cost</dt><dd><b>Each</b> System nodes in every cluster</dd><dd><b>Shared</b> Capacity is shared</dd>
              <dt>Main risk</dt><dd><b>Each</b> Work grows with every customer</dd><dd><b>Shared</b> One mistake or one busy customer can affect the others</dd>
              <dt>Best when</dt><dd><b>Each</b> Data must stay in the customer's region, or capacity must be guaranteed</dd><dd><b>Shared</b> There are many customers with uneven load</dd>
            </dl>
          )]}
          stack="Azure, AKS, Bicep, Helm, KEDA, PostgreSQL"
        />

        <Step
          id="releases"
          title="One image for dev, staging and production"
          where="ARQH, Zurich. 2026 to now"
          text={<>
            On the first platform, an image is built once. Production gets the one that dev already ran, and a gate checks its
            digest and the database migration version before anything deploys.
          </>}
          note="A row of dots is an image, and its pattern is the digest."
          more={['What else the platform does', <>
            <p>One Bicep template and one Helm chart give each customer its own nodes, secrets and backups, in the region it works in.</p>
            <p>KEDA adds workers for heavy jobs as their queue grows. They have their own nodes, so they never compete with the web app.</p>
            <p>Network policies block every connection that isn't explicitly allowed. Secrets come from Key Vault, and no registry password is stored.</p>
          </>]}
          stack="GitHub Actions, Bicep, Helm, KEDA, Key Vault"
        />

        <Step
          id="events"
          title="An event bus that sets failed messages aside"
          where="ARQH, Zurich. 2026 to now"
          text={<>
            I built the event bus that ARQH's Python services use to pass events to each other. Each group of workers keeps its own
            place in the stream, so a slow group doesn't hold up the others.
          </>}
          note="Every dot is a message. In this model, a broken one gets three tries."
          more={['What else I built there', (
            <p>The route-optimization service, and the workers that keep shared state in MongoDB.</p>
          )]}
          stack="Python, FastAPI, asyncio, Redis Streams, MongoDB"
        />

        <Step
          id="leak"
          title="A memory leak at NATO CMRE"
          where="NATO CMRE, La Spezia. October to November 2026"
          text={<>
            I refactored the Python backend of a maritime command-and-control platform while it moved to containers. In testing I
            found a leak of 2&nbsp;MB per minute and suggested a fix. A CMRE colleague wrote it, and I verified that memory stayed near
            300&nbsp;MB.
          </>}
          note="Every dot is 2 MB. The two limits are examples. The rest is calculated from the leak rate and the level after the fix."
          stack="Python. A two-month remote contract alongside ARQH, agreed with both"
        />

        <Step
          id="records"
          title="245,000 subscribers in 20-minute files"
          where="Vodafone Northern Cyprus. 2023 to 2026"
          text={<>
            I owned the integration that sends usage records to Mobileum's billing analytics: the vendor meetings, the servers and
            the pipeline. It makes 20-minute files, because longer ones got corrupted. It's still in production.
          </>}
          note="Every dot is a record from one subscriber. The day and the broken file are made up."
          more={['The way of a record', <>
            <ol className="way">
              <li>The network writes voice, SMS and data records, 2G to 5G.</li>
              <li>A Delphi system turns them into text files on four servers. I extended its legacy code to write the fields Mobileum needed.</li>
              <li>Bash and PowerShell copy the files, and guard against full disks and lost transfers.</li>
              <li>Python cuts and converts them.</li>
              <li>Mobileum loads them.</li>
            </ol>
            <p>I also built the Java API gateway that every customer operation passes through.</p>
          </>]}
          stack="Python, Bash, PowerShell, Delphi, Java, PL/SQL"
        />

        <Step
          id="search"
          title="Plain-language search over cancer data"
          where="GenfoQuest, İzmir. 2025 to 2026"
          text={<>
            Researchers use it to search brain and breast cancer datasets from more than ten portals. The agent I built combines
            vector search, reranking and SQL that a language model writes. Only read-only queries get through.
          </>}
          note="Every dot is a row. The questions and rows are made up."
          stack="Python, FastAPI, LangGraph, PostgreSQL. Still in production"
        />

        <Step
          id="photos"
          title="Three image models on a phone"
          where="GenfoQuest, İzmir. 2025 to 2026"
          text={<>
            Doctors photograph the scalp through a lens on the phone. I fine-tuned the three YOLO models that run on the device and
            measure follicle density and hair thickness.
          </>}
          note="The photos are drawn by this page."
          stack="Kotlin, Jetpack Compose, YOLO, PyTorch ExecuTorch, FastAPI. Still in production"
        />

        <Step
          id="observer"
          title="A library that says why a request was slow"
          where={<>Open source since February 2026, 45+ releases. <a href="https://github.com/Vitaee/FastapiObserver">Source</a>, <a href="https://vitaee.github.io/FastapiObserver/">docs</a>, <a href="https://pypi.org/project/fastapi-observer/">PyPI</a></>}
          text={<>
            One call adds my library, fastapi-observer, to a FastAPI app. When something is wrong, a log line names the cause and the
            line of code. GenfoQuest's search agent runs it in production.
          </>}
          note="The order and its 12 items are an example."
          more={['The Grafana dashboard that comes with it', (
            <img
              src="/grafana-dashboard.jpg" width="1640" height="464" loading="lazy"
              alt="Grafana dashboard with error rate per route, and CPU and memory usage, running on the library's demo services"
            />
          )]}
          stack="Python, FastAPI, OpenTelemetry, Prometheus, Grafana"
        />

        <Step
          id="car"
          title="The driver's display of an electric car"
          where="Günsel Electric Vehicles, Cyprus. 2021 to 2023"
          text={<>
            I spent two years on the instrument cluster and the infotainment system, following MISRA and AUTOSAR practices. I started
            as an intern. Later I managed 3 to 4 developers and reviewed supplier proposals.
          </>}
          note="Drawn for this page, with made-up numbers. The car's real display looks different."
          stack="Qt, C++, QML, Python"
        />

        <section className="step" id="experience" data-scene="experience" aria-labelledby="experience-title">
          <div>
            <h2 id="experience-title">Experience</h2>
            <ol className="jobs">
              {JOBS.map(({ name, place, role, when, text }, i) => (
                <li key={name} data-scene="experience" data-job={i}>
                  <h3>{name}, {place}</h3>
                  <p className="where">{role}<br />{when}</p>
                  <p>{text}</p>
                </li>
              ))}
            </ol>
            <h3>Education</h3>
            <p>
              MTech in Information Technology, Eastern Mediterranean University, 2025. My thesis was a deep learning driving model,
              built and evaluated in the CARLA simulator.
            </p>
            <p>BSc in Software Engineering, Near East University, 2023.</p>
            <h3>Reference</h3>
            <p>Prof. Philip Treleaven of University College London wrote me a recommendation letter. I can send it on request.</p>
          </div>
        </section>

        <section className="step" id="contact" data-scene="contact" aria-labelledby="contact-title">
          <div>
            <h2 id="contact-title">Contact</h2>
            <p>I'm open to senior and principal engineering roles, remote or with relocation.</p>
            <p className="address"><a href={`mailto:${EMAIL}`}>{EMAIL}</a></p>
            <p className="live"><CopyAddress /></p>
            <p className="live">{visited}</p>
            <p className="note"><a href={LINKEDIN}>LinkedIn</a>, <a href={GITHUB}>GitHub</a>, <a href="https://www.upwork.com/freelancers/~0136472a1b8e5766da">Upwork</a></p>
          </div>
        </section>
      </main>
    </>
  );
}
