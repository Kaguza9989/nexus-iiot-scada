"use client";

import * as React from "react";
import { Cpu, Copy, Send, CheckCircle2, Radio, Loader2, FolderTree } from "lucide-react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input, Select } from "@/components/ui/input";
import { useToast } from "@/components/providers";
import { UnsBrowser } from "@/components/hardware/uns-browser";

interface HardwareDeviceRow {
  id: string;
  deviceCode: string;
  name: string;
  zone: string;
  protocol: string;
  status: string;
  isHardwareLive: boolean;
  deviceToken: string;
}

const ESP32_CPP_CODE = `#include <WiFi.h>
#include <HTTPClient.h>
#include <ArduinoJson.h>

// 1. Cấu hình WiFi & Server NEXUS SCADA
const char* WIFI_SSID     = "VSIP02_IIOT_VLAN";
const char* WIFI_PASS     = "********";
const char* SERVER_URL    = "http://192.168.1.100:3000";
const char* DEVICE_TOKEN  = "<YOUR_ENV_GAS_DEVICE_TOKEN>"; // Lấy từ mục Danh sách Device Token (chỉ Director/Engineer)

const int PIN_RELAY_FAN   = 26; // Chân điều khiển Relay Quạt hút / Động cơ
const int PIN_MQ2_GAS     = 34; // Cảm biến khí CO / Khói (Analog ADC)

void setup() {
  Serial.begin(115200);
  pinMode(PIN_RELAY_FAN, OUTPUT);
  WiFi.begin(WIFI_SSID, WIFI_PASS);
  while (WiFi.status() != WL_CONNECTED) {
    delay(500);
    Serial.print(".");
  }
  Serial.println("\\n[NEXUS-EDGE] WiFi Connected!");
}

void loop() {
  if (WiFi.status() == WL_CONNECTED) {
    // A. Đọc cảm biến thật & Bắn Telemetry lên NEXUS SCADA (POST /api/edge/ingest)
    int adcVal = analogRead(PIN_MQ2_GAS);
    float coPpm = map(adcVal, 0, 4095, 2, 75);
    float nh3Ppm = coPpm * 0.45;

    HTTPClient http;
    http.begin(String(SERVER_URL) + "/api/edge/ingest");
    http.addHeader("Content-Type", "application/json");
    http.addHeader("x-device-token", DEVICE_TOKEN);

    StaticJsonDocument<256> doc;
    doc["coPpm"] = coPpm;
    doc["nh3Ppm"] = nh3Ppm;
    String payload;
    serializeJson(doc, payload);

    int code = http.POST(payload);
    Serial.printf("[INGEST] HTTP %d -> %s\\n", code, http.getString().c_str());
    http.end();

    // B. Nhận lệnh Điều khiển 2 chiều & E-STOP (GET /api/edge/command)
    HTTPClient cmdHttp;
    cmdHttp.begin(String(SERVER_URL) + "/api/edge/command");
    cmdHttp.addHeader("x-device-token", "<YOUR_FAN01_DEVICE_TOKEN>");
    if (cmdHttp.GET() == 200) {
      StaticJsonDocument<256> resDoc;
      deserializeJson(resDoc, cmdHttp.getString());
      bool eStop = resDoc["eStopActive"];
      bool fanOn = resDoc["controlState"]["powerOn"];
      digitalWrite(PIN_RELAY_FAN, (!eStop && fanOn) ? HIGH : LOW);
    }
    cmdHttp.end();
  }
  delay(2000); // Chu kỳ lấy mẫu 2 giây
}`;

export function HardwareIntegrationClient({
  devices,
  canManageEdge = false,
}: {
  devices: HardwareDeviceRow[];
  canManageEdge?: boolean;
}) {
  const { toast } = useToast();
  const [activeTab, setActiveTab] = React.useState<"UNS" | "SDK">("UNS");
  const [selectedToken, setSelectedToken] = React.useState(
    devices.find((d) => d.deviceCode === "ENV-GAS")?.deviceToken || devices[0]?.deviceToken || ""
  );
  const [coValue, setCoValue] = React.useState(14.5);
  const [tempValue, setTempValue] = React.useState(68.2);
  const [sending, setSending] = React.useState(false);
  const [lastResponse, setLastResponse] = React.useState<string | null>(null);

  function copyText(text: string, label: string) {
    void navigator.clipboard.writeText(text);
    toast(`Đã sao chép ${label}`, "success");
  }

  async function testHardwareIngest(e: React.FormEvent) {
    e.preventDefault();
    setSending(true);
    try {
      const target = devices.find((d) => d.deviceToken === selectedToken);
      const body =
        target?.deviceCode === "MTR-01"
          ? { temperatureC: Number(tempValue), vibrationMmS: 2.6 }
          : { coPpm: Number(coValue), nh3Ppm: Number((coValue * 0.45).toFixed(1)) };

      const res = await fetch("/api/edge/ingest", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "x-device-token": selectedToken,
        },
        body: JSON.stringify(body),
      });
      const json = await res.json();
      setLastResponse(JSON.stringify(json, null, 2));
      if (res.ok) {
        toast(`Đã nạp gói tin ESP32 thật cho ${target?.deviceCode}! Nhãn ESP32 LIVE đã bật trên Digital Twin.`, "success");
      } else {
        toast("Lỗi nạp gói tin phần cứng.", "warning");
      }
    } finally {
      setSending(false);
    }
  }

  return (
    <div className="space-y-6">
      <div>
        <Badge variant="default" className="mb-1">
          ISA-95 Unified Namespace • OPC-UA / Sparkplug B / Edge SDK
        </Badge>
        <h1 className="text-2xl font-extrabold">
          Không gian Dữ liệu Hợp nhất ISA-95 (UNS) &amp; Cổng Kết nối Thiết bị Trường
        </h1>
        <p className="text-sm text-muted-foreground">
          Giám sát cây phân cấp Tag chuẩn ISA-95 (<code className="font-mono text-primary">VSIP_CORP/BINH_DUONG_SITE02/...</code>) và tích hợp hai chiều với PLC / ESP32 qua <code className="font-mono">/api/edge/ingest</code>.
        </p>
      </div>

      <div className="flex items-center gap-2 flex-wrap border-b pb-3">
        <Button
          size="sm"
          variant={activeTab === "UNS" ? "default" : "outline"}
          onClick={() => setActiveTab("UNS")}
        >
          <FolderTree className="h-4 w-4" />
          Cây Dữ liệu ISA-95 (UNS)
        </Button>
        <Button
          size="sm"
          variant={activeTab === "SDK" ? "default" : "outline"}
          onClick={() => setActiveTab("SDK")}
        >
          <Cpu className="h-4 w-4" />
          Cổng Mở rộng Phần cứng (Edge SDK)
        </Button>
      </div>

      {activeTab === "UNS" ? (
        <UnsBrowser />
      ) : (
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Device Tokens & Simulator Tester */}
        <div className="lg:col-span-5 space-y-5">
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2 text-base">
                <Radio className="h-4 w-4 text-emerald-500" />
                Kiểm thử Gói tin Edge Telemetry (HTTP POST)
              </CardTitle>
              <CardDescription>
                Gửi gói tin chuẩn Edge Gateway để kiểm chứng luồng nạp telemetry &amp; trạng thái ESP32 LIVE trên sơ đồ P&amp;ID
              </CardDescription>
            </CardHeader>
            <CardContent>
              <form onSubmit={(e) => void testHardwareIngest(e)} className="space-y-3">
                <div>
                  <label className="text-xs font-bold uppercase text-muted-foreground">
                    Chọn Thiết bị &amp; Token
                  </label>
                  <Select
                    value={selectedToken}
                    onChange={(e) => setSelectedToken(e.target.value)}
                    className="mt-1"
                  >
                    {devices.map((d) => (
                      <option key={d.id} value={d.deviceToken}>
                        {d.deviceCode} — {d.name}
                      </option>
                    ))}
                  </Select>
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="text-xs font-bold uppercase text-muted-foreground">
                      Khí CO (ppm)
                    </label>
                    <Input
                      type="number"
                      step="0.1"
                      value={coValue}
                      onChange={(e) => setCoValue(Number(e.target.value))}
                      className="mt-1"
                    />
                  </div>
                  <div>
                    <label className="text-xs font-bold uppercase text-muted-foreground">
                      Nhiệt độ (°C)
                    </label>
                    <Input
                      type="number"
                      step="0.1"
                      value={tempValue}
                      onChange={(e) => setTempValue(Number(e.target.value))}
                      className="mt-1"
                    />
                  </div>
                </div>

                <Button type="submit" disabled={sending || !canManageEdge} className="w-full">
                  {sending ? <Loader2 className="h-4 w-4 animate-spin" /> : <Send className="h-4 w-4" />}
                  {canManageEdge ? "Bắn Gói tin Phần cứng lên SCADA" : "Chỉ Director / Engineer được gửi gói Edge"}
                </Button>
              </form>

              {lastResponse && (
                <pre className="mt-3 rounded-xl border bg-slate-950 text-emerald-400 p-3 text-[11px] font-mono overflow-x-auto max-h-48">
                  {lastResponse}
                </pre>
              )}
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle className="text-base">Danh sách Device Token</CardTitle>
            </CardHeader>
            <CardContent className="space-y-2 max-h-80 overflow-y-auto">
              {devices.map((d) => (
                <div key={d.id} className="rounded-xl border p-2.5 flex items-center justify-between gap-2 text-xs">
                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5">
                      <span className="font-mono font-bold text-primary">{d.deviceCode}</span>
                      {d.isHardwareLive && <Badge variant="success" className="text-[9px]">LIVE</Badge>}
                    </div>
                    <p className="font-mono text-[11px] text-muted-foreground truncate">{d.deviceToken}</p>
                  </div>
                  {canManageEdge ? (
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() => copyText(d.deviceToken, `Token ${d.deviceCode}`)}
                    >
                      <Copy className="h-3.5 w-3.5" />
                    </Button>
                  ) : (
                    <Badge variant="outline" className="text-[10px]">
                      Masked
                    </Badge>
                  )}
                </div>
              ))}
            </CardContent>
          </Card>
        </div>

        {/* Complete C++ Arduino/ESP32 Firmware */}
        <Card className="lg:col-span-7">
          <CardHeader className="flex flex-row items-center justify-between gap-4">
            <div>
              <CardTitle className="flex items-center gap-2">
                <Cpu className="h-5 w-5 text-cyan-500" />
                Mã nguồn Firmware C++ Arduino / ESP32 Hoàn chỉnh
              </CardTitle>
              <CardDescription>
                Hỗ trợ đọc cảm biến thực tế + nhận lệnh điều khiển Relay 2 chiều &amp; tín hiệu E-STOP
              </CardDescription>
            </div>
            <Button
              size="sm"
              variant="outline"
              onClick={() => copyText(ESP32_CPP_CODE, "Code Firmware ESP32")}
            >
              <CheckCircle2 className="h-3.5 w-3.5 text-emerald-500" />
              Copy Code C++
            </Button>
          </CardHeader>
          <CardContent>
            <pre className="rounded-xl border bg-slate-950 text-sky-300 p-4 text-xs font-mono overflow-x-auto leading-relaxed max-h-[540px]">
              {ESP32_CPP_CODE}
            </pre>
          </CardContent>
        </Card>
      </div>
      )}
    </div>
  );
}
