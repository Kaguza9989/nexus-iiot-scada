# ⚡ NEXUS SCADA — Nền tảng Giám sát Môi trường & Điều khiển Thiết bị Công nghiệp Thông minh (IIoT)

> **Dự thi HUTECH IT Got Talent — Bảng D (Lĩnh vực Phần mềm / IIoT & Tự động hóa)**  
> Hệ thống Full-Stack SCADA/HMI **100% Bản sao số (Pure-Software Digital Twin)** vận hành theo thời gian thực qua Server-Sent Events (SSE), tích hợp **Virtual PLC Engine**, **Bảo trì dự đoán ISO 10816**, **Khóa liên động an toàn < 500ms**, **Báo cáo tuân thủ môi trường QCVN** và **Cổng mở rộng Edge Gateway SDK (ESP32 / PLC / MQTT)**.

---

## 1. Bài toán Thực tiễn & Giá trị Cốt lõi

Trong các nhà máy sản xuất vừa và nhỏ tại Việt Nam, hệ thống giám sát thiết bị (OT) và quan trắc môi trường (HSE/ESG) thường tách rời nhau, thiếu cơ chế phản ứng liên động tức thì khi có sự cố quá nhiệt hoặc rò rỉ khí độc, đồng thời chưa dự đoán được hư hỏng vòng bi trước khi cháy máy.

**NEXUS SCADA** giải quyết triệt để bài toán này trên một nền tảng thống nhất:
- **Chế độ Bản sao số 100% (Pure-Software Virtual PLC Digital Twin):** Vận hành độc lập hoàn toàn với mô hình vật lý liên kết chặt chẽ — *tăng tần số Biến tần (Hz) → tăng tốc độ quay RPM, dòng điện, nhiệt độ & lưu lượng bơm; mở Van làm mát (%) → giảm nhiệt độ động cơ & thay đổi áp suất bồn chứa*.
- **Khóa Liên động Tự động (< 500ms) & Fault Injection:** Cho phép Ban giám khảo bấm tạo sự cố (*Kẹt động cơ quá nhiệt > 95°C*, *Rò rỉ khí độc CO > 50 ppm*, *Mòn vòng bi*) để kiểm chứng hệ thống tự động ngắt rơ-le động cơ, mở Van làm mát 100%, bật Quạt hút khẩn cấp và phát còi báo động tức thì.
- **Bảo trì Dự đoán (Predictive Maintenance) & OEE:** Tính chỉ số sức khỏe vòng bi theo chuẩn rung **ISO 10816**, Z-Score bất thường, tuổi thọ dự kiến (RUL) và **OEE** (`Availability × Performance × Quality`) từ chuỗi thời gian lưu trong Database.
- **Sẵn sàng mở rộng Phần cứng Thật (Edge Gateway SDK):** Cung cấp sẵn mã nguồn C++ Arduino/ESP32, `x-device-token` và cổng REST/MQTT (`/api/edge/ingest`, `/api/edge/command`) để đấu nối trực tiếp với mạch ESP32/PLC thật khi triển khai thực tế.

---

## 2. Kiến trúc Hệ thống

```mermaid
flowchart LR
    subgraph EDGE["Lớp Thiết bị & Bản sao số"]
        VPLC["Virtual PLC Engine\n(Vật lý 1s / 8 thiết bị)"]
        ESP["Edge Gateway SDK\n(ESP32 / PLC qua HTTP & MQTT)"]
    end

    subgraph CORE["NEXUS SCADA Core (Next.js App Router + TypeScript)"]
        SEC["OT/IT Security\n(JWT HttpOnly + RBAC + Rate Limit)"]
        INTERLOCK["Rules & Auto-Interlock Engine\n(Phản hồi < 500ms)"]
        SSE["SSE Real-Time Stream\n(/api/telemetry/stream)"]
        PRED["Analytics & Predictive\n(ISO 10816 • OEE • QCVN ESG)"]
    end

    subgraph DATA["Lưu trữ Chuỗi Thời gian"]
        DB[("Prisma ORM\nSQLite Dev / TimescaleDB Prod")]
        MQTT["Eclipse Mosquitto\nMQTT Broker (Docker)"]
    end

    VPLC --> INTERLOCK
    ESP -->|POST /api/edge/ingest| SEC --> INTERLOCK
    ESP <--> MQTT
    INTERLOCK --> SSE --> HMI["Giao diện SCADA Digital Twin\n(SVG P&ID + Recharts + Audit)"]
    INTERLOCK --> DB
    DB --> PRED --> HMI
```

---

## 3. Bốn Phân hệ Chức năng Chính

1. **Trung tâm Điều hành SCADA & Digital Twin (`/scada`):**
   - Sơ đồ P&ID SVG chuyển động trực quan theo dữ liệu thực (cánh quạt động cơ quay theo RPM thực, mực chất lỏng bồn chứa dâng/hạ, dòng chảy đường ống, đèn cảnh báo nhấp nháy đỏ + còi Web Audio API).
   - Bảng điều khiển 2 chiều (Rơ-le ON/OFF, thanh trượt tần số Biến tần `0–60 Hz`, độ mở Van `0–100%`), Bộ tạo sự cố thử nghiệm (Fault Injection) và nút **Dừng Khẩn Cấp (E-STOP)** xác nhận an toàn 2 bước.
2. **Telemetry Thời gian thực & Bảo trì Dự đoán (`/analytics`):**
   - Đồ thị sóng trực tuyến Nhiệt độ, Độ rung, Bụi mịn `PM2.5`, Khí `CO`, `pH` nước thải.
   - Đánh giá sức khỏe vòng bi chuẩn ISO 10816, cảnh báo sớm hư hỏng và đo chỉ số **OEE**.
3. **Cảnh báo & Luật Tự động hóa Không Cần Code (`/rules`):**
   - Cho phép Kỹ sư cài đặt luật `NẾU <Thiết bị>.<Chỉ số> > <Ngưỡng> THÌ <Hành động>` và xử lý vòng đời cảnh báo (`ACTIVE → ACKNOWLEDGED → RESOLVED`).
4. **Nhật ký Vận hành OT & Báo cáo ESG QCVN (`/audit`) + Cổng Mở Rộng Phần Cứng (`/hardware`):**
   - Ghi vết toàn bộ lệnh điều khiển vào `ControlAuditLog`, đối chiếu chuẩn môi trường **QCVN 05:2023**, **QCVN 06:2009**, **QCVN 40:2011**, xuất **CSV/PDF** và cung cấp bộ **Edge Gateway SDK** cho ESP32/PLC.

---

## 4. Bảo mật OT/IT & Tài khoản Demo 1-Click

Hệ thống áp dụng xác thực **JWT lưu trong HttpOnly Cookie**, mã hóa mật khẩu bằng **bcryptjs**, bảo vệ từng API/Route bằng Middleware RBAC 3 cấp độ:

| Vai trò (`role`) | Email đăng nhập | Mật khẩu | Quyền hạn OT/IT |
| :--- | :--- | :--- | :--- |
| **Giám đốc Nhà máy (`PLANT_DIRECTOR`)** | `director@nexus-iiot.vn` | `Nexus@2026!` | Toàn quyền điều khiển, E-STOP, Luật tự động, Fault Injection, Xuất báo cáo ESG |
| **Kỹ sư SCADA (`CONTROL_ENGINEER`)** | `engineer@nexus-iiot.vn` | `Nexus@2026!` | Điều khiển Rơ-le, Biến tần Hz, Van %, Luật tự động, Fault Injection |
| **Nhân viên HSE (`VIEWER`)** | `viewer@nexus-iiot.vn` | `Nexus@2026!` | Chỉ xem Sơ đồ Digital Twin & Báo cáo (bị chặn `403` khi gửi lệnh điều khiển OT) |

> Trang `/login` tích hợp sẵn **3 nút Đăng nhập nhanh 1-Click** tương ứng với 3 vai trò trên để Ban giám khảo kiểm thử tức thì.

---

## 5. Hướng dẫn Cài đặt & Chạy Nhanh (1 Lệnh cho Ban Giám Khảo)

### Chạy Local (SQLite — Không cần cài thêm Database ngoài)
Yêu cầu: **Node.js ≥ 20**

```bash
# 1. Cài đặt thư viện
npm install

# 2. Tự động tạo .env, khởi tạo Database SQLite & nạp 8 thiết bị + 4 luật + dữ liệu mẫu
npm run setup

# 3. Khởi chạy hệ thống ở chế độ phát triển
npm run dev
```

Mở trình duyệt tại **`http://localhost:3000`** để trải nghiệm.

### Triển khai Production (TimescaleDB + Eclipse Mosquitto MQTT Broker)
```bash
docker compose up -d --build
```

---

## 6. Tài liệu Kiến trúc Chi tiết
Xem thêm phân tích chuyên sâu về luồng dữ liệu, cơ chế chống xung đột vật lý và mở rộng tải lớn tại [ARCHITECTURE_IIOT.md](./ARCHITECTURE_IIOT.md).
