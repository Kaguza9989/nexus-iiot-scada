# ⚡ NEXUS SCADA V2.0 — Nền tảng Enterprise IIoT + MES + EMS + CMMS (Bảng D)

> **Dự thi HUTECH IT Got Talent — Bảng D (Lĩnh vực Phần mềm / IIoT & Tự động hóa)**  
> Hệ thống Full-Stack **NEXUS SCADA V2.0** vận hành **100% Bản sao số (Virtual PLC Digital Twin)** tại **Nhà máy Thực phẩm & Đồ uống VSIP-02 (KCN VSIP Bình Dương)**, tích hợp điều khiển SCADA/HMI thời gian thực, Điều hành Mẻ sản xuất tự động (**MES**), Quản lý Năng lượng & Tín chỉ Carbon (**EMS**), Bảo trì thiết bị (**CMMS**), Trợ lý chẩn đoán gốc rễ (**AI Root-Cause Advisor**) và Cổng mở rộng phần cứng **Edge Gateway (ESP32/PLC)**.

---

## 1. Kiến trúc Tổng thể V2.0 (SCADA + MES + EMS + CMMS)

```mermaid
flowchart LR
    subgraph EDGE["Lớp Thiết bị & Bản sao số (VSIP-02)"]
        VPLC["Virtual PLC Engine\n(Vật lý 1s • 0 RPM Deadband)"]
        MES_SEQ["MES 4-Stage Sequencer\n(Thanh trùng / UHT / CIP)"]
        ESP["Edge Gateway SDK\n(ESP32 / PLC REST & MQTT)"]
    end

    subgraph CORE["NEXUS SCADA V2.0 Core (Next.js App Router + TypeScript)"]
        SEC["OT/IT Security\n(JWT HttpOnly • RBAC 3 cấp • E-STOP 2 bước)"]
        INTERLOCK["Latching Auto-Interlock (<500ms)\n+ Auto CMMS Work Order"]
        SSE["SSE Real-Time Stream\n(/api/telemetry/stream)"]
        AI["AI Root-Cause Advisor &\nPredictive Maintenance (ISO 10816 • OEE)"]
        EMS["Energy & Carbon EMS\n(kW • kWh • Cos φ • EVN • CO2)"]
    end

    subgraph DATA["Lưu trữ Dữ liệu Thật (Prisma ORM)"]
        DB[("SQLite Dev / TimescaleDB Prod\n9 Models: Device, Telemetry, BatchOrder, WorkOrder, EnergySnapshot...")]
    end

    MES_SEQ --> VPLC
    VPLC --> INTERLOCK
    ESP -->|x-device-token| SEC --> INTERLOCK
    INTERLOCK --> SSE --> UI["Industrial HMI / SCADA Dashboard"]
    INTERLOCK --> DB
    VPLC --> EMS --> DB
    DB --> AI --> UI
```

---

## 2. Các Phân hệ Chức năng Chính

1. **Trung tâm SCADA & Digital Twin (`/scada`):**
   - Sơ đồ P&ID SVG chuyển động theo RPM thực, mực chất lỏng **Bồn Thanh Trùng**, dòng chảy đường ống, trạng thái đèn **`SAFE / ALARM / LATCHED`** và còi Web Audio API.
   - Bảng điều khiển 2 chiều (Rơ-le, Biến tần `0–60 Hz`, Van `0–100%`), Fault Injection kiểm chứng **Auto-Interlock Latching (< 500ms)**, nhãn thông số tiếng Việt 100%, và nút **E-STOP Toàn Nhà Máy** ngay trên Topbar.
2. **Điều hành Mẻ Sản Xuất Tự Động — MES (`/mes`):**
   - 3 công thức thực phẩm VSIP-02 (*Thanh trùng Sữa tươi 75°C*, *Tiệt trùng UHT Nước trái cây 121°C*, *Rửa đường ống CIP tự động*) tự động điều phối 4 giai đoạn trên Virtual PLC (*Bơm nạp liệu → Gia nhiệt & Giữ áp → Làm lạnh nhanh → Xả bồn hoàn tất*).
3. **Quản lý Năng lượng & Tín chỉ Carbon — EMS (`/ems`):**
   - Đo thời gian thực `kW`, `kWh` lũy kế ca, hệ số công suất `Cos φ` (cảnh báo khi `< 0.90`), tiền điện EVN (Giờ Bình thường / Cao điểm) và phát thải `CO₂ (kg)`.
4. **Telemetry & Bảo trì Dự đoán ISO 10816 + OEE (`/analytics`):**
   - Đồ thị sóng thời gian thực, chẩn đoán sức khỏe vòng bi Z-Score & RUL, chỉ số **OEE** ca sản xuất 8 giờ và nút 1-click tạo phiếu bảo trì CMMS.
5. **Quản lý Phiếu Bảo Trì Thiết Bị — CMMS (`/cmms`):**
   - Bảng Kanban 3 cột (*Chờ xử lý → Đang sửa chữa → Hoàn tất nghiệm thu*), tự động sinh phiếu khẩn cấp khi xảy ra Auto-Interlock.
6. **AI Chẩn đoán Nguyên nhân Gốc rễ (Topbar Drawer), Luật Tự động (`/rules`), Báo cáo QCVN ESG (`/audit`) & Edge Gateway SDK (`/hardware`).**

---

## 3. Tài khoản Demo 1-Click (Trang `/login`)

| Vai trò (`role`) | Email đăng nhập | Mật khẩu | Quyền hạn OT/IT |
| :--- | :--- | :--- | :--- |
| **Giám đốc Nhà máy (`PLANT_DIRECTOR`)** | `director@nexus-iiot.vn` | `Nexus@2026!` | Toàn quyền điều khiển, E-STOP, MES, EMS, CMMS, Luật tự động & ESG |
| **Kỹ sư SCADA (`CONTROL_ENGINEER`)** | `engineer@nexus-iiot.vn` | `Nexus@2026!` | Điều khiển Rơ-le, Biến tần, Van, chạy Mẻ MES, xử lý CMMS & Luật |
| **Nhân viên HSE (`VIEWER`)** | `viewer@nexus-iiot.vn` | `Nexus@2026!` | Chỉ giám sát & xuất báo cáo (bị chặn `403` khi gửi lệnh điều khiển OT) |

---

## 4. Cài đặt & Chạy Nhanh (1 Lệnh cho Ban Giám Khảo)

```bash
# 1. Cài đặt thư viện
npm install

# 2. Tự động tạo .env, khởi tạo SQLite Database V2.0 & nạp đầy đủ dữ liệu mẫu VSIP-02
npm run setup

# 3. Khởi chạy hệ thống
npm run dev
```

Mở trình duyệt tại **`http://localhost:3000`**.
