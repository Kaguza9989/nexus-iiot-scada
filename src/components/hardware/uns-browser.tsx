"use client";

import * as React from "react";
import {
  FolderTree,
  ChevronRight,
  ChevronDown,
  Search,
  Radio,
  Copy,
  RefreshCw,
  CheckCircle2,
  AlertTriangle,
} from "lucide-react";
import type { UnsTagNode } from "@/server/engine/plant-engine";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { useToast } from "@/components/providers";

interface UnsTreeResponse {
  brokerStats: {
    protocol: string;
    msgPerSec: number;
    internalLatencyMs: number;
    goodQualityPct: number;
    totalTags: number;
    namespaceRoot: string;
  };
  tree: UnsTagNode;
}

export function UnsBrowser() {
  const { toast } = useToast();
  const [data, setData] = React.useState<UnsTreeResponse | null>(null);
  const [search, setSearch] = React.useState("");
  const [selectedNode, setSelectedNode] = React.useState<UnsTagNode | null>(null);
  const [expanded, setExpanded] = React.useState<Record<string, boolean>>({
    VSIP_CORP: true,
    "VSIP_CORP/BINH_DUONG_SITE02": true,
    PASTEURIZATION_AREA: true,
    LINE_01: true,
    "MTR-01": true,
    UTILITIES_HSE_AREA: true,
    "ENV-WW": true,
  });

  const loadTree = React.useCallback(async () => {
    const res = await fetch("/api/uns/tree");
    if (res.ok) {
      const json = (await res.json()) as UnsTreeResponse;
      setData(json);
      setSelectedNode((prev) => prev ?? json.tree);
    }
  }, []);

  React.useEffect(() => {
    void loadTree();
    const timer = setInterval(() => void loadTree(), 2500);
    return () => clearInterval(timer);
  }, [loadTree]);

  function toggleNode(id: string) {
    setExpanded((prev) => ({ ...prev, [id]: !prev[id] }));
  }

  function matchesFilter(node: UnsTagNode, q: string): boolean {
    if (!q) return true;
    const lower = q.toLowerCase();
    if (
      node.name.toLowerCase().includes(lower) ||
      node.opcUaNodeId.toLowerCase().includes(lower) ||
      node.sparkplugTopic.toLowerCase().includes(lower)
    ) {
      return true;
    }
    return Boolean(node.children?.some((c) => matchesFilter(c, q)));
  }

  function renderTree(node: UnsTagNode, depth = 0) {
    if (!matchesFilter(node, search.trim())) return null;
    const hasChildren = Boolean(node.children && node.children.length > 0);
    const isOpen = Boolean(expanded[node.id]) || Boolean(search.trim());
    const isSelected = selectedNode?.id === node.id;

    return (
      <div key={node.id} className="select-none">
        <div
          onClick={() => {
            setSelectedNode(node);
            if (hasChildren) toggleNode(node.id);
          }}
          style={{ paddingLeft: `${depth * 14 + 8}px` }}
          className={`flex items-center justify-between gap-2 py-1.5 pr-2.5 rounded-lg text-xs cursor-pointer transition ${
            isSelected ? "bg-primary/15 text-primary font-bold" : "hover:bg-muted/60"
          }`}
        >
          <div className="flex items-center gap-1.5 min-w-0">
            {hasChildren ? (
              isOpen ? (
                <ChevronDown className="h-3.5 w-3.5 shrink-0 text-muted-foreground" />
              ) : (
                <ChevronRight className="h-3.5 w-3.5 shrink-0 text-muted-foreground" />
              )
            ) : (
              <span className="w-3.5 shrink-0 text-center text-cyan-500">•</span>
            )}
            <Badge variant="outline" className="text-[9px] px-1 py-0 font-mono shrink-0">
              {node.level}
            </Badge>
            <span className="truncate">{node.name}</span>
          </div>

          <div className="flex items-center gap-2 shrink-0 font-mono">
            {node.level === "TAG" && (
              <span className="text-[11px] font-bold text-foreground">
                {String(node.value)} {node.unit}
              </span>
            )}
            <span
              className={`h-2 w-2 rounded-full ${
                node.quality === "GOOD"
                  ? "bg-emerald-500"
                  : node.quality === "UNCERTAIN"
                  ? "bg-amber-500"
                  : "bg-rose-500"
              }`}
              title={`Signal Quality: ${node.quality}`}
            />
          </div>
        </div>

        {hasChildren && isOpen && (
          <div>{node.children!.map((c) => renderTree(c, depth + 1))}</div>
        )}
      </div>
    );
  }

  return (
    <div className="space-y-5">
      {/* Broker Telemetry KPI Strip */}
      {data && (
        <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
          <div className="rounded-xl border bg-card p-3.5">
            <span className="text-[11px] text-muted-foreground font-semibold">Chuẩn Khung truyền UNS</span>
            <p className="text-sm font-extrabold mt-1 text-primary">{data.brokerStats.protocol}</p>
          </div>
          <div className="rounded-xl border bg-card p-3.5">
            <span className="text-[11px] text-muted-foreground font-semibold">Thông lượng Gói tin</span>
            <p className="text-xl font-extrabold font-mono mt-1 text-cyan-400">
              {data.brokerStats.msgPerSec} msg/sec
            </p>
          </div>
          <div className="rounded-xl border bg-card p-3.5">
            <span className="text-[11px] text-muted-foreground font-semibold">Độ trễ Mạng Nội bộ</span>
            <p className="text-xl font-extrabold font-mono mt-1 text-emerald-500">
              {data.brokerStats.internalLatencyMs} ms
            </p>
          </div>
          <div className="rounded-xl border bg-card p-3.5">
            <span className="text-[11px] text-muted-foreground font-semibold">Chất lượng Tín hiệu (GOOD)</span>
            <p className="text-xl font-extrabold font-mono mt-1">
              {data.brokerStats.goodQualityPct}% ({data.brokerStats.totalTags} Tags)
            </p>
          </div>
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        <Card className="lg:col-span-7">
          <CardHeader className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <CardTitle className="flex items-center gap-2 text-base">
                <FolderTree className="h-5 w-5 text-cyan-500" />
                Cây Dữ liệu Hợp nhất ISA-95 (Unified Namespace)
              </CardTitle>
              <CardDescription>
                Cấu trúc chuẩn Enterprise / Site / Area / Line / Asset / Tag cập nhật trực tiếp mỗi 2.5s
              </CardDescription>
            </div>
            <Button size="sm" variant="outline" onClick={() => void loadTree()}>
              <RefreshCw className="h-3.5 w-3.5" />
              Làm mới
            </Button>
          </CardHeader>
          <CardContent className="space-y-3">
            <div className="relative">
              <Search className="h-4 w-4 text-muted-foreground absolute left-3 top-2.5" />
              <Input
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Tìm theo tên Tag, OPC-UA NodeID hoặc Sparkplug Topic..."
                className="pl-9 h-9 text-xs"
              />
            </div>

            <div className="rounded-xl border bg-muted/15 p-2.5 max-h-[470px] overflow-y-auto space-y-0.5">
              {data ? (
                renderTree(data.tree)
              ) : (
                <p className="text-xs text-muted-foreground py-8 text-center">
                  Đang đồng bộ cây dữ liệu ISA-95 UNS...
                </p>
              )}
            </div>
          </CardContent>
        </Card>

        <Card className="lg:col-span-5">
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-base">
              <Radio className="h-4 w-4 text-emerald-500" />
              Tag Inspector (OPC-UA / Sparkplug B)
            </CardTitle>
            <CardDescription>
              Chi tiết NodeID, Topic phân cấp và chất lượng truyền thông công nghiệp
            </CardDescription>
          </CardHeader>
          <CardContent>
            {selectedNode ? (
              <div className="space-y-3 text-xs">
                <div className="flex items-center justify-between gap-2">
                  <Badge variant="default">{selectedNode.level}</Badge>
                  <Badge
                    variant={
                      selectedNode.quality === "GOOD"
                        ? "success"
                        : selectedNode.quality === "UNCERTAIN"
                        ? "warning"
                        : "destructive"
                    }
                  >
                    {selectedNode.quality === "GOOD" ? (
                      <CheckCircle2 className="h-3 w-3 mr-1" />
                    ) : (
                      <AlertTriangle className="h-3 w-3 mr-1" />
                    )}
                    {selectedNode.quality}
                  </Badge>
                </div>

                <div>
                  <span className="text-muted-foreground">Tên nút / Tag:</span>
                  <p className="font-bold text-sm mt-0.5">{selectedNode.name}</p>
                </div>

                {selectedNode.level === "TAG" && (
                  <div className="rounded-xl border bg-muted/30 p-3">
                    <span className="text-muted-foreground">Giá trị Thời gian thực:</span>
                    <p className="text-2xl font-extrabold font-mono text-primary mt-0.5">
                      {String(selectedNode.value)} {selectedNode.unit}
                    </p>
                  </div>
                )}

                <div className="space-y-1">
                  <span className="text-muted-foreground font-semibold">OPC-UA NodeID:</span>
                  <div className="flex items-center gap-2">
                    <code className="flex-1 rounded-lg border bg-slate-950 text-cyan-300 px-2.5 py-2 font-mono text-[11px] break-all">
                      {selectedNode.opcUaNodeId}
                    </code>
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() => {
                        void navigator.clipboard.writeText(selectedNode.opcUaNodeId);
                        toast("Đã sao chép OPC-UA NodeID!", "success");
                      }}
                    >
                      <Copy className="h-3.5 w-3.5" />
                    </Button>
                  </div>
                </div>

                <div className="space-y-1">
                  <span className="text-muted-foreground font-semibold">MQTT Sparkplug B Topic:</span>
                  <div className="flex items-center gap-2">
                    <code className="flex-1 rounded-lg border bg-slate-950 text-emerald-300 px-2.5 py-2 font-mono text-[11px] break-all">
                      {selectedNode.sparkplugTopic}
                    </code>
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() => {
                        void navigator.clipboard.writeText(selectedNode.sparkplugTopic);
                        toast("Đã sao chép Sparkplug B Topic!", "success");
                      }}
                    >
                      <Copy className="h-3.5 w-3.5" />
                    </Button>
                  </div>
                </div>

                <div className="space-y-1">
                  <span className="text-muted-foreground font-semibold">Khung tin JSON Chuẩn hóa:</span>
                  <pre className="rounded-xl border bg-slate-950 text-slate-200 p-3 font-mono text-[11px] overflow-x-auto">
                    {JSON.stringify(
                      {
                        timestamp: selectedNode.updatedAt,
                        nodeId: selectedNode.opcUaNodeId,
                        topic: selectedNode.sparkplugTopic,
                        value: selectedNode.value ?? "BRANCH",
                        unit: selectedNode.unit ?? null,
                        quality: selectedNode.quality,
                      },
                      null,
                      2
                    )}
                  </pre>
                </div>
              </div>
            ) : null}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
