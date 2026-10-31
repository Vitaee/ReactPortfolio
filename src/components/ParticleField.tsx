import { useEffect, useRef } from 'react';

interface Node {
  x: number;
  y: number;
  vx: number;
  vy: number;
  radius: number;
}

function getNodeCount(w: number): number {
  if (w < 640) return 35;
  if (w < 1024) return 50;
  return 70;
}

const CONNECTION_DISTANCE = 210;
const HIGHLIGHT_RADIUS = 220; // lines between dots this close to the cursor get brighter
const LINE_OPACITY = 0.2; // always-visible network
const HIGHLIGHT_OPACITY = 0.6; // lines right at the cursor
const BASE_SPEED = 0.25;
const ACCENT = { r: 34, g: 197, b: 94 };

function createNode(w: number, h: number): Node {
  const angle = Math.random() * Math.PI * 2;
  const speed = BASE_SPEED * (0.6 + Math.random() * 0.8); // 0.15–0.35px per 60 Hz frame
  return {
    x: Math.random() * w,
    y: Math.random() * h,
    vx: Math.cos(angle) * speed,
    vy: Math.sin(angle) * speed,
    radius: Math.random() * 1 + 1.8, // 1.8–2.8px
  };
}

export function ParticleField() {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const nodesRef = useRef<Node[]>([]);
  const mouseRef = useRef<{ x: number; y: number } | null>(null);
  const rafRef = useRef(0);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const prefersReduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const nodes = nodesRef.current;
    let w = window.innerWidth;
    let h = window.innerHeight;

    const setSize = () => {
      const nw = window.innerWidth;
      const nh = window.innerHeight;
      // Stretch the field into the new viewport instead of leaving it where it was
      for (const n of nodes) {
        n.x *= nw / w;
        n.y *= nh / h;
      }
      w = nw;
      h = nh;
      const target = getNodeCount(w);
      nodes.length = Math.min(nodes.length, target);
      while (nodes.length < target) nodes.push(createNode(w, h));

      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = w * dpr;
      canvas.height = h * dpr;
      canvas.style.width = `${w}px`;
      canvas.style.height = `${h}px`;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };

    setSize();

    // Mouse only: taps fire pointer events too and would leave the highlight stuck at the last tap on phones
    const onMove = (e: PointerEvent) => {
      mouseRef.current = e.pointerType === 'mouse' ? { x: e.clientX, y: e.clientY } : null;
    };
    // mouseleave doesn't bubble, so a window listener never saw it; the root element does
    const onLeave = () => { mouseRef.current = null; };
    window.addEventListener('pointermove', onMove);
    document.documentElement.addEventListener('mouseleave', onLeave);

    let last = performance.now();
    const tick = (now: number) => {
      // Time-based step (1 = one 60 Hz frame) so speed doesn't double on 120 Hz screens.
      // Reduce Motion gets a half-speed drift instead of a frozen frame.
      const dt = (Math.min(Math.max(now - last, 0), 50) / 16.667) * (prefersReduced ? 0.5 : 1);
      last = now;

      // Dots drift on their own; the cursor never moves them
      for (const n of nodes) {
        n.x += n.vx * dt;
        n.y += n.vy * dt;

        // Wrap
        if (n.x < -30) n.x = w + 30;
        if (n.x > w + 30) n.x = -30;
        if (n.y < -30) n.y = h + 30;
        if (n.y > h + 30) n.y = -30;
      }

      draw(ctx, w, h, nodes, mouseRef.current);
      rafRef.current = requestAnimationFrame(tick);
    };

    rafRef.current = requestAnimationFrame(tick);
    window.addEventListener('resize', setSize);

    return () => {
      cancelAnimationFrame(rafRef.current);
      window.removeEventListener('resize', setSize);
      window.removeEventListener('pointermove', onMove);
      document.documentElement.removeEventListener('mouseleave', onLeave);
    };
  }, []);

  return (
    <canvas
      ref={canvasRef}
      className="fixed inset-0 pointer-events-none"
      style={{ zIndex: 0 }}
      aria-hidden="true"
    />
  );
}

function draw(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  nodes: Node[],
  mouse: { x: number; y: number } | null,
) {
  ctx.clearRect(0, 0, w, h);
  const { r, g, b } = ACCENT;

  // --- Connection lines: always faintly visible, brighter near the cursor ---
  ctx.lineCap = 'round';
  for (let i = 0; i < nodes.length; i++) {
    for (let j = i + 1; j < nodes.length; j++) {
      const dx = nodes[i].x - nodes[j].x;
      const dy = nodes[i].y - nodes[j].y;
      const dist = Math.sqrt(dx * dx + dy * dy);
      if (dist >= CONNECTION_DISTANCE) continue;

      let near = 0;
      if (mouse) {
        const mx = (nodes[i].x + nodes[j].x) / 2 - mouse.x;
        const my = (nodes[i].y + nodes[j].y) / 2 - mouse.y;
        near = Math.max(0, 1 - Math.sqrt(mx * mx + my * my) / HIGHLIGHT_RADIUS);
      }

      const t = 1 - dist / CONNECTION_DISTANCE;
      const opacity = LINE_OPACITY + (HIGHLIGHT_OPACITY - LINE_OPACITY) * near;
      ctx.beginPath();
      ctx.moveTo(nodes[i].x, nodes[i].y);
      ctx.lineTo(nodes[j].x, nodes[j].y);
      ctx.strokeStyle = `rgba(${r},${g},${b},${t * opacity})`;
      ctx.lineWidth = t * 0.8 + 0.4; // 0.4–1.2px, thicker when closer
      ctx.stroke();
    }
  }

  // --- Nodes: plain white dots, one fill ---
  ctx.beginPath();
  for (const n of nodes) {
    ctx.moveTo(n.x + n.radius, n.y);
    ctx.arc(n.x, n.y, n.radius, 0, Math.PI * 2);
  }
  ctx.fillStyle = '#fff';
  ctx.fill();
}
