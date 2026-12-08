# ⚡ NEXUS SCADA V3.0 — Commercial Industrial IIoT, MES, EMS & CMMS Platform

> **Nền tảng Giám sát Môi trường & Điều khiển Tự động hóa Công nghiệp Toàn diện**  
> Triển khai cho **Nhà máy Thực phẩm & Đồ uống VSIP-02 (KCN VSIP Bình Dương)** — Tích hợp điều khiển SCADA/HMI thời gian thực, An toàn Bảo trì **LOTO (Lockout/Tagout)**, Vòng đời Cảnh báo chuẩn **ISA-18.2**, Quản lý Giao ca Điện tử **3 Ca**, Điều hành Mẻ sản xuất & Truy xuất **HACCP Batch Genealogy (MES)**, Quản lý Năng lượng **EVN & Carbon (EMS)**, Bảo trì **CMMS** và Cổng kết nối **Edge Gateway (Modbus TCP / OPC-UA / MQTT)**.

---

## 1. Kiến trúc Hệ thống NEXUS SCADA V3.0

```mermaid
flowchart LR
    subgraph EDGE["Lớp Trường & Kết nối Thiết bị (VSIP-02)"]
        PLC["Bộ điều khiển Phân khu A & B\n(MTR-01 • PMP-01 • VLV-01 • FAN-01 • QCVN)"]
        MES_SEQ["MES 4-Stage & HACCP Sequencer\n(Thanh trùng 75°C / UHT 121°C / CIP)"]
        ESP["Edge Gateway SDK\n(Modbus TCP / OPC-UA / MQTT / REST)"]
    end

    subgraph CORE["NEXUS SCADA V3.0 Core (Next.js App Router + TypeScript)"]
        SEC["OT/IT Security & Safety\n(RBAC 3 cấp • LOTO Safety • E-STOP 2 bước)"]
        INTERLOCK["Auto-Interlock (<500ms) &\nISA-18.2 Alarm Lifecycle (UNACK / ACK / CLEARED)"]
        SSE["SSE Real-Time Stream\n(/api/telemetry/stream)"]
        AI["AI Root-Cause Advisor &\nPredictive Maintenance (ISO 10816 • OEE)"]
        EMS["Energy & Carbon EMS\n(kW • kWh • Cos φ • EVN • CO2)"]
        SHIFT["3-Shift Handover\n(Ca 1 / Ca 2 / Ca 3 Sign-Off)"]
    end

    subgraph DATA["Lưu trữ Chuỗi Thời gian & Nhật ký SOE"]
        DB[("SQLite / PostgreSQL + TimescaleDB\n10 Models: Device, Telemetry, AlarmEvent, BatchOrder, WorkOrder, ShiftHandover, ControlAuditLog...")]
    end

    MES_SEQ --> PLC
    PLC --> INTERLOCK
    ESP -->|x-device-token| SEC --> INTERLOCK
    INTERLOCK --> SSE --> UI["Industrial HMI / SCADA Dashboard"]
    INTERLOCK --> DB
    PLC --> EMS --> DB
    SHIFT --> DB
    DB --> AI --> UI
```

---

## 2. Các Tính năng & Phân hệ Vận hành V3.0

1. **Trung tâm SCADA & Digital Twin (`/scada`):**
   - Sơ đồ P&ID SVG thời gian thực (cánh quạt RPM, mực bồn thanh trùng, dòng chảy đường ống, hiển thị **SP vs PV** và huy hiệu khóa **LOTO** trực quan).
   - **LOTO Safety Interlock:** Khóa/Mở khóa an toàn bảo trì trên từng thiết bị Zone A (`MTR-01`, `PMP-01`, `VLV-01`, `FAN-01`) kèm lý do & danh tính người khóa; tự động chặn cứng lệnh bật máy từ xa và ngăn khởi chạy mẻ MES.
   - **FAT/SAT Interlock Test Bench:** Kiểm thử phản hồi khóa liên động `< 500ms` và tự động sinh phiếu bảo trì khẩn cấp CMMS.
   - **E-STOP Toàn Nhà Máy 2 bước:** Nút dừng khẩn cấp ngay trên Topbar.
2. **Sản xuất & Truy xuất Nguồn gốc HACCP — MES (`/mes`):**
   - 3 công thức thực phẩm (*Thanh trùng Sữa tươi 75°C*, *Tiệt trùng UHT Nước trái cây 121°C*, *Rửa đường ống CIP tự động*) kèm tự động cấp **Mã Lô (`LOT-VSIP02-YYYYMMDD-XX`)**.
   - Ghi nhận nhiệt độ đỉnh (`peakTempC`), thời gian giữ nhiệt (`holdDurationSec`), tự động thẩm định **`PASS` / `HOLD`**, xem **Giấy chứng nhận HACCP** (in PDF) và tải **CSV** (`/api/mes/batches/[id]/export`).
3. **Vòng đời Cảnh báo Chuẩn ISA-18.2 & Luật Tự động (`/rules`):**
   - Quản lý ưu tiên (`HIGH_HIGH`, `HIGH`, `LOW`) và vòng đời **`UNACK` → `ACK` (kèm ghi chú xử lý) → `CLEARED`**.
4. **Quản lý Giao ca Điện tử 3 Ca (Topbar Drawer):**
   - Hiển thị ca trực hiện tại (*Ca 1: 06:00–14:00*, *Ca 2: 14:00–22:00*, *Ca 3: 22:00–06:00*), tổng hợp tự động kWh, số mẻ hoàn tất, cảnh báo mở, thiết bị LOTO và ký bàn giao ca lưu SOE.
5. **Năng lượng EMS (`/ems`), Telemetry & OEE (`/analytics`), Bảo trì CMMS (`/cmms`), Nhật ký SOE & QCVN/OSHA ESG (`/audit`) và Cổng Edge Gateway (`/hardware`).**

---

## 3. Phân quyền Tài khoản Trực ca (Môi trường Staging / FAT)

| Vai trò (`role`) | Email đăng nhập | Mật khẩu | Quyền hạn OT/IT |
| :--- | :--- | :--- | :--- |
| **Giám đốc Nhà máy (`PLANT_DIRECTOR`)** | `director@nexus-iiot.vn` | `Nexus@2026!` | Toàn quyền OT, LOTO, E-STOP, MES/HACCP, EMS, CMMS, Bàn giao ca & ESG |
| **Kỹ sư SCADA (`CONTROL_ENGINEER`)** | `engineer@nexus-iiot.vn` | `Nexus@2026!` | Điều khiển Rơ-le, Biến tần, Van, LOTO, ISA-18.2 ACK, MES, CMMS & Giao ca |
| **Nhân viên HSE (`VIEWER`)** | `viewer@nexus-iiot.vn` | `Nexus@2026!` | Giám sát & xuất báo cáo ESG/HACCP (bị chặn `403` khi gửi lệnh OT/LOTO/MES) |

---

## 4. Cài đặt & Triển khai Nhanh

```bash
# 1. Cài đặt dependencies
npm install

# 2. Khởi tạo .env, đồng bộ Database Schema & nạp dữ liệu vận hành VSIP-02 V3.0
npm run setup

# 3. Chạy ứng dụng
npm run dev
```

Truy cập giao diện điều hành tại **`http://localhost:3000`**.
