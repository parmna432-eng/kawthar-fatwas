"use client";

import { useCallback, useMemo, useState } from "react";
import {
  ReactFlow,
  Background,
  Controls,
  Handle,
  Position,
  type Node,
  type Edge,
  type NodeProps,
} from "@xyflow/react";
import "@xyflow/react/dist/style.css";
import { ExternalLink, X, Maximize2, Minimize2 } from "lucide-react";
import type { Fatwa, MindNodeData } from "@/types/fatwa";

interface Props {
  fatwa: Fatwa;
  activeKind?: MindNodeData["kind"];
  onKindSelect?: (kind: MindNodeData["kind"]) => void;
}

const KIND_LABEL: Record<MindNodeData["kind"], string> = {
  question: "السؤال",
  ruling: "الحكم",
  condition: "الشروط والتفصيل",
  exception: "الاستثناءات",
  source: "المصدر الرسمي",
  thesis: "الفكرة المحورية",
  evidence: "الأدلة والمبادئ",
  application: "التطبيقات",
};

function BubbleNode({ data, selected }: NodeProps<Node<MindNodeData>>) {
  const isPrimary = data.kind === "ruling";
  const isSource = data.kind === "source";
  const classes = [
    "mind-node flex min-w-[140px] max-w-[200px] flex-col items-center gap-1 rounded-full px-4 py-3 text-center",
    isPrimary ? "mind-node-primary" : "",
    isSource ? "mind-node-source" : "",
    selected ? "mind-node-selected" : "",
  ]
    .filter(Boolean)
    .join(" ");

  return (
    <div className={classes} title={data.detail}>
      <Handle type="target" position={Position.Right} className="!opacity-0" />
      <span className="mind-node-kicker text-[10px] font-semibold" style={{ color: isPrimary ? "#FFFFFF" : isSource ? "#EF5F18" : "var(--accent)" }}>
        {KIND_LABEL[data.kind]}
      </span>
      <span className="text-xs font-bold leading-snug sm:text-sm">{data.label}</span>
      {isSource && (
        <span className="text-[10px]" style={{ color: isPrimary ? "#FFFFFF" : "var(--text-muted)" }}>
          اضغط للتحقق
        </span>
      )}
      <Handle type="source" position={Position.Left} className="!opacity-0" />
    </div>
  );
}

const nodeTypes = { bubble: BubbleNode };

export function MindMap({ fatwa, activeKind, onKindSelect }: Props) {
  const [active, setActive] = useState<MindNodeData | null>(null);
  const [fullscreen, setFullscreen] = useState(false);

  const handleSelect = useCallback(
    (data: MindNodeData) => {
      setActive(data);
      onKindSelect?.(data.kind);
    },
    [onKindSelect]
  );

  const { nodes, edges } = useMemo(() => {
    const base: MindNodeData = {
      label: fatwa.question.length > 48 ? fatwa.question.slice(0, 46) + "…" : fatwa.question,
      detail: fatwa.question,
      kind: "question",
      onSelect: handleSelect,
    };
    const ruling: MindNodeData = {
      label: "الحكم الشرعي (النص الرسمي)",
      detail: fatwa.answer,
      kind: "ruling",
      onSelect: handleSelect,
    };
    const condition: MindNodeData = {
      label: "التفصيل والشروط",
      detail: fatwa.subtopic
        ? `الموضوع الفرعي: ${fatwa.subtopic}. يُراجع النص الرسمي كاملاً للشروط والقيود.`
        : "يُراجع النص الرسمي كاملاً للشروط والقيود الواردة فيه.",
      kind: "condition",
      onSelect: handleSelect,
    };
    const exception: MindNodeData = {
      label: "الاستثناءات والتنويه",
      detail:
        fatwa.marja_status === "deceased"
          ? "للبقاء على تقليد المرجع الراحل، تُراجع مسألة البقاء على تقليد الميت لدى المرجع الأعلم الحي، وفي الحالات الخاصة يُراجع مكتب المرجع."
          : "في الحالات الخاصة يُراجع مكتب المرجع الرسمي، ولا يُعتمد أي حكم خارج النص المنشور.",
      kind: "exception",
      onSelect: handleSelect,
    };
    const source: MindNodeData = {
      label: `${fatwa.source_title}${fatwa.issue_number ? ` — ${fatwa.issue_number}` : ""}`,
      detail: `${fatwa.marja_name} (${fatwa.marja_status === "living" ? "حيّ" : "راحل — للبقاء على تقليده"}) — ${fatwa.source_type}: ${fatwa.source_title}${fatwa.issue_number ? `، رقم المسألة/السؤال: ${fatwa.issue_number}` : ""}`,
      kind: "source",
      sourceUrl: fatwa.source_url,
      sourceLabel: "الرابط المباشر للفتوى على الموقع الرسمي",
      onSelect: handleSelect,
    };

    const list: MindNodeData[] = [base, ruling, condition, exception, source];
    const positions = [
      { x: 620, y: 160 },
      { x: 390, y: 60 },
      { x: 390, y: 260 },
      { x: 150, y: 60 },
      { x: 150, y: 260 },
    ];

    const flowNodes: Node<MindNodeData>[] = list.map((d, i) => ({
      id: `n-${i}`,
      type: "bubble",
      position: positions[i],
      selected: activeKind === d.kind,
      data: { ...d, onSelect: () => handleSelect(d) },
    }));

    const makeEdge = (id: string, s: string, t: string, kind: MindNodeData["kind"]): Edge => ({
      id,
      source: s,
      target: t,
      type: "smoothstep",
      selected: activeKind === kind,
      style: activeKind === kind ? { stroke: "#EF5F18", strokeWidth: 2.6 } : undefined,
    });

    const flowEdges: Edge[] = [
      makeEdge("e-0-1", "n-1", "n-0", "ruling"),
      makeEdge("e-0-2", "n-2", "n-0", "condition"),
      makeEdge("e-1-3", "n-3", "n-1", "exception"),
      makeEdge("e-2-4", "n-4", "n-2", "source"),
      { ...makeEdge("e-3-4", "n-4", "n-3", "source"), style: { strokeDasharray: "5 4" } },
    ];

    return { nodes: flowNodes, edges: flowEdges };
  }, [fatwa, handleSelect, activeKind]);

  return (
    <div className="relative">
      <button
        type="button"
        onClick={() => setFullscreen((v) => !v)}
        aria-label={fullscreen ? "إنهاء التكبير" : "تكبير الخارطة ملء الشاشة"}
        title={fullscreen ? "إنهاء التكبير" : "تكبير ملء الشاشة"}
        className="glass-chip absolute top-3 left-3 z-20 grid h-9 w-9 place-items-center rounded-full transition hover:scale-105"
        style={{ color: "var(--text)" }}
      >
        {fullscreen ? <Minimize2 size={15} color="var(--accent)" /> : <Maximize2 size={15} color="var(--accent)" />}
      </button>

      <div
        className={`glass overflow-hidden rounded-4xl ${
          fullscreen ? "fixed inset-3 z-50 !rounded-3xl" : ""
        }`}
        style={{ height: fullscreen ? "auto" : 390, direction: "rtl" }}
      >
        <ReactFlow
          nodes={nodes}
          edges={edges}
          nodeTypes={nodeTypes}
          fitView
          fitViewOptions={{ padding: 0.18 }}
          proOptions={{ hideAttribution: true }}
          onNodeClick={(_, node) => handleSelect(node.data)}
          nodesDraggable={false}
          panOnScroll
        >
          <Background gap={22} size={1} color="rgba(38,26,102,0.10)" />
          <Controls showInteractive={false} position="bottom-left" />
        </ReactFlow>
      </div>

      {active && (
        <div className="glass glass-strong absolute inset-x-3 bottom-3 rounded-3xl p-4">
          <div className="mb-1.5 flex items-center justify-between gap-2">
            <span className="text-xs font-bold" style={{ color: "var(--accent)" }}>
              {KIND_LABEL[active.kind]}
            </span>
            <button
              type="button"
              onClick={() => setActive(null)}
              aria-label="إغلاق التفاصيل"
              className="glass-chip rounded-full p-1"
              style={{ color: "var(--text)" }}
            >
              <X size={14} />
            </button>
          </div>
          <p className="whitespace-pre-line text-sm leading-relaxed">{active.detail}</p>
          {active.sourceUrl && (
            <a
              href={active.sourceUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="mt-2 inline-flex items-center gap-1 text-xs font-semibold underline-offset-4 hover:underline"
              style={{ color: "var(--accent)" }}
            >
              {active.sourceLabel ?? "المصدر الرسمي"}
              <ExternalLink size={12} />
            </a>
          )}
        </div>
      )}
    </div>
  );
}
