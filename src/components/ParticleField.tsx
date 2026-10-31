import { useEffect, useRef } from 'react';

interface Node {
  x: number;
  y: number;
  vx: number;
  vy: number;
  cruise: number;
  radius: number;
}

function getNodeCount(w: number): number {
  if (w < 640) return 35;
  if (w < 1024) return 50;
  return 70;
}

const CONNECTION_DISTANCE = 210;
const MOUSE_RADIUS = 220;
const MOUSE_FORCE = 0.018;
const BASE_SPEED = 0.25;
const SPEED_RETURN = 0.02; // per-frame pull back to cruise speed after the cursor speeds a node up
const ACCENT = { r: 34, g: 197, b: 94 };

function createNode(w: number, h: number): Node {
  const angle = Math.random() * Math.PI * 2;
  const cruise = BASE_SPEED * (0.6 + Math.random() * 0.8); // 0.15–0.35px per 60 Hz frame
  return {
    x: Math.random() * w,
    y: Math.random() * h,
    vx: Math.cos(angle) * cruise,
    vy: Math.sin(angle) * cruise,
    cruise,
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

    // Mouse only: taps fire mouse events too and left a permanent attractor on phones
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
      const mouse = mouseRef.current;

      for (const n of nodes) {
        // Mouse attraction
        if (mouse) {
          const dx = mouse.x - n.x;
          const dy = mouse.y - n.y;
          const dist = Math.sqrt(dx * dx + dy * dy);
          if (dist < MOUSE_RADIUS && dist > 1) {
            n.vx += (dx / dist) * MOUSE_FORCE * dt;
            n.vy += (dy / dist) * MOUSE_FORCE * dt;
          }
        }

        // Ease back to cruise speed (plain damping stalled every node at a crawl)
        const speed = Math.sqrt(n.vx * n.vx + n.vy * n.vy) || 1e-6;
        const k = 1 + ((n.cruise - speed) / speed) * Math.min(SPEED_RETURN * dt, 1);
        n.vx *= k;
        n.vy *= k;

        n.x += n.vx * dt;
        n.y += n.vy * dt;

        // Wrap
        if (n.x < -30) n.x = w + 30;
        if (n.x > w + 30) n.x = -30;
        if (n.y < -30) n.y = h + 30;
        if (n.y > h + 30) n.y = -30;
      }

      draw(ctx, w, h, nodes, mouse);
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

  // --- Connection lines (the network) ---
  ctx.lineCap = 'round';
  for (let i = 0; i < nodes.length; i++) {
    for (let j = i + 1; j < nodes.length; j++) {
      const dx = nodes[i].x - nodes[j].x;
      const dy = nodes[i].y - nodes[j].y;
      const dist = Math.sqrt(dx * dx + dy * dy);

      if (dist < CONNECTION_DISTANCE) {
        const t = 1 - dist / CONNECTION_DISTANCE;
        // Smooth fade — visible network, graceful cutoff at max distance
        const alpha = t * 0.45;
        ctx.beginPath();
        ctx.moveTo(nodes[i].x, nodes[i].y);
        ctx.lineTo(nodes[j].x, nodes[j].y);
        ctx.strokeStyle = `rgba(${r},${g},${b},${alpha})`;
        ctx.lineWidth = t * 0.8 + 0.4; // 0.4–1.2px, thicker when closer
        ctx.stroke();
      }
    }
  }

  // --- Mouse connection web ---
  if (mouse) {
    for (const n of nodes) {
      const dx = mouse.x - n.x;
      const dy = mouse.y - n.y;
      const dist = Math.sqrt(dx * dx + dy * dy);
      if (dist < MOUSE_RADIUS) {
        const t = 1 - dist / MOUSE_RADIUS;
        ctx.beginPath();
        ctx.moveTo(mouse.x, mouse.y);
        ctx.lineTo(n.x, n.y);
        ctx.strokeStyle = `rgba(${r},${g},${b},${t * 0.3})`;
        ctx.lineWidth = 0.5;
        ctx.stroke();
      }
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
