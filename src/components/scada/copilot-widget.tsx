"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import {
  Bot,
  Send,
  X,
  KeyRound,
  Sparkles,
  Loader2,
  Copy,
  CheckCircle2,
  AlertTriangle,
  Zap,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { useToast } from "@/components/providers";

interface ExecutedAction {
  tool: string;
  label: string;
  ok: boolean;
  detail: string;
}

interface UiAction {
  navigateTo?: string;
  wallboardMode?: boolean;
  selectDevice?: string;
  openDrawer?: "SHIFT_HANDOVER" | "AI_ADVISOR" | "COMMAND_PALETTE" | "CLOSE_ALL";
  toggleSound?: boolean;
}

interface ChatMessage {
  id: string;
  role: "user" | "assistant";
  content: string;
  engine?: string;
  executedActions?: ExecutedAction[];
}

const QUICK_PROMPTS = [
  "Mở van làm mát VLV-01 100%",
  "Bật PID tự động 60°C",
  "Phân tích tình trạng nhà máy",
  "Chuyển biểu giá điện cao điểm",
];

function renderInlineMarkdown(text: string): React.ReactNode[] {
  // Split on **bold** or `inline code` tokens cleanly without exposing raw **
  const tokens = text.split(/(\*\*[^*]+\*\*|`[^`]+`)/g);
  return tokens.map((token, idx) => {
    if (token.startsWith("**") && token.endsWith("**") && token.length > 4) {
      return (
        <strong key={idx} className="font-bold text-white">
          {token.slice(2, -2)}
        </strong>
      );
    }
    if (token.startsWith("`") && token.endsWith("`") && token.length > 2) {
      return (
        <code
          key={idx}
          className="px-1 py-0.5 rounded bg-slate-800 text-cyan-300 font-mono text-[11px]"
        >
          {token.slice(1, -1)}
        </code>
      );
    }
    return <React.Fragment key={idx}>{token}</React.Fragment>;
  });
}

function FormattedMessage({ content }: { content: string }) {
  const lines = content.replace(/\r\n/g, "\n").split("\n");

  return (
    <div className="space-y-1.5">
      {lines.map((rawLine, idx) => {
        const line = rawLine.trim();
        if (!line) {
          return <div key={idx} className="h-1" />;
        }

        if (/^(?:---|\*\*\*|___)$/.test(line)) {
          return <hr key={idx} className="border-slate-800 my-1.5" />;
        }

        const headingMatch = line.match(/^#{1,3}\s+(.+)$/);
        if (headingMatch) {
          return (
            <p
              key={idx}
              className="font-extrabold text-[13px] text-cyan-300 pt-1 first:pt-0"
            >
              {renderInlineMarkdown(headingMatch[1]!)}
            </p>
          );
        }

        const bulletMatch = line.match(/^(?:[-*•])\s+(.+)$/);
        if (bulletMatch) {
          return (
            <div key={idx} className="flex items-start gap-2 pl-1">
              <span className="mt-1.5 h-1.5 w-1.5 rounded-full bg-cyan-400 shrink-0" />
              <span className="flex-1 text-slate-200">
                {renderInlineMarkdown(bulletMatch[1]!)}
              </span>
            </div>
          );
        }

        const numberedMatch = line.match(/^(\d+\.)\s+(.+)$/);
        if (numberedMatch) {
          return (
            <div key={idx} className="flex items-start gap-2 pl-1">
              <span className="font-mono font-bold text-cyan-400 shrink-0">
                {numberedMatch[1]}
              </span>
              <span className="flex-1 text-slate-200">
                {renderInlineMarkdown(numberedMatch[2]!)}
              </span>
            </div>
          );
        }

        return (
          <p key={idx} className="text-slate-100">
            {renderInlineMarkdown(line)}
          </p>
        );
      })}
    </div>
  );
}

export function CopilotWidget({
  open: controlledOpen,
  onOpenChange,
}: {
  open?: boolean;
  onOpenChange?: (open: boolean) => void;
} = {}) {
  const router = useRouter();
  const { toast } = useToast();
  const [internalOpen, setInternalOpen] = React.useState(false);
  const open = controlledOpen !== undefined ? controlledOpen : internalOpen;

  const setOpen = React.useCallback(
    (next: boolean) => {
      if (onOpenChange) {
        onOpenChange(next);
      } else {
        setInternalOpen(next);
      }
    },
    [onOpenChange]
  );

  const [showKeyBox, setShowKeyBox] = React.useState(false);
  const [apiKey, setApiKey] = React.useState("");
  const [input, setInput] = React.useState("");
  const [loading, setLoading] = React.useState(false);
  const scrollRef = React.useRef<HTMLDivElement | null>(null);
  const [messages, setMessages] = React.useState<ChatMessage[]>([
    {
      id: "welcome",
      role: "assistant",
      engine: "ARIA_LIVE_LLM",
      content:
        "Xin chào Kỹ sư trực ca! Tôi là ARIA — Trợ lý Kỹ thuật & Chẩn đoán vận hành hệ thống VSIP-02. Dữ liệu cảm biến toàn nhà máy đang được đồng bộ thời gian thực, bạn cần kiểm tra thiết bị, phân tích cảnh báo hay trích xuất biên bản kỹ thuật?",
    },
  ]);

  React.useEffect(() => {
    try {
      const saved = window.localStorage.getItem("nexus_aria_api_key");
      if (saved) setApiKey(saved);
    } catch {
      // ignore storage restriction
    }
  }, []);

  React.useEffect(() => {
    if (scrollRef.current) {
      scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
    }
  }, [messages, loading, open]);

  function saveApiKey(val: string) {
    setApiKey(val);
    try {
      if (val.trim()) {
        window.localStorage.setItem("nexus_aria_api_key", val.trim());
      } else {
        window.localStorage.removeItem("nexus_aria_api_key");
      }
    } catch {
      // ignore
    }
  }

  async function sendMessage(text: string) {
    const clean = text.trim();
    if (!clean || loading) return;

    const history = messages
      .filter((m) => m.id !== "welcome")
      .slice(-6)
      .map((m) => ({ role: m.role, content: m.content }));

    const userMsg: ChatMessage = {
      id: `u-${Date.now()}`,
      role: "user",
      content: clean,
    };
    setMessages((prev) => [...prev, userMsg]);
    setInput("");
    setLoading(true);

    try {
      const res = await fetch("/api/ai/copilot", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          message: clean,
          apiKey: apiKey.trim() || undefined,
          history,
        }),
      });
      const json = (await res.json()) as {
        answer?: string;
        engine?: string;
        executedActions?: ExecutedAction[];
        uiActions?: UiAction[];
        error?: string;
      };
      if (!res.ok || !json.answer) {
        toast(json.error || "Không thể kết nối Trợ lý Kỹ thuật ARIA.", "warning");
        return;
      }

      if (json.executedActions && json.executedActions.length > 0) {
        const okCount = json.executedActions.filter((a) => a.ok).length;
        const failCount = json.executedActions.length - okCount;
        if (okCount > 0) {
          toast(
            `ARIA đã thực thi ${okCount} lệnh${failCount > 0 ? ` (${failCount} bị từ chối)` : ""}!`,
            failCount > 0 ? "warning" : "success"
          );
        } else {
          toast(json.executedActions[0]?.detail || "Lệnh bị từ chối.", "warning");
        }
        window.dispatchEvent(
          new CustomEvent("nexus-aria-action", { detail: json.executedActions })
        );
        router.refresh();
      }

      if (json.uiActions && json.uiActions.length > 0) {
        for (const ui of json.uiActions) {
          if (ui.navigateTo) {
            router.push(ui.navigateTo);
          }
          if (ui.wallboardMode !== undefined) {
            window.dispatchEvent(
              new CustomEvent("nexus-set-wallboard", { detail: ui.wallboardMode })
            );
          }
          if (ui.selectDevice) {
            window.dispatchEvent(
              new CustomEvent("nexus-select-device", { detail: ui.selectDevice })
            );
          }
          if (ui.openDrawer) {
            window.dispatchEvent(
              new CustomEvent("nexus-open-drawer", { detail: ui.openDrawer })
            );
          }
          if (ui.toggleSound !== undefined) {
            window.dispatchEvent(
              new CustomEvent("nexus-set-sound", { detail: ui.toggleSound })
            );
          }
        }
      }

      setMessages((prev) => [
        ...prev,
        {
          id: `a-${Date.now()}`,
          role: "assistant",
          content: json.answer!,
          engine: json.engine,
          executedActions: json.executedActions,
        },
      ]);
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="no-print">
      {/* Floating Launcher */}
      {!open && (
        <button
          type="button"
          onClick={() => setOpen(true)}
          className="fixed bottom-5 right-5 z-[60] flex items-center gap-2.5 rounded-full border border-cyan-400/50 bg-slate-950/90 backdrop-blur-xl px-4 py-3 text-xs font-extrabold text-white shadow-2xl glow-cyan hover:scale-105 transition cursor-pointer"
        >
          <span className="h-2.5 w-2.5 rounded-full bg-emerald-400 animate-pulse" />
          <Bot className="h-4 w-4 text-cyan-400" />
          <span>Trợ lý Kỹ thuật ARIA</span>
        </button>
      )}

      {/* Slide-up Chat Panel */}
      {open && (
        <div className="fixed bottom-4 right-4 z-[85] w-[calc(100vw-2rem)] sm:w-[440px] h-[590px] max-h-[85vh] rounded-2xl border border-cyan-500/40 bg-slate-950/95 backdrop-blur-xl shadow-2xl flex flex-col overflow-hidden">
          <div className="p-4 border-b border-slate-800 flex items-center justify-between gap-2 bg-slate-900/80">
            <div className="flex items-center gap-2.5">
              <div className="h-9 w-9 rounded-xl bg-gradient-to-br from-cyan-500 to-indigo-600 flex items-center justify-center text-white shrink-0">
                <Sparkles className="h-4 w-4" />
              </div>
              <div>
                <div className="flex items-center gap-1.5 flex-wrap">
                  <span className="font-extrabold text-sm text-white">
                    ARIA — Trợ lý Kỹ thuật Nhà máy
                  </span>
                  <Badge variant="success" className="text-[9px] px-1.5 py-0">
                    Trực tuyến
                  </Badge>
                </div>
                <p className="text-[11px] text-slate-400">
                  Chẩn đoán Vận hành &amp; Phân tích Cảm biến Thời gian thực
                </p>
              </div>
            </div>

            <div className="flex items-center gap-1 shrink-0">
              <button
                type="button"
                onClick={() => setShowKeyBox((p) => !p)}
                title="Cấu hình API Key tùy chỉnh"
                className={`p-2 rounded-lg text-xs cursor-pointer transition ${
                  apiKey.trim()
                    ? "text-emerald-400 bg-emerald-500/10"
                    : "text-slate-400 hover:bg-slate-800"
                }`}
              >
                <KeyRound className="h-4 w-4" />
              </button>
              <button
                type="button"
                onClick={() => setOpen(false)}
                className="p-2 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
          </div>

          {showKeyBox && (
            <div className="p-3 border-b border-slate-800 bg-slate-900/60 space-y-1.5 text-xs">
              <div className="flex items-center justify-between">
                <span className="font-bold text-slate-300">
                  Cấu hình API Key tùy chỉnh (Tùy chọn):
                </span>
                {apiKey.trim() && (
                  <span className="text-emerald-400 inline-flex items-center gap-1 text-[11px]">
                    <CheckCircle2 className="h-3 w-3" /> Đã lưu trên trình duyệt
                  </span>
                )}
              </div>
              <Input
                type="password"
                value={apiKey}
                onChange={(e) => saveApiKey(e.target.value)}
                placeholder="Để trống để sử dụng kết nối máy chủ nhà máy"
                className="h-8 text-xs font-mono"
              />
            </div>
          )}

          {/* Messages */}
          <div ref={scrollRef} className="flex-1 overflow-y-auto p-4 space-y-3 text-xs">
            {messages.map((m) => (
              <div
                key={m.id}
                className={`flex flex-col ${
                  m.role === "user" ? "items-end" : "items-start"
                }`}
              >
                <div
                  className={`max-w-[90%] rounded-2xl px-3.5 py-2.5 leading-relaxed ${
                    m.role === "user"
                      ? "bg-cyan-500 text-slate-950 font-semibold whitespace-pre-wrap"
                      : "bg-slate-900 border border-slate-800 text-slate-100"
                  }`}
                >
                  {m.role === "assistant" && m.executedActions && m.executedActions.length > 0 && (
                    <div className="mb-2.5 flex flex-wrap gap-1.5 pb-2 border-b border-slate-800/80">
                      {m.executedActions.map((act, aIdx) => (
                        <span
                          key={aIdx}
                          className={`inline-flex items-center gap-1 rounded-md px-2 py-0.5 text-[10px] font-bold border ${
                            act.ok
                              ? "bg-emerald-500/15 border-emerald-500/40 text-emerald-300"
                              : "bg-rose-500/15 border-rose-500/40 text-rose-300"
                          }`}
                        >
                          {act.ok ? (
                            <Zap className="h-2.5 w-2.5 shrink-0" />
                          ) : (
                            <AlertTriangle className="h-2.5 w-2.5 shrink-0" />
                          )}
                          {act.label}
                        </span>
                      ))}
                    </div>
                  )}
                  {m.role === "assistant" ? (
                    <FormattedMessage content={m.content} />
                  ) : (
                    m.content
                  )}
                </div>
                {m.role === "assistant" && (
                  <div className="flex items-center gap-2 mt-1 px-1 text-[10px] text-slate-500">
                    <span>ARIA • Đồng bộ cảm biến trực tiếp</span>
                    <button
                      type="button"
                      onClick={() => {
                        void navigator.clipboard.writeText(m.content);
                        toast("Đã sao chép phản hồi từ ARIA!", "success");
                      }}
                      className="inline-flex items-center gap-1 hover:text-cyan-400 cursor-pointer"
                    >
                      <Copy className="h-2.5 w-2.5" /> Sao chép
                    </button>
                  </div>
                )}
              </div>
            ))}
            {loading && (
              <div className="flex items-center gap-2 text-xs text-cyan-400">
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ARIA đang đọc thông số cảm biến &amp; phân tích...
              </div>
            )}
          </div>

          {/* Quick Prompt Chips */}
          <div className="px-3 py-2 border-t border-slate-800/80 flex gap-1.5 overflow-x-auto bg-slate-900/40">
            {QUICK_PROMPTS.map((q) => (
              <button
                key={q}
                type="button"
                disabled={loading}
                onClick={() => void sendMessage(q)}
                className="shrink-0 px-2.5 py-1 rounded-full border border-slate-700 bg-slate-900 hover:border-cyan-500/60 hover:text-cyan-300 text-[11px] text-slate-300 cursor-pointer transition"
              >
                {q}
              </button>
            ))}
          </div>

          {/* Input Form */}
          <form
            onSubmit={(e) => {
              e.preventDefault();
              void sendMessage(input);
            }}
            className="p-3 border-t border-slate-800 flex items-center gap-2 bg-slate-950"
          >
            <Input
              value={input}
              onChange={(e) => setInput(e.target.value)}
              placeholder="Hỏi ARIA về nhiệt độ, điện năng, sự cố..."
              className="h-9 text-xs"
            />
            <Button type="submit" size="sm" disabled={loading || !input.trim()}>
              <Send className="h-3.5 w-3.5" />
            </Button>
          </form>
        </div>
      )}
    </div>
  );
}
