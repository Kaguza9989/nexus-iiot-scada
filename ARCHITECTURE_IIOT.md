# Kiến trúc Hệ thống NEXUS SCADA — Nền tảng IIoT & Giám sát Môi trường (Bảng D)

**NEXUS SCADA** là nền tảng Full-Stack IIoT hai chiều (Bi-directional Real-time IIoT) triển khai cho **Nhà máy Thực phẩm & Đồ uống VSIP-02 (KCN VSIP Bình Dương)**, phục vụ giám sát môi trường nhà xưởng (bụi mịn, khí CO/NH3, kho lạnh -18.6°C, nước thải QCVN), điều khiển dây chuyền Bồn áp suất thanh trùng & động cơ biến tần, bảo trì dự đoán vòng bi và sẵn sàng mở rộng phần cứng ESP32/PLC thực tế.

---

## 1. Kiến trúc Tổng thể (Hybrid Edge + Cloud SCADA)

```text
[ Cảm biến / Vi điều khiển ESP32 / PLC ] ──(HTTP POST + x-device-token / MQTT)──┐
                                                                                 ▼
[ Bộ Giả lập Vật lý Nhà máy (1s Loop) ] ──► [ HybridPlantEngine (Singleton) ] ◄──┘
                                                 │
         ┌───────────────────────────────────────┼──────────────────────────────────────┐
         ▼                                       ▼                                      ▼
[ Auto-Interlock (<500ms) ]            [ SSE Stream (/api/telemetry/stream) ]   [ Prisma ORM ]
(Rules Engine IF-THEN + Safety)        (Đẩy Digital Twin SVG mỗi 1 giây)        (SQLite / TimescaleDB)
```

---

## 2. Cơ sở Dữ liệu Chuỗi Thời gian & Điều khiển (`prisma/schema.prisma`)

- `User`: Quản lý nhân sự vận hành với 3 cấp quyền OT/IT (`PLANT_DIRECTOR`, `CONTROL_ENGINEER`, `VIEWER`).
- `Device`: 8 thiết bị thuộc 2 phân khu (`ZONE_A`: `MTR-01`, `PMP-01`, `VLV-01`, `FAN-01`; `ZONE_B`: `ENV-PM25`, `ENV-GAS`, `ENV-COLD`, `ENV-WW`), lưu `deviceToken` riêng để xác thực phần cứng ESP32.
- `TelemetryReading`: Dữ liệu chuỗi thời gian (Nhiệt độ, Độ rung, RPM, Ampe, Áp suất, Lưu lượng, PM2.5, CO, NH3, pH nước thải), phân biệt rõ nguồn `SIMULATOR` vs `ESP32_HARDWARE`.
- `AutomationRule`: Luật tự động hóa không cần sửa code (`IF Device.Metric > Threshold THEN Action`).
- `AlarmEvent`: Chuỗi cảnh báo phân cấp `INFO` / `WARNING` / `CRITICAL` kèm quy trình `ACTIVE -> ACKNOWLEDGED -> RESOLVED`.
- `ControlAuditLog`: Nhật ký kiểm toán bất biến ghi vết mọi lệnh điều khiển từ người vận hành, nút E-STOP và Auto-Interlock.

---

## 3. Bảo mật Công nghiệp OT/IT (Defense-in-Depth)

1. **Xác thực & Phiên làm việc:** Mật khẩu băm bằng `bcryptjs`, JWT (`jose` HS256) lưu trong Cookie **`HttpOnly`**, `SameSite=Lax`.
2. **Phân quyền RBAC 3 cấp độ:**
   - `PLANT_DIRECTOR` & `CONTROL_ENGINEER`: Được phép gửi lệnh đóng/ngắt Rơ-le, kéo tần số Biến tần Hz, mở Van %, kích hoạt Fault Injection, E-STOP và chỉnh sửa Luật Tự động hóa.
   - `VIEWER`: Chỉ xem Digital Twin, biểu đồ và xuất báo cáo ESG; bị Edge Middleware và API Controller chặn **`403 Forbidden`** nếu cố gửi lệnh OT.
3. **An toàn 2 bước cho Dừng Khẩn Cấp (E-STOP):** Yêu cầu nhập đúng mã xác nhận `ESTOP` tại hộp thoại xác nhận trước khi thực thi ngắt toàn bộ Phân khu A và mở Van xả áp 100%.
4. **Xác thực Phần cứng Edge:** Mạch ESP32/PLC bắt buộc gửi header `x-device-token` hợp lệ và chịu giới hạn tần suất (Rate Limiting) 120 gói/phút/thiết bị.

---

## 4. Thuật toán Bảo trì Dự đoán (ISO 10816) & Chỉ số OEE

- **Bảo trì Dự đoán (`AnalyticsService.getPredictiveAndTelemetry`):**
  - Đánh giá độ rung trục chính `MTR-01` theo phân vùng chuẩn **ISO 10816** (`ZONE_A_GOOD` < 2.8 mm/s → `ZONE_D_CRITICAL` ≥ 7.1 mm/s).
  - Tính **Z-Score bất thường** so với trung bình trượt 36 mẫu và độ dốc nhiệt (°C/phút), suy ra **Điểm sức khỏe vòng bi (0–100%)** và **Tuổi thọ còn lại ước tính (RUL giờ)**.
- **OEE (Overall Equipment Effectiveness):**
  - `Availability`: Tỷ lệ thời gian máy chạy ổn định trên tổng thời gian quan trắc.
  - `Performance`: Tốc độ quay thực tế so với tốc độ định mức `1500 RPM`.
  - `Quality`: Tỷ lệ mẫu vận hành nằm trong dải nhiệt độ & độ rung an toàn.

---

## 5. Triển khai Sản xuất với TimescaleDB & Mosquitto MQTT

Cấu hình triển khai thực tế đã đóng gói trong `docker-compose.yml`:
1. **`timescale/timescaledb:latest-pg16`**: Lưu trữ hàng trăm triệu dòng `TelemetryReading` dưới dạng Hypertable tối ưu truy vấn chuỗi thời gian.
2. **`eclipse-mosquitto:2`**: MQTT Broker nhận gói tin nhẹ từ hàng nghìn cảm biến ESP32/PLC ngoài nhà xưởng.
3. **`nexus-scada-web`**: Ứng dụng Next.js Standalone kết nối trực tiếp TimescaleDB và MQTT Broker.
