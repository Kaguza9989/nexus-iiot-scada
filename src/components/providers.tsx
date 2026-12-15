"use client";

import * as React from "react";
import { ThemeProvider as NextThemesProvider, useTheme } from "next-themes";
import { Moon, Sun, CheckCircle2, AlertTriangle, Info, X } from "lucide-react";
import { LanguageProvider } from "@/components/i18n-context";

export function ThemeProvider({ children }: { children: React.ReactNode }) {
  return (
    <NextThemesProvider attribute="class" defaultTheme="dark" enableSystem>
      <LanguageProvider>{children}</LanguageProvider>
    </NextThemesProvider>
  );
}

export function ThemeToggle() {
  const { resolvedTheme, setTheme } = useTheme();
  const [mounted, setMounted] = React.useState(false);

  React.useEffect(() => {
    setMounted(true);
  }, []);

  if (!mounted) {
    return (
      <button
        type="button"
        aria-label="Chuyển giao diện"
        className="h-9 w-9 rounded-xl border bg-background flex items-center justify-center"
      >
        <Sun className="h-4 w-4 text-muted-foreground" />
      </button>
    );
  }

  const isDark = resolvedTheme === "dark";

  return (
    <button
      type="button"
      onClick={() => setTheme(isDark ? "light" : "dark")}
      title={isDark ? "Chế độ Sáng" : "Chế độ Phòng điều khiển Tối"}
      className="h-9 w-9 rounded-xl border bg-background hover:bg-accent flex items-center justify-center transition cursor-pointer"
    >
      {isDark ? (
        <Sun className="h-4 w-4 text-amber-400" />
      ) : (
        <Moon className="h-4 w-4 text-slate-700" />
      )}
    </button>
  );
}

export interface ToastItem {
  id: string;
  message: string;
  type: "success" | "warning" | "info";
}

const ToastContext = React.createContext<{
  toast: (message: string, type?: "success" | "warning" | "info") => void;
}>({
  toast: () => {},
});

export function ToastProvider({ children }: { children: React.ReactNode }) {
  const [items, setItems] = React.useState<ToastItem[]>([]);

  const toast = React.useCallback(
    (message: string, type: "success" | "warning" | "info" = "success") => {
      const id = `${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
      setItems((prev) => [...prev, { id, message, type }]);
      setTimeout(() => {
        setItems((prev) => prev.filter((item) => item.id !== id));
      }, 3600);
    },
    []
  );

  return (
    <ToastContext.Provider value={{ toast }}>
      {children}
      <div className="fixed bottom-4 right-4 z-[100] flex flex-col gap-2.5 max-w-md pointer-events-none no-print">
        {items.map((item) => (
          <div
            key={item.id}
            className={`pointer-events-auto flex items-center gap-3 rounded-xl border border-l-4 px-4 py-3 text-sm font-medium shadow-2xl backdrop-blur-xl ${
              item.type === "warning"
                ? "border-rose-500/40 border-l-rose-500 bg-slate-950/90 text-rose-100"
                : item.type === "info"
                ? "border-cyan-500/40 border-l-cyan-400 bg-slate-950/90 text-slate-100"
                : "border-emerald-500/40 border-l-emerald-400 bg-slate-950/90 text-slate-100"
            }`}
          >
            {item.type === "warning" ? (
              <AlertTriangle className="h-4 w-4 text-rose-400 shrink-0" />
            ) : item.type === "info" ? (
              <Info className="h-4 w-4 text-cyan-400 shrink-0" />
            ) : (
              <CheckCircle2 className="h-4 w-4 text-emerald-400 shrink-0" />
            )}
            <span className="flex-1">{item.message}</span>
            <button
              type="button"
              onClick={() => setItems((prev) => prev.filter((x) => x.id !== item.id))}
              className="opacity-70 hover:opacity-100 cursor-pointer"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        ))}
      </div>
    </ToastContext.Provider>
  );
}

export function useToast() {
  return React.useContext(ToastContext);
}
