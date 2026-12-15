"use client";

import * as React from "react";
import type { PlantSnapshot } from "@/server/engine/plant-engine";
import { useToast } from "@/components/providers";

export type StreamConnectionStatus =
  | "CONNECTING"
  | "LIVE"
  | "RECONNECTING"
  | "DISCONNECTED";

interface TelemetryStreamContextValue {
  snapshot: PlantSnapshot | null;
  status: StreamConnectionStatus;
  retryCount: number;
  lastMessageAt: number | null;
  reconnectNow: () => void;
  pushSnapshot: (next: PlantSnapshot) => void;
}

const TelemetryStreamContext = React.createContext<TelemetryStreamContextValue>({
  snapshot: null,
  status: "CONNECTING",
  retryCount: 0,
  lastMessageAt: null,
  reconnectNow: () => {},
  pushSnapshot: () => {},
});

const STALE_TIMEOUT_MS = 10_000;
const MAX_BACKOFF_MS = 15_000;

export function TelemetryStreamProvider({
  initialSnapshot = null,
  children,
}: {
  initialSnapshot?: PlantSnapshot | null;
  children: React.ReactNode;
}) {
  const { toast } = useToast();
  const [snapshot, setSnapshot] = React.useState<PlantSnapshot | null>(initialSnapshot);
  const [status, setStatus] = React.useState<StreamConnectionStatus>("CONNECTING");
  const [retryCount, setRetryCount] = React.useState(0);
  const [lastMessageAt, setLastMessageAt] = React.useState<number | null>(null);

  const esRef = React.useRef<EventSource | null>(null);
  const retryTimerRef = React.useRef<ReturnType<typeof setTimeout> | null>(null);
  const watchdogRef = React.useRef<ReturnType<typeof setInterval> | null>(null);
  const retriesRef = React.useRef(0);
  const lastMsgRef = React.useRef<number>(Date.now());
  const connectStartedAtRef = React.useRef<number>(Date.now());
  const mountedRef = React.useRef(true);
  const hadConnectedOnceRef = React.useRef(false);
  const notifiedOfflineRef = React.useRef(false);

  const clearTimers = React.useCallback(() => {
    if (retryTimerRef.current) {
      clearTimeout(retryTimerRef.current);
      retryTimerRef.current = null;
    }
  }, []);

  const closeSource = React.useCallback(() => {
    if (esRef.current) {
      esRef.current.onopen = null;
      esRef.current.onmessage = null;
      esRef.current.onerror = null;
      esRef.current.close();
      esRef.current = null;
    }
  }, []);

  const fetchInitialSnapshot = React.useCallback(async () => {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 5000);
    try {
      const res = await fetch("/api/telemetry/snapshot", {
        cache: "no-store",
        signal: controller.signal,
      });
      if (res.ok && mountedRef.current) {
        const json = (await res.json()) as { snapshot?: PlantSnapshot };
        if (json.snapshot) {
          lastMsgRef.current = Date.now();
          setLastMessageAt(lastMsgRef.current);
          setSnapshot((prev) => prev ?? json.snapshot!);
        }
      }
    } catch {
      // ignore; SSE retry handles recovery
    } finally {
      clearTimeout(timer);
    }
  }, []);

  const connect = React.useCallback(() => {
    if (!mountedRef.current) return;
    clearTimers();
    closeSource();

    if (typeof navigator !== "undefined" && navigator.onLine === false) {
      setStatus("DISCONNECTED");
      return;
    }

    connectStartedAtRef.current = Date.now();
    setStatus(retriesRef.current > 0 ? "RECONNECTING" : "CONNECTING");

    const es = new EventSource("/api/telemetry/stream");
    esRef.current = es;

    es.onopen = () => {
      if (!mountedRef.current) return;
      const wasDisconnected =
        hadConnectedOnceRef.current && (retriesRef.current > 0 || notifiedOfflineRef.current);
      hadConnectedOnceRef.current = true;
      retriesRef.current = 0;
      notifiedOfflineRef.current = false;
      lastMsgRef.current = Date.now();
      setRetryCount(0);
      setStatus("LIVE");
      if (wasDisconnected) {
        toast("Đã khôi phục kết nối Telemetry Realtime!", "success");
      }
    };

    es.onmessage = (event) => {
      if (!mountedRef.current) return;
      try {
        const next = JSON.parse(event.data) as PlantSnapshot;
        lastMsgRef.current = Date.now();
        setLastMessageAt(lastMsgRef.current);
        setSnapshot(next);
        setStatus("LIVE");
        if (retriesRef.current > 0) {
          retriesRef.current = 0;
          setRetryCount(0);
        }
      } catch {
        // Ignore keepalive or malformed frame
      }
    };

    es.onerror = () => {
      if (!mountedRef.current) return;
      closeSource();

      const nextRetry = retriesRef.current + 1;
      retriesRef.current = nextRetry;
      setRetryCount(nextRetry);

      const offline = typeof navigator !== "undefined" && navigator.onLine === false;
      if (offline || nextRetry >= 4) {
        setStatus("DISCONNECTED");
        if (!notifiedOfflineRef.current) {
          notifiedOfflineRef.current = true;
          toast("Mất kết nối luồng Telemetry Realtime. Hệ thống đang thử kết nối lại...", "warning");
        }
      } else {
        setStatus("RECONNECTING");
      }

      const delayMs = Math.min(MAX_BACKOFF_MS, 1000 * Math.pow(2, Math.min(4, nextRetry - 1)));
      clearTimers();
      retryTimerRef.current = setTimeout(() => {
        if (mountedRef.current) {
          connect();
        }
      }, delayMs);
    };
  }, [clearTimers, closeSource, toast]);

  const reconnectNow = React.useCallback(() => {
    retriesRef.current = 0;
    setRetryCount(0);
    connect();
  }, [connect]);

  const pushSnapshot = React.useCallback((next: PlantSnapshot) => {
    lastMsgRef.current = Date.now();
    setLastMessageAt(lastMsgRef.current);
    setSnapshot(next);
  }, []);

  React.useEffect(() => {
    mountedRef.current = true;
    void fetchInitialSnapshot();
    connect();

    const handleOnline = () => {
      if (!mountedRef.current) return;
      retriesRef.current = 0;
      setRetryCount(0);
      connect();
    };

    const handleOffline = () => {
      if (!mountedRef.current) return;
      clearTimers();
      closeSource();
      setStatus("DISCONNECTED");
      if (!notifiedOfflineRef.current) {
        notifiedOfflineRef.current = true;
        toast("Trình duyệt đã mất kết nối mạng. Tạm dừng luồng SCADA Realtime.", "warning");
      }
    };

    window.addEventListener("online", handleOnline);
    window.addEventListener("offline", handleOffline);

    watchdogRef.current = setInterval(() => {
      if (!mountedRef.current) return;
      if (typeof navigator !== "undefined" && navigator.onLine === false) {
        setStatus("DISCONNECTED");
        return;
      }
      const idleMs = Date.now() - lastMsgRef.current;
      const sinceConnectMs = Date.now() - connectStartedAtRef.current;
      if (esRef.current && idleMs > STALE_TIMEOUT_MS && sinceConnectMs > STALE_TIMEOUT_MS) {
        void fetchInitialSnapshot();
        connect();
      }
    }, 5000);

    return () => {
      mountedRef.current = false;
      clearTimers();
      closeSource();
      if (watchdogRef.current) {
        clearInterval(watchdogRef.current);
        watchdogRef.current = null;
      }
      window.removeEventListener("online", handleOnline);
      window.removeEventListener("offline", handleOffline);
    };
  }, [clearTimers, closeSource, connect, fetchInitialSnapshot, toast]);

  const value = React.useMemo(
    () => ({
      snapshot,
      status,
      retryCount,
      lastMessageAt,
      reconnectNow,
      pushSnapshot,
    }),
    [snapshot, status, retryCount, lastMessageAt, reconnectNow, pushSnapshot]
  );

  return (
    <TelemetryStreamContext.Provider value={value}>
      {children}
    </TelemetryStreamContext.Provider>
  );
}

export function useTelemetryStream() {
  return React.useContext(TelemetryStreamContext);
}
