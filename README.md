# ⚡ NEXUS SCADA — Nền tảng Giám sát Môi trường & Điều khiển Thiết bị Công nghiệp (AI • Blockchain • AIoT)

> **Dự thi Bảng D – AI, Blockchain & AIoT**  
> **Bài toán thực tế:** Giám sát môi trường nhà xưởng (PM2.5, CO, NH₃, pH nước thải, kho lạnh), điều khiển thiết bị công nghiệp IIoT an toàn thời gian thực, chẩn đoán AI tạo sinh/thị giác máy tính và niêm phong dữ liệu chống sửa đổi bằng Blockchain + truy xuất QR công khai.

---

## 1. Vấn đề & Giải pháp

### Vấn đề thực tế
- **Giám sát rời rạc, phản xạ chậm:** Cảm biến môi trường và thiết bị công nghiệp (động cơ, bơm, van, quạt hút) thường vận hành tách biệt; khi vượt ngưỡng khí độc/quá nhiệt dễ phản ứng chậm hoặc thiếu khóa an toàn trước thao tác nguy hiểm.
- **Khó phát hiện bất thường sớm:** Thiếu công cụ phân tích tương quan đa cảm biến theo thời gian thực để dự báo suy giảm thiết bị và hỗ trợ kỹ sư trực ca xử lý nhanh.
- **Rủi ro sửa trộm dữ liệu:** Nhật ký quan trắc môi trường (QCVN) và hồ sơ lô sản xuất lưu Database truyền thống có thể bị chỉnh sửa âm thầm, thiếu bằng chứng xác thực minh bạch.

### Giải pháp NEXUS SCADA
Hợp nhất **3 Trụ cột Công nghệ** trên một nền tảng web responsive (Dark/Light mode, song ngữ VI/EN):
1. **AIoT / IIoT (`/environment`, `/scada`, `/rules`):** Luồng dữ liệu khép kín *Cảm biến / Simulator / ESP32 → Hybrid Engine → SSE 1s (tự kết nối lại) → Ngưỡng cảnh báo 3 màu QCVN → Điều khiển P&ID (PID Auto/Manual, LOTO, E-STOP 2 bước, Modal xác nhận lệnh nguy hiểm)*.
2. **AI Ứng dụng (`ARIA`, `/vision`, `Anomaly & Forecast`):**
   - **Trợ lý ARIA:** Hỏi đáp dựa trên dữ liệu cảm biến thật qua LLM/API cấu hình trong `.env` (có fallback nội bộ khi offline), hiển thị rõ model đang dùng, giới hạn tốc độ (rate-limit) và **bắt buộc người dùng xác nhận trước mọi lệnh điều khiển nguy hiểm**.
   - **Thị giác AI (`/vision`):** Giám sát an toàn PPE (`CAM-01`) & kiểm định đóng gói QC (`CAM-02`), hỗ trợ tải ảnh thật phân tích.
   - **Phát hiện Bất thường & Dự báo Xu hướng:** Tính Z-Score độ rung ISO 10816, độ dốc nhiệt, dự báo nhiệt +15 phút và tuổi thọ vòng bi RUL ngay trên luồng chính (`/environment#ai-anomaly`, `/vision#ai-forecast`).
3. **Blockchain & Truy xuất QR (`/blockchain`, `/trace/[batchId]`):**
   - Niêm phong dữ liệu QCVN & lô sản xuất bằng chuỗi băm `SHA-256` + `Merkle Root` + chữ ký Validator.
   - Demo kiểm chứng phát hiện sửa trộm trên `/blockchain` (sau đăng nhập, kiểm tra RBAC phía server) và cổng tra cứu công khai chỉ-đọc `/trace/[batchId]` bằng mã QR.

---

## 2. Kiến trúc Hệ thống

```mermaid
flowchart LR
    subgraph EDGE["1. Tầng Cảm biến & Biên"]
        SIM["Simulator Vật lý 1Hz\n(Nút Bật/Tắt trên UI)"]
        ESP["ESP32 / PLC Thực tế\n(HTTP/MQTT Edge Token)"]
    end

    subgraph CORE["2. Hybrid Edge Engine (Next.js Server)"]
        ENG["Plant Engine & Interlock <500ms\nPrisma (SQLite / PostgreSQL)"]
        SSE["SSE Stream 1s\nAuto-Reconnect + Backoff"]
    end

    subgraph PILLARS["3. 3 Trụ cột Ứng dụng Bảng D"]
        AIOT["AIoT & IIoT\n/environment • /scada • /rules"]
        AI["AI Ứng dụng\nARIA LLM • /vision • Anomaly/Forecast"]
        BC["Blockchain & QR\n/blockchain • /trace/[batchId]"]
    end

    SIM --> ENG
    ESP -->|/api/edge/ingest| ENG
    ENG -->|/api/edge/command| ESP
    ENG --> SSE --> AIOT
    ENG --> AI
    ENG --> BC
```

---

## 3. Công nghệ Sử dụng

- **Frontend:** Next.js `15.5` (App Router), React `19`, TypeScript `5.8`, Tailwind CSS `3.4`, Recharts, Framer Motion, Lucide Icons, `next-themes` (Dark/Light mode), `VI/EN` context.
- **Backend & Realtime:** Next.js Route Handlers, Server-Sent Events (SSE 1s), Edge Middleware (`jose` JWT HttpOnly Cookie + RBAC 4 vai trò), Zod validation, Rate Limiting (`rate-limit.ts`).
- **Database:** Prisma ORM `6.19` (SQLite cho local/demo nhanh; hỗ trợ PostgreSQL/TimescaleDB + Mosquitto MQTT qua Docker).
- **AI & Cryptography:** OpenAI-compatible LLM / Google Gemini (`AI_BASE_URL`, `AI_API_KEY` trong `.env`), `node:crypto` SHA-256 + Merkle Tree, `qrcode`.

---

## 4. Cài đặt & Chạy Thử

### Yêu cầu môi trường
- Node.js `>= 20` và npm.

### Các bước cài đặt
```bash
# 1. Cài đặt thư viện
npm install

# 2. Tạo .env từ mẫu (nếu chưa có), sinh Prisma Client và seed dữ liệu mẫu
npm run setup

# 3. Chạy kiểm thử tự động hệ thống (PID, Interlock <500ms, LOTO, SHA-256 & Blockchain)
npm run verify

# 4. Khởi chạy môi trường phát triển
npm run dev
```
Mở trình duyệt tại: **`http://localhost:3000`**

### Cấu hình biến môi trường (`.env`)
Xem file mẫu [`.env.example`](.env.example):
- `DATABASE_URL`: Chuỗi kết nối DB (mặc định `file:./dev.db`).
- `JWT_SECRET`: Khóa bí mật ký session JWT (tối thiểu 16 ký tự, **bắt buộc** trong production, không hardcode trong code).
- `NEXT_PUBLIC_APP_URL`: URL gốc để sinh mã QR truy xuất.
- `AI_API_KEY` & `AI_BASE_URL` (tùy chọn): Key & endpoint OpenAI-compatible cho trợ lý ARIA và AI Vision (nếu để trống, hệ thống tự dùng Local Engine dự phòng).

---

## 5. Tài khoản Demo Sẵn (RBAC 4 Vai trò)

Mật khẩu chung cho môi trường demo/staging: **`Nexus@2026!`**

| Vai trò (`role`) | Email đăng nhập | Quyền hạn chính |
| :--- | :--- | :--- |
| **Admin / Giám đốc (`PLANT_DIRECTOR`)** | `director@nexus-iiot.vn` | Toàn quyền OT/IT, Simulator, E-STOP, LOTO, Luật, AI, Đúc & Kiểm định Blockchain |
| **Operator / Kỹ sư (`CONTROL_ENGINEER`)** | `engineer@nexus-iiot.vn` | Điều khiển thiết bị IIoT, Simulator, Mô phỏng sự cố, AI, Đúc & Kiểm định Blockchain |
| **Thanh tra (`SAFETY_AUDITOR`)** | `auditor@nexus-iiot.vn` | Kiểm định SHA-256 / Blockchain Tamper Test, xem báo cáo (chặn `403` lệnh OT) |
| **Chỉ xem (`VIEWER`)** | `viewer@nexus-iiot.vn` | Chỉ xem dữ liệu realtime, bị chặn `403` với mọi lệnh điều khiển OT & ẩn token phần cứng |

---

## 6. Kết nối Phần cứng Thật (ESP32 / MQTT / Edge SDK)

Hệ thống hỗ trợ song song chế độ **Simulator** (có nút Bật/Tắt trên `/environment` và `/scada`) và **Phần cứng thật**:
- Endpoint nhận telemetry: `POST /api/edge/ingest` (Header `x-device-token: <TOKEN>`).
- Endpoint nhận lệnh 2 chiều & E-STOP: `GET /api/edge/command` (Header `x-device-token: <TOKEN>`).
- Khi đăng nhập quyền `PLANT_DIRECTOR` hoặc `CONTROL_ENGINEER`, vào nhóm **Mở rộng → Phần cứng & Edge (`/hardware`)** để xem code mẫu C++ Arduino/ESP32, danh sách Device Token và gửi gói tin kiểm thử trực tiếp.
- Để chạy cùng Mosquitto MQTT & PostgreSQL, xem cấu hình trong [`docker-compose.yml`](docker-compose.yml).

---

## 7. Kịch bản Demo 3–5 Phút (Chế độ `Demo Mode`)

Trên Landing Page bấm **"Xem demo"** (hoặc bấm nút **`Demo Mode`** trên thanh Topbar sau khi đăng nhập) để mở bảng dẫn đường 7 bước:
1. **Đăng nhập (`0:00 – 0:30`):** Chọn nhanh tài khoản `Kỹ sư Vận hành SCADA` trên `/login`.
2. **Dữ liệu Realtime & Simulator (`0:30 – 1:15`):** Tại `/environment`, giới thiệu 4 thẻ cảm biến QCVN 3 mức màu, nhãn **Dữ liệu mô phỏng (Simulator 1Hz)**, nút Tắt/Bật Simulator và lọc lịch sử theo thời gian.
3. **Sự cố & Cảnh báo (`1:15 – 2:10`):** Bấm nút **"Mô phỏng sự cố"** ngay trên `/environment` → xác nhận modal an toàn → quan sát chỉ số khí CO/NH₃ chuyển **Đỏ (Nguy hiểm)** và quạt `FAN-01` tự động bật. Sau đó bấm **"Khôi phục bình thường"**.
4. **AI Phân tích (`2:10 – 3:05`):** Xem khối **Phát hiện Bất thường & Dự báo Xu hướng**, trang `/vision` (`CAM-01`, `CAM-02`), và mở biểu tượng **ARIA** góc dưới phải để hỏi phân tích trạng thái (thử lệnh tắt thiết bị để thấy ARIA chặn yêu cầu xác nhận).
5. **Điều khiển Digital Twin IIoT (`3:05 – 3:45`):** Chuyển sang `/scada`, bấm vào thiết bị trên P&ID, thử Vòng kín PID Auto / LOTO / Hộp đen DVR 120s / E-STOP 2 bước.
6. **Blockchain Chống sửa trộm (`3:45 – 4:30`):** Tại `/blockchain`, bấm **"Ghi nhận Khối Quan trắc QCVN"** → bấm **"Giả lập sửa trộm DB"** (hệ thống báo Đỏ sai lệch Merkle Root) → bấm **"Khôi phục Block"**.
7. **Tra cứu Công khai QR (`4:30 – 5:00`):** Mở `/trace/VSIP-2026-001` (cổng công khai **Read-Only**): xem hành trình lô HACCP, dữ liệu môi trường niêm phong SHA-256, mã QR và trạng thái **"Toàn vẹn"**.

---

## 8. Ảnh chụp Màn hình Demo

*(Đặt ảnh chụp thực tế vào thư mục `docs/screenshots/` để nhúng khi nộp bài hoặc in tài liệu)*:
- `docs/screenshots/01-landing-architecture.png` — Trang Landing & Sơ đồ Kiến trúc 3 Trụ cột
- `docs/screenshots/02-environment-qcvn.png` — Trang Giám sát Môi trường `/environment` & AI Anomaly
- `docs/screenshots/03-scada-digital-twin.png` — Trung tâm SCADA P&ID Digital Twin & Trợ lý ARIA
- `docs/screenshots/04-blockchain-qr-trace.png` — Chuỗi khối `/blockchain` & Hộ chiếu QR `/trace/[batchId]`

---

## 9. Hạn chế Hiện tại & Hướng Phát triển

### Hạn chế hiện tại
- Mô hình chuỗi khối hiện chạy ở dạng Consortium Ledger lưu trong Database (SQLite/PostgreSQL) để phục vụ demo tốc độ cao, chưa kết nối lên public EVM testnet.
- Khi server `next dev` đang chạy trên Windows, lệnh `prisma generate` trong `npm run build` có thể gặp khóa file DLL `query_engine-windows.dll.node`; cần dừng `next dev` trước khi build hoặc chạy `npx next build`.
- Dữ liệu mặc định sử dụng Simulator nội bộ nếu chưa nối board ESP32 thật.

### Hướng phát triển
- Kết nối trực tiếp MQTT Broker (`Eclipse Mosquitto`) với worker sub/pub song song theo chuẩn Sparkplug B.
- Neo Merkle Root định kỳ lên mạng Blockchain công khai (Polygon/Base Sepolia) để tăng mức kiểm chứng độc lập.
- Bổ sung xuất báo cáo PDF tích hợp biểu đồ snapshot và đồng bộ cảnh báo qua Telegram/Zalo OA.

---

## 10. Nhóm Thực hiện

Cấu hình tập trung tại [`src/lib/site-config.ts`](src/lib/site-config.ts):
- **Đơn vị / Nhóm:** `[Tên thành viên / Trường HUTECH]`
- **Thành viên:** `[Tên thành viên / Trường HUTECH]`
- **Giảng viên hướng dẫn:** `[Giảng viên hướng dẫn / Trường HUTECH]`
