# ⚡ NEXUS SCADA V4.0 — Autonomous Industry 4.0 & Cryptographic Compliance Edition

> **Nền tảng Tự động hóa Công nghiệp Cấp Tập đoàn (SCADA + PID + What-If + DVR Historian + SHA-256 Ledger + ISA-95 UNS + MES + EMS + CMMS)**  
> Triển khai tại **Nhà máy Thực phẩm & Đồ uống VSIP-02 (KCN VSIP Bình Dương)** với đầy đủ chu trình điều khiển vòng kín, truy xuất nguồn gốc HACCP, sổ cái băm mật mã SHA-256 chống sửa đổi dữ liệu môi trường và kho phụ tùng bảo trì liên kết.

---

## 1. Kiến trúc Doanh nghiệp NEXUS SCADA V4.0

```mermaid
flowchart LR
    subgraph EDGE["Lớp Trường & Chuẩn hóa ISA-95 UNS (VSIP-02)"]
        PLC["Phân khu A & B\n(MTR-01 • PMP-01 • VLV-01 • FAN-01 • QCVN)"]
        PID["PID Closed-Loop Controller\n(Kp / Ki / Kd • SP vs PV)"]
        UNS["ISA-95 Unified Namespace\n(OPC-UA NodeID • MQTT Sparkplug B)"]
    end

    subgraph CORE["NEXUS SCADA V4.0 Core (Next.js App Router + TypeScript)"]
        DVR["120s DVR Historian Ring Buffer\n(LIVE / REPLAY 0.5x–2x)"]
        WHATIF["What-If Stress-Test Sandbox\n(60-Cycle Thermal & Cost Projection)"]
        INTERLOCK["Auto-Interlock (<500ms) + LOTO +\nISA-18.2 Alarm Lifecycle"]
        LEDGER["SHA-256 Hash-Chained Ledger\n(EnvironmentalLedger & SOE Audit Log)"]
        MES["MES 4-Stage & HACCP Batch Genealogy"]
    end

    subgraph DATA["Lưu trữ Chuỗi Thời gian & Kho Bảo trì"]
        DB[("SQLite / PostgreSQL + TimescaleDB\n12 Models: Device, Telemetry, EnvironmentalLedger, SparePart, WorkOrder...")]
    end

    PLC --> PID --> INTERLOCK
    PLC --> UNS
    INTERLOCK --> DVR --> UI["Industrial HMI / SCADA Dashboard"]
    WHATIF --> UI
    PLC --> LEDGER --> DB
    MES --> DB
    DB --> UI
```

---

## 2. Tính năng Cốt lõi Phiên bản V4.0

1. **Bộ điều khiển Vòng kín PID & Mô phỏng Dự báo "What-If" (`/scada`):**
   - **PID Auto-Control:** Cho phép thiết lập `SP (°C)` và 3 hệ số `Kp`, `Ki`, `Kd`; backend engine tự động điều tiết độ mở Van làm mát `VLV-01 (CV %)` và tần số biến tần theo chu kỳ 1 giây để hội tụ `PV` bám sát `SP`.
   - **What-If Sandbox:** Chạy nhanh 60 chu kỳ vật lý trong 1 giây theo tải sản xuất (`%`), nhiệt độ môi trường (`°C`), biểu giá EVN và chế độ PID để dự báo nhiệt đỉnh, nguy cơ kích hoạt Interlock (`%`), chi phí điện tăng thêm (VNĐ) và khuyến nghị vận hành.
2. **Hộp đen Tua lại Sự cố — DVR Historian Playback (`/scada`):**
   - Lưu vòng đệm 120 giây gần nhất của toàn nhà máy; chuyển đổi `● LIVE` ↔ `⏪ REPLAY` kèm thanh trượt thời gian, Play/Pause và tốc độ `0.5x / 1x / 2x` trực tiếp trên sơ đồ P&ID Digital Twin.
3. **Sổ cái Niêm phong SHA-256 Chống Sửa đổi Số liệu (`/audit`):**
   - Áp dụng Hash Chaining (`SHA256(prevHash + payload + timestamp)`) cho **Sổ cái Quan trắc Xả thải QCVN 40:2011/BTNMT** (`EnvironmentalLedger`) và **Nhật ký Sự kiện SOE** (`ControlAuditLog`).
   - Hỗ trợ nút **"Xác thực Toàn vẹn Chuỗi Dữ liệu"** cho Thanh tra An toàn (`SAFETY_AUDITOR`) và Giám đốc để kiểm định 100% tính bất biến.
4. **Cây Dữ liệu Chuẩn ISA-95 UNS & Kho Phụ Tùng CMMS (`/hardware`, `/cmms`):**
   - **ISA-95 UNS Tag Browser:** Cây phân cấp `VSIP_CORP / BINH_DUONG_SITE02 / PASTEURIZATION_AREA | UTILITIES_HSE_AREA`, hiển thị `OPC-UA NodeID`, `MQTT Sparkplug B Topic`, thông lượng `msg/sec`, độ trễ nội bộ và chất lượng tín hiệu (`GOOD / UNCERTAIN / BAD`).
   - **CMMS Spare Parts Inventory:** Quản lý 6 nhóm phụ tùng cơ điện/tự động hóa, cảnh báo tồn kho dưới `Min Stock`, tự động xuất kho & tính chi phí vật tư khi nghiệm thu Phiếu bảo trì.
5. **Kế thừa đầy đủ nền tảng V3.0:** Khóa an toàn **LOTO**, vòng đời cảnh báo **ISA-18.2** (`UNACK / ACK / CLEARED`), **Bàn giao Ca trực 3 ca** và **Truy xuất lô HACCP Batch Genealogy**.

---

## 3. Phân quyền Tài khoản Trực ca (4 Vai trò RBAC)

| Vai trò (`role`) | Email đăng nhập | Mật khẩu | Quyền hạn OT/IT |
| :--- | :--- | :--- | :--- |
| **Giám đốc Nhà máy (`PLANT_DIRECTOR`)** | `director@nexus-iiot.vn` | `Nexus@2026!` | Toàn quyền OT, PID, LOTO, E-STOP, MES/HACCP, CMMS, Giao ca & Verify SHA-256 |
| **Kỹ sư SCADA (`CONTROL_ENGINEER`)** | `engineer@nexus-iiot.vn` | `Nexus@2026!` | Điều khiển Thiết bị, PID Auto, LOTO, ISA-18.2 ACK, MES, CMMS & Nhập kho |
| **Thanh tra An toàn (`SAFETY_AUDITOR`)** | `auditor@nexus-iiot.vn` | `Nexus@2026!` | Kiểm định toàn vẹn chuỗi băm SHA-256 (`POST /api/audit/verify`) & xuất ESG (bị chặn `403` lệnh OT) |
| **Nhân viên HSE (`VIEWER`)** | `viewer@nexus-iiot.vn` | `Nexus@2026!` | Giám sát Digital Twin, What-If, UNS & xuất báo cáo (bị chặn `403` mọi lệnh OT) |

---

## 4. Cài đặt & Triển khai Nhanh

```bash
# 1. Cài đặt dependencies
npm install

# 2. Khởi tạo .env, đồng bộ Database Schema V4.0 & nạp dữ liệu chuẩn VSIP-02
npm run setup

# 3. Khởi chạy hệ thống
npm run dev
```

Mở trình duyệt tại **`http://localhost:3000`**.
