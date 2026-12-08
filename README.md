# ⚡ NEXUS AIoT & BLOCKCHAIN SCADA V7.0 (GOLDEN MASTER)

> **Nền tảng Hợp nhất 3 Trụ cột Công nghệ Bảng D: Trí tuệ nhân tạo (AI LLM & Computer Vision) • Chuỗi khối (Blockchain & QR Traceability) • Internet vạn vật Công nghiệp (Industrial AIoT SCADA)**  
> Triển khai cho bài toán sản xuất xanh & minh bạch nguồn gốc thực phẩm tại **Nhà máy Thực phẩm & Đồ uống VSIP-02 (KCN VSIP Bình Dương)**.

---

## 1. Kiến trúc Hội tụ AI + Blockchain + AIoT (V7.0 Golden Master)

```mermaid
flowchart LR
    subgraph AIOT["1. Trụ cột Industrial AIoT & Digital Twin"]
        SCADA["P&ID SVG 60FPS + Floor Heatmap\nPID Closed-Loop • LOTO • What-If Sandbox"]
        DVR["Hộp đen DVR 120s\nISA-18.2 Alarms • ISA-95 UNS (OPC-UA / Sparkplug B)"]
    end

    subgraph AI["2. Trụ cột AI Tạo sinh & Thị giác Máy tính"]
        LLM["NEXUS AI Copilot\n(Gemini 4 Hydrogen + Local Telemetry AI)"]
        VISION["Edge Computer Vision\nCAM-01 PPE Safety & CAM-02 Packaging QC"]
    end

    subgraph CHAIN["3. Trụ cột Chuỗi khối & Hộ chiếu Số QR"]
        BC["Nexus Consortium Blockchain\n(Block # • Merkle Root • TxHash • Validator PoA)"]
        QR["Public QR Product Passport (/trace/[batchId])\nHACCP + Carbon Footprint + Tamper Detection"]
    end

    SCADA --> LLM
    VISION --> SCADA
    SCADA --> BC --> QR
    DVR --> SCADA
```

---

## 2. Chi tiết 3 Trụ cột V6.0

1. **AI Tạo sinh & Thị giác Máy tính (`/vision`, Corner Copilot):**
   - **NEXUS AI Copilot:** Nút nổi góc màn hình hỗ trợ **Google Gemini 4 Hydrogen (`@google/genai`)** và **Local Context-Aware AI Engine** tự đọc thông số Telemetry 1s để chẩn đoán sự cố, tối ưu điện EVN và soạn biên bản kỹ thuật ngay cả khi offline.
   - **AI Vision Edge Camera (`/vision`):** `CAM-01` phát hiện thiếu mũ bảo hộ/áo phản quang vùng LOTO; `CAM-02` đếm chai & phát hiện lỗi nắp kích hoạt tay gạt khí nén; hỗ trợ tải ảnh thật từ máy tính để nhận diện đa phương thức.
2. **Chuỗi khối Xác thực Nguồn gốc & Môi trường (`/blockchain`, `/trace/[batchId]`):**
   - Đúc Block (`GENESIS`, `HACCP_BATCH`, `QCVN_ENV`) tự động khi hoàn tất mẻ MES hoặc định kỳ quan trắc QCVN 40:2011/BTNMT với đầy đủ `Prev Hash`, `Merkle Root`, `TxHash`, `Validator Signature`.
   - Mỗi lô sản xuất sinh **Mã QR thật** dẫn tới cổng công khai `/trace/[batchId]` (Digital Product Passport) hiển thị hành trình thanh trùng, phát thải Carbon xanh (`kg CO₂`) và tính năng **"Giả lập sửa trộm DB"** để kiểm chứng khả năng phát hiện sai lệch Hash tức thì.
3. **Industrial AIoT SCADA & Command Center V5.0:**
   - Hệ màu ISA-101 Dark Glassmorphism, `Ctrl+K` Command Palette, chế độ trình chiếu **Wallboard (F11)**, Vòng kín **PID Auto**, Mô phỏng **What-If**, Hộp đen **DVR 120s**, **ISA-95 UNS Tag Browser**, **CMMS Spare Parts** và mẫu báo cáo **A4 Executive Report**.

---

## 3. Tài khoản Trực ca & Phân quyền RBAC

| Vai trò (`role`) | Email đăng nhập | Mật khẩu | Quyền hạn OT/IT |
| :--- | :--- | :--- | :--- |
| **Giám đốc Nhà máy (`PLANT_DIRECTOR`)** | `director@nexus-iiot.vn` | `Nexus@2026!` | Toàn quyền OT, PID, LOTO, E-STOP, MES, CMMS, Blockchain Mint & Verify |
| **Kỹ sư SCADA (`CONTROL_ENGINEER`)** | `engineer@nexus-iiot.vn` | `Nexus@2026!` | Điều khiển Thiết bị, PID, LOTO, AI Vision, MES, CMMS & Đúc Block |
| **Thanh tra An toàn (`SAFETY_AUDITOR`)** | `auditor@nexus-iiot.vn` | `Nexus@2026!` | Kiểm định chuỗi băm SHA-256 / Blockchain & In Báo cáo A4 (chặn `403` lệnh OT) |
| **Nhân viên HSE (`VIEWER`)** | `viewer@nexus-iiot.vn` | `Nexus@2026!` | Giám sát Digital Twin, AI Copilot, Vision & Blockchain (chặn `403` lệnh OT) |

---

## 4. Cài đặt, Kiểm thử Tự động & Triển khai Cloud/Docker

### Chạy Local (Development / Demo Sân khấu)
```bash
npm install
npm run setup
npm run verify
npm run dev
```
- `npm run setup`: Tự động sinh Prisma Client, khởi tạo CSDL mẫu, seed toàn bộ thiết bị/lô mẻ/Blockchain và đóng gói `prisma/seed-template.db`.
- `npm run verify`: Chạy bộ kiểm thử tự động `scripts/verify-system.ts` xác minh **PID Closed-Loop + What-If**, **Auto-Interlock <500ms + 0-RPM Deadband + LOTO**, và **SHA-256 Ledger + Blockchain Tamper Detection**.
- Mở trình duyệt tại **`http://localhost:3000`** (hoặc cổng công khai **`/trace/VSIP-2026-001`**).

### Cloud Deployment (Vercel / Serverless & Docker)
- **Vercel / Serverless:** `src/lib/prisma.ts` tự động phát hiện môi trường read-only và sao chép `prisma/seed-template.db` sang `/tmp/nexus.db` (hoặc dùng `DATABASE_URL` PostgreSQL/LibSQL nếu được cấu hình), không gặp lỗi `EROFS`. Mã QR tại `/trace/[batchId]` tự đồng bộ tên miền thực (`NEXT_PUBLIC_APP_URL` / `x-forwarded-host` / `window.location.origin`).
- **Docker Compose:** Chạy `docker compose up --build -d` (CSDL SQLite lưu bền vững tại volume `/app/data/nexus.db`, kèm Mosquitto MQTT broker).
- **Tài liệu trình diễn Bảng D:** Xem kịch bản demo 5 phút & 8 câu hỏi phản biện tại [PITCH_DECK_GUIDE.md](PITCH_DECK_GUIDE.md).
