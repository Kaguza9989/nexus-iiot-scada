"use client";

import * as React from "react";
import {
  Bot,
  Send,
  X,
  KeyRound,
  Sparkles,
  Loader2,
  Copy,
  CheckCircle2,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { useToast } from "@/components/providers";

interface ChatMessage {
  id: string;
  role: "user" | "assistant";
  content: string;
  engine?: string;
}

const QUICK_PROMPTS = [
  "Phân tích tình trạng nhà máy hiện tại",
  "Tại sao động cơ MTR-01 tăng nhiệt?",
  "Tối ưu tiết kiệm điện ca này thế nào?",
  "Soạn Biên bản báo cáo sự cố kỹ thuật",
];

export function CopilotWidget() {
  const { toast } = useToast();
  const [open, setOpen] = React.useState(false);
  const [showKeyBox, setShowKeyBox] = React.useState(false);
  const [apiKey, setApiKey] = React.useState("");
  const [input, setInput] = React.useState("");
  const [loading, setLoading] = React.useState(false);
  const [interactionId, setInteractionId] = React.useState<string | undefined>(undefined);
  const [messages, setMessages] = React.useState<ChatMessage[]>([
    {
      id: "welcome",
      role: "assistant",
      engine: "LOCAL_CONTEXT_AI",
      content:
        "Xin chào Kỹ sư! Tôi là **NEXUS AI Copilot**. Tôi đang kết nối trực tiếp với luồng Telemetry 1s của Nhà máy VSIP-02 (và sẵn sàng dùng **Gemini 4 Hydrogen** khi có API Key). Bạn cần phân tích thông số hay soạn biên bản gì?",
    },
  ]);

  React.useEffect(() => {
    try {
      const saved = window.localStorage.getItem("nexus_gemini_api_key");
      if (saved) setApiKey(saved);
    } catch {
      // ignore storage restriction
    }
  }, []);

  function saveApiKey(val: string) {
    setApiKey(val);
    try {
      if (val.trim()) {
        window.localStorage.setItem("nexus_gemini_api_key", val.trim());
      } else {
        window.localStorage.removeItem("nexus_gemini_api_key");
      }
    } catch {
      // ignore
    }
  }

  async function sendMessage(text: string) {
    const clean = text.trim();
    if (!clean || loading) return;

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
          previousInteractionId: interactionId,
        }),
      });
      const json = (await res.json()) as {
        answer?: string;
        engine?: string;
        interactionId?: string;
        error?: string;
      };
      if (!res.ok || !json.answer) {
        toast(json.error || "Không thể kết nối NEXUS AI Copilot.", "warning");
        return;
      }
      if (json.interactionId) {
        setInteractionId(json.interactionId);
      }
      setMessages((prev) => [
        ...prev,
        {
          id: `a-${Date.now()}`,
          role: "assistant",
          content: json.answer!,
          engine: json.engine,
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
          <span>NEXUS AI Copilot</span>
        </button>
      )}

      {/* Slide-up Chat Panel */}
      {open && (
        <div className="fixed bottom-4 right-4 z-[85] w-[calc(100vw-2rem)] sm:w-[440px] h-[590px] max-h-[85vh] rounded-2xl border border-cyan-500/40 bg-slate-950/95 backdrop-blur-xl shadow-2xl flex flex-col overflow-hidden">
          <div className="p-4 border-b border-slate-800 flex items-center justify-between gap-2 bg-slate-900/80">
            <div className="flex items-center gap-2.5">
              <div className="h-9 w-9 rounded-xl bg-gradient-to-br from-cyan-500 to-indigo-600 flex items-center justify-center text-white">
                <Sparkles className="h-4 w-4" />
              </div>
              <div>
                <div className="flex items-center gap-1.5">
                  <span className="font-extrabold text-sm text-white">NEXUS AI Copilot</span>
                  <Badge variant="default" className="text-[9px] px-1.5 py-0">
                    {apiKey.trim() ? "Gemini 4" : "Context AI"}
                  </Badge>
                </div>
                <p className="text-[11px] text-slate-400">Trợ lý Điều hành LLM &amp; Chẩn đoán IIoT</p>
              </div>
            </div>

            <div className="flex items-center gap-1">
              <button
                type="button"
                onClick={() => setShowKeyBox((p) => !p)}
                title="Cấu hình Gemini API Key"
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
                <span className="font-bold text-slate-300">Google Gemini API Key (Tùy chọn):</span>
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
                placeholder="Dán GEMINI_API_KEY (để trống sẽ dùng Local Context AI)"
                className="h-8 text-xs font-mono"
              />
            </div>
          )}

          {/* Messages */}
          <div className="flex-1 overflow-y-auto p-4 space-y-3 text-xs">
            {messages.map((m) => (
              <div
                key={m.id}
                className={`flex flex-col ${
                  m.role === "user" ? "items-end" : "items-start"
                }`}
              >
                <div
                  className={`max-w-[90%] rounded-2xl px-3.5 py-2.5 leading-relaxed whitespace-pre-wrap ${
                    m.role === "user"
                      ? "bg-cyan-500 text-slate-950 font-semibold"
                      : "bg-slate-900 border border-slate-800 text-slate-100"
                  }`}
                >
                  {m.content}
                </div>
                {m.role === "assistant" && (
                  <div className="flex items-center gap-2 mt-1 px-1 text-[10px] text-slate-500">
                    <span>{m.engine === "GEMINI_4_HYDROGEN" ? "Gemini 4 Hydrogen" : "Local Telemetry AI"}</span>
                    <button
                      type="button"
                      onClick={() => {
                        void navigator.clipboard.writeText(m.content);
                        toast("Đã sao chép phản hồi AI!", "success");
                      }}
                      className="inline-flex items-center gap-1 hover:text-cyan-400 cursor-pointer"
                    >
                      <Copy className="h-2.5 w-2.5" /> Copy
                    </button>
                  </div>
                )}
              </div>
            ))}
            {loading && (
              <div className="flex items-center gap-2 text-xs text-cyan-400">
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
                Đang đọc Telemetry &amp; phân tích...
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
              placeholder="Hỏi AI về nhiệt độ, điện năng, sự cố..."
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
