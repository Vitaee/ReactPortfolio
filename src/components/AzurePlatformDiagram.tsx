import { useCallback, useState } from 'react';
import {
  ReactFlow,
  Background,
  Controls,
  Handle,
  Position,
  type Edge,
  type Node,
  type NodeProps,
  type OnSelectionChangeParams,
} from '@xyflow/react';
import '@xyflow/react/dist/style.css';
import { cn } from '@/lib/utils';

type Info = { title: string; sub?: string; details: string[] };
type InfoNode = Node<Info>;

// Touch screens scroll the page through the diagram instead of panning it
const touch = window.matchMedia('(pointer: coarse)').matches;

const SIDES = [Position.Top, Position.Right, Position.Bottom, Position.Left];
const hidden = { opacity: 0 };

// Fixed, invisible handles on every side; each edge picks the sides it needs
function Handles() {
  return (
    <>
      {SIDES.map((side) => (
        <Handle key={`s-${side}`} id={`s-${side}`} type="source" position={side} isConnectable={false} style={hidden} />
      ))}
      {SIDES.map((side) => (
        <Handle key={`t-${side}`} id={`t-${side}`} type="target" position={side} isConnectable={false} style={hidden} />
      ))}
    </>
  );
}

function Box({ data, selected }: NodeProps<InfoNode>) {
  return (
    <div
      className={cn(
        'h-full cursor-pointer rounded-lg border px-3 py-2 font-mono transition-colors',
        selected ? 'border-green-500/70 bg-[#0f1a13]' : 'border-white/[0.12] bg-[#111114] hover:border-white/[0.28]'
      )}
    >
      <Handles />
      <div className="text-[12px] font-semibold leading-tight text-zinc-100">{data.title}</div>
      {data.sub && <div className="mt-1 text-[10.5px] leading-snug text-zinc-400">{data.sub}</div>}
    </div>
  );
}

function Zone({ data, selected }: NodeProps<InfoNode>) {
  return (
    <div
      className={cn(
        'h-full cursor-pointer rounded-xl border border-dashed bg-white/[0.015] transition-colors',
        selected ? 'border-green-500/60' : 'border-white/[0.16] hover:border-white/[0.3]'
      )}
    >
      <Handles />
      <div className="px-3 pt-2 font-mono text-[10.5px] uppercase tracking-wider text-zinc-400">{data.title}</div>
    </div>
  );
}

const nodeTypes = { box: Box, zone: Zone };

function box(id: string, position: { x: number; y: number }, width: number, data: Info, parentId?: string): InfoNode {
  return { id, type: 'box', position, data, parentId, style: { width } };
}

function zone(
  id: string,
  position: { x: number; y: number },
  width: number,
  height: number,
  data: Info,
  parentId?: string
): InfoNode {
  return { id, type: 'zone', position, data, parentId, style: { width, height } };
}

// Hand-placed layout (parents before children): release column, one expanded region, two replicas
const nodes: InfoNode[] = [
  box('bicep', { x: 560, y: -120 }, 280, {
    title: 'Bicep · infrastructure as code',
    sub: 'provisions every region · dev / staging / prod params',
    details: [
      'One template at subscription scope, with parameter files for dev, staging and prod.',
      'Creates a shared resource group (ACR, Log Analytics) and one resource group per customer (AKS + VNet, Key Vault, Storage).',
      "Clusters run in each customer's own region. Where a region can't host Log Analytics, a parameter places the data collection rule next to a workspace in a supported region.",
    ],
  }),
  box('tag', { x: 0, y: 0 }, 170, {
    title: 'git tag',
    sub: 'beta-* · rc-* · vX.Y.Z',
    details: [
      'beta-x.y.z releases to dev automatically.',
      'rc-x.y.z releases to staging.',
      'vX.Y.Z releases to production, pinned by image digest.',
      'Every service carries its own version.',
    ],
  }),
  box('gha', { x: 0, y: 110 }, 170, {
    title: 'GitHub Actions',
    sub: 'build · verify · deploy',
    details: [
      'Each service repository builds and pushes its image to ACR when a tag lands.',
      'A release gate checks the image digest and the database migration head before anything deploys.',
      'Helm then upgrades the namespace that matches the tag.',
    ],
  }),
  box('acr', { x: 0, y: 220 }, 170, {
    title: 'Container Registry',
    sub: 'shared RG · images by digest',
    details: [
      'One Azure Container Registry for every service image, in the shared resource group with Log Analytics.',
      'Clusters pull with their managed identity, so no pull secrets are stored.',
      'Production gets the exact digests dev already ran, copied with az acr import. Nothing is rebuilt.',
    ],
  }),
  zone('region1', { x: 260, y: 0 }, 540, 440, {
    title: 'EU region 1 · customer RG',
    details: [
      "Each customer's stamp runs in the Azure region that customer operates in.",
      "Dev, staging and prod share the customer's cluster as separate namespaces.",
      'The resource group also holds the Key Vault, Storage account and VNet.',
    ],
  }),
  zone('aks', { x: 12, y: 30 }, 516, 344, {
    title: 'AKS cluster · one per customer',
    details: [
      'Every customer gets a dedicated cluster, so no two customers share nodes.',
      'Container Insights ships every pod log to Log Analytics.',
      'Releases are Helm upgrades, and a bad one rolls back with helm rollback.',
    ],
  }, 'region1'),
  box('dev', { x: 12, y: 34 }, 118, {
    title: 'dev',
    sub: 'every beta tag',
    details: [
      'Receives every beta tag automatically.',
      'Same Helm chart and values schema as production; only sizes and hosts differ.',
    ],
  }, 'aks'),
  box('staging', { x: 12, y: 100 }, 118, {
    title: 'staging',
    sub: 'every rc tag',
    details: [
      'Receives rc tags for final checks before a stable release.',
      'Has its own Key Vault and Storage, separate from dev and prod.',
    ],
  }, 'aks'),
  box('pools', { x: 142, y: 34 }, 362, {
    title: 'node pools',
    sub: 'system · autoscaled workload · tainted pool for heavy jobs',
    details: [
      'system: CoreDNS, ingress and the other cluster services.',
      'workload: the cluster autoscaler adds nodes when pods need room and removes them when idle.',
      'heavy jobs: a tainted pool that only compute jobs tolerate.',
    ],
  }, 'aks'),
  box('ingress', { x: 142, y: 100 }, 362, {
    title: 'ingress-nginx · cert-manager',
    sub: 'one host per customer environment · TLS',
    details: [
      'ingress-nginx routes each customer host to its web service.',
      "cert-manager issues and renews the TLS certificates from Let's Encrypt.",
    ],
  }, 'aks'),
  {
    ...zone('prod', { x: 12, y: 166 }, 492, 166, {
      title: 'prod · one Helm release',
      details: [
        'One company = one stamp = one namespace = one Helm release.',
        "Default-deny NetworkPolicies: no customer can reach another customer's services.",
        'ResourceQuota and LimitRange cap what the namespace can use.',
        'Nightly database dumps to Blob Storage, kept 30 days.',
      ],
    }, 'aks'),
    selected: true,
  },
  box('web', { x: 12, y: 30 }, 150, {
    title: 'web · Next.js',
    sub: 'HPA on CPU · rolling updates',
    details: [
      'Next.js frontend behind the ingress.',
      'A HorizontalPodAutoscaler adds pods as CPU rises and removes them as it falls.',
      'Rolling updates keep every current pod serving until its replacement is ready (maxUnavailable 0).',
      'The readiness probe checks its databases before the pod takes traffic.',
    ],
  }, 'prod'),
  box('jobs', { x: 172, y: 30 }, 150, {
    title: 'compute jobs',
    sub: 'KEDA · queue backlog',
    details: [
      'CPU-heavy work pulled from a queue.',
      'KEDA scales it on the queue backlog instead of CPU.',
      'Runs on its own tainted node pool, so heavy jobs never compete with the web tier.',
    ],
  }, 'prod'),
  box('workers', { x: 332, y: 30 }, 148, {
    title: 'workers',
    sub: 'background · event-driven',
    details: [
      'Background workers handle state changes and asynchronous tasks.',
      'They coordinate through Redis pub/sub rather than HTTP calls.',
      'Every workload runs under its own ServiceAccount.',
    ],
  }, 'prod'),
  box('data', { x: 12, y: 98 }, 310, {
    title: 'MongoDB · Redis · PostgreSQL',
    sub: 'StatefulSets · Premium SSD · nightly backups',
    details: [
      'In-namespace StatefulSets on Premium SSD, with retained, expandable volumes.',
      'Redis keeps AOF persistence; MongoDB and PostgreSQL are dumped to Blob Storage every night.',
      'The same chart can point any of them at a managed Azure service instead.',
    ],
  }, 'prod'),
  box('policy', { x: 332, y: 98 }, 148, {
    title: 'NetworkPolicy',
    sub: 'default deny · per-service allow',
    details: [
      'Each namespace starts from deny-all, for ingress and egress.',
      'Each service then gets only the connections it needs: compute jobs accept traffic only from web and reach only their datastores.',
    ],
  }, 'prod'),
  box('vault', { x: 12, y: 386 }, 516, {
    title: 'Key Vault · Storage · VNet',
    sub: 'per customer and environment',
    details: [
      'A Key Vault per customer environment; External Secrets syncs it into the namespace through workload identity.',
      'The Storage account holds the nightly database backups, with a 30-day lifecycle rule.',
    ],
  }, 'region1'),
  box('region2', { x: 830, y: 0 }, 190, {
    title: 'EU region 2',
    sub: 'customer stamp · same Bicep + Helm',
    details: [
      'Same Bicep module and Helm chart as every other customer.',
      'Its logs go to a Log Analytics workspace in the same region.',
    ],
  }),
  box('region3', { x: 1040, y: 0 }, 190, {
    title: 'EU region 3',
    sub: 'customer stamp · same Bicep + Helm',
    details: [
      'Same Bicep module and Helm chart as every other customer.',
      'Placing a customer in another region is a parameter, not a new template.',
    ],
  }),
  box('cell', { x: 830, y: 120 }, 400, {
    title: 'Multi-tenant variant',
    sub: 'one shared AKS cell · PostgreSQL row-level security · private endpoints',
    details: [
      'For a second product, one shared AKS cell serves every tenant.',
      'PostgreSQL row-level security scopes every query to one company.',
      'PostgreSQL, Blob and Key Vault sit behind private endpoints, and each workload has its own workload identity.',
      'NetworkPolicy lets each internal route accept only the caller it expects.',
      'A wildcard certificate (cert-manager, DNS-01) means a new tenant is just a database row: no deploy, DNS record or certificate.',
    ],
  }),
];

const release = { stroke: 'rgba(34,197,94,0.7)', strokeWidth: 1.5 };
const provision = { stroke: 'rgba(161,161,170,0.45)', strokeWidth: 1.2, strokeDasharray: '5 4' };
const tagLabel = {
  labelStyle: { fill: '#d4d4d8', fontSize: 10, fontFamily: 'ui-monospace, monospace' },
  labelBgStyle: { fill: '#09090b', stroke: 'rgba(34,197,94,0.35)' },
  labelBgPadding: [6, 3] as [number, number],
  labelBgBorderRadius: 4,
};

function link(source: string, target: string, from: Position, to: Position, extra: Partial<Edge>): Edge {
  return { id: `${source}-${target}`, source, target, sourceHandle: `s-${from}`, targetHandle: `t-${to}`, ...extra };
}

const edges: Edge[] = [
  link('tag', 'gha', Position.Bottom, Position.Top, { animated: true, style: release }),
  link('gha', 'acr', Position.Bottom, Position.Top, { animated: true, style: release }),
  link('acr', 'dev', Position.Right, Position.Left, { animated: true, style: release, label: 'beta', ...tagLabel }),
  link('acr', 'staging', Position.Right, Position.Left, { animated: true, style: release, label: 'rc', ...tagLabel }),
  link('acr', 'prod', Position.Right, Position.Left, { animated: true, style: release, label: 'vX.Y.Z · digest', ...tagLabel }),
  link('bicep', 'region1', Position.Bottom, Position.Top, { style: provision }),
  link('bicep', 'region2', Position.Bottom, Position.Top, { style: provision }),
  link('bicep', 'region3', Position.Bottom, Position.Top, { style: provision }),
];

export default function AzurePlatformDiagram() {
  const [info, setInfo] = useState<Info>(() => nodes.find((n) => n.selected)!.data);

  const onSelectionChange = useCallback(({ nodes: picked }: OnSelectionChangeParams) => {
    if (picked[0]) setInfo(picked[0].data as Info);
  }, []);

  return (
    <div>
      <p className="mb-2 font-mono text-[11px] text-zinc-400">
        {touch ? 'Swipe sideways to explore · tap any box for details' : 'Click any box for details · drag to pan · +/− to zoom'}
      </p>

      <div className={cn('rounded-xl border border-white/[0.08] bg-[#09090b]', touch && 'overflow-x-auto')}>
        <div className={touch ? 'flow-touch h-[460px] w-[1000px]' : 'h-[460px] sm:h-[520px]'}>
          <ReactFlow
            defaultNodes={nodes}
            defaultEdges={edges}
            nodeTypes={nodeTypes}
            colorMode="dark"
            fitView
            fitViewOptions={{ padding: 0.04 }}
            minZoom={0.3}
            maxZoom={1.75}
            nodesDraggable={false}
            nodesConnectable={false}
            edgesFocusable={false}
            zoomOnScroll={false}
            zoomOnDoubleClick={false}
            zoomOnPinch={!touch}
            panOnDrag={!touch}
            preventScrolling={false}
            onSelectionChange={onSelectionChange}
            aria-label="Interactive diagram of the multi-region Azure platform"
            style={{ background: 'transparent' }}
          >
            <Background gap={24} size={1} color="rgba(255,255,255,0.07)" />
            {!touch && <Controls showInteractive={false} position="bottom-left" />}
          </ReactFlow>
        </div>
      </div>

      <div className="mt-3 rounded-xl border border-white/[0.06] bg-white/[0.02] p-4" aria-live="polite">
        <div className="mb-2 font-mono text-xs font-semibold text-emerald-400">{info.title}</div>
        <ul className="space-y-1.5 text-xs leading-relaxed text-zinc-300">
          {info.details.map((detail) => (
            <li key={detail} className="flex items-start gap-2">
              <span className="font-mono text-green-500/80">▪</span>
              <span>{detail}</span>
            </li>
          ))}
        </ul>
      </div>
    </div>
  );
}
