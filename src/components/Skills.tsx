import { AnimatedSection } from '@/components/AnimatedSection';
import { Layers, Terminal, Database, Cloud } from 'lucide-react';

interface SkillGroup {
  icon: React.ReactNode;
  category: string;
  description: string;
  skills: string[];
}

export function Skills() {
  const skillGroups: SkillGroup[] = [
    {
      icon: <Layers className="w-5 h-5 text-green-400" />,
      category: "Software Architecture & Patterns",
      description: "Proven paradigms for maintainable, decoupled, and highly testable distributed systems.",
      skills: [
        "CQRS Pattern",
        "Hexagonal (Ports & Adapters)",
        "Domain-Driven Design (DDD)",
        "Test-Driven Development (TDD)",
        "Microservices Architecture",
        "Event-Driven Architecture",
        "Asynchronous Pipeline Design"
      ]
    },
    {
      icon: <Terminal className="w-5 h-5 text-green-400" />,
      category: "Languages & Runtimes",
      description: "Strictly-typed backends, high-performance embedded code, and modern frontends.",
      skills: [
        "Python (FastAPI, Django, AsyncIO)",
        "TypeScript (React, Next.js, Hono.js)",
        "Runtimes: Bun.sh CLI & Node.js",
        "C++ (Qt/QML, AUTOSAR & MISRA Guidelines)",
        "SQL (PL/SQL, PostgreSQL, Query Optimization)",
        "PHP (Laravel, Modern Serverless Bref)"
      ]
    },
    {
      icon: <Database className="w-5 h-5 text-green-400" />,
      category: "Data & Event Infrastructure",
      description: "High-throughput messaging, spatial partitioning, and caching layers.",
      skills: [
        "Redis Pub/Sub & Real-Time Queues",
        "MongoDB (Geo-Spatial Queries, Region Partitioning)",
        "PostgreSQL & Concurrency Tuning",
        "RabbitMQ & Celery Async Workers"
      ]
    },
    {
      icon: <Cloud className="w-5 h-5 text-green-400" />,
      category: "Cloud, DevOps & Delivery",
      description: "Infrastructure as code, isolated environments, and automated releases.",
      skills: [
        "Azure (AKS, ACR, Bicep, Key Vault)",
        "Multi-Region Clusters & Private Endpoints",
        "Helm, HPA, KEDA & Cluster Autoscaler",
        "GitHub Actions (Tag-Driven, Digest-Pinned)",
        "Multi-Env Pipelines (Dev / Staging / Prod)",
        "Docker & Docker Compose",
        "AWS (Lambda, Serverless, EC2)"
      ]
    }
  ];

  return (
    <section className="py-20" id="skills">
      <AnimatedSection>
        <div className="max-w-5xl mx-auto px-4">
          
          {/* Section Header */}
          <div className="mb-14">
            <div className="flex items-center gap-2 mb-3">
              <span className="w-1.5 h-1.5 rounded-full bg-green-500" />
              <span className="text-xs font-mono uppercase tracking-widest text-zinc-400">
                03 / Stack
              </span>
            </div>
            <h2 className="text-3xl sm:text-4xl font-bold tracking-tight text-white mb-3">
              Skills
            </h2>
            <p className="text-base text-zinc-400 max-w-2xl font-normal leading-relaxed">
              Distributed systems, Azure platform engineering and automotive software.
            </p>
          </div>

          {/* 4-Quadrant Capability Grid */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
            {skillGroups.map((group, idx) => (
              <div
                key={idx}
                className="surface-card rounded-2xl p-6 sm:p-7 flex flex-col justify-between transition-all hover:border-white/[0.16]"
              >
                <div>
                  <div className="flex items-center gap-3 mb-3">
                    <div className="p-2 rounded-lg bg-green-500/10 text-green-400 border border-green-500/20">
                      {group.icon}
                    </div>
                    <h3 className="text-lg font-bold text-white tracking-tight">
                      {group.category}
                    </h3>
                  </div>

                  <p className="text-xs text-zinc-400 font-normal leading-relaxed mb-5">
                    {group.description}
                  </p>

                  <div className="space-y-2 mb-2">
                    {group.skills.map((skill, sIdx) => (
                      <div
                        key={sIdx}
                        className="flex items-center justify-between px-3 py-2 rounded-lg bg-white/[0.02] border border-white/[0.05] text-xs font-mono text-zinc-200"
                      >
                        <span>{skill}</span>
                        <span className="text-green-500/70 text-[11px]">●</span>
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            ))}
          </div>

        </div>
      </AnimatedSection>
    </section>
  );
}
