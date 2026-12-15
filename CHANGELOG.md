# Changelog — NEXUS SCADA (Bảng D: AI, Blockchain & AIoT)

## [Đã hoàn thiện] Nâng cấp toàn diện sẵn sàng Demo Thi Bảng D

### P0 — Sửa lỗi lõi & Vá bảo mật
- Sửa lỗi `runWhatIfSimulation` trong `src/server/engine/plant-engine.ts` và đồng bộ `CLEAR_FAULTS` xuống Database giúp `npm run verify` pass 100%.
- Khóa API `/api/blockchain/tamper-test` (gỡ khỏi `PUBLIC_PATHS`, yêu cầu đăng nhập & vai trò `PLANT_DIRECTOR` / `CONTROL_ENGINEER` / `SAFETY_AUDITOR`, ghi Audit Log SHA-256).
- Chuyển cổng `/trace/[batchId]` thành công khai **chỉ-đọc (Read-Only)**, loại bỏ hoàn toàn nút sửa trộm DB khỏi trang công khai.
- Ẩn/mask `deviceToken` đối với `VIEWER` và `SAFETY_AUDITOR` tại `/hardware` và `/api/hardware/devices`; thay token mẫu trong snippet firmware C++ bằng placeholder.
- Loại bỏ fallback `JWT_SECRET` tĩnh trong production (`src/lib/jwt.ts` dùng Web Crypto tương thích Edge Runtime).
- Thêm rate-limit cho `/api/ai/copilot`, `/api/vision/inspect`, `/api/vision/events`; sửa `/api/rules/[id]` dùng `appendSignedAuditLog`; ẩn chi tiết lỗi raw tại `/api/health`.

### P1 — Trang Giám sát Môi trường, Xác nhận An toàn & Ổn định Realtime
- Bổ sung trang `/environment` cùng API `/api/environment/history` & `/api/environment/export` (ngưỡng màu 3 cấp QCVN, biểu đồ Area/Line, lọc khoảng thời gian & trạm cảm biến, xuất CSV, responsive mobile + trạng thái loading/empty/error).
- Xây dựng `<ConfirmActionModal />` xác nhận thao tác nguy hiểm (nêu rõ thiết bị & hậu quả, không dùng `confirm()` trình duyệt) kết hợp kiểm tra quyền + `confirmRiskAck` phía server.
- Gộp kết nối SSE `/api/telemetry/stream` vào `TelemetryStreamProvider` dùng chung, tự động kết nối lại theo exponential backoff khi mất mạng, hiển thị trạng thái kết nối và dọn dẹp listener/timer chống rò rỉ bộ nhớ.
- Tách vòng lặp animation `120ms` trong `/vision` sang `LiveVisionCameras` memoized để tránh re-render toàn trang.

### P2 & Bước 2–3 — Trọng tâm Bảng D, UI/UX & 3 Trụ cột
- **Sidebar 3 nhóm Bảng D:** `1. AIoT & Điều khiển`, `2. AI Ứng dụng`, `3. Blockchain & Truy xuất`; nhóm `Mở rộng` (`MES`, `EMS`, `Telemetry & OEE`, `CMMS`, `SOE & ESG`, `/hardware`) thu gọn mặc định; tên menu không bị cắt chữ và có tooltip.
- **Sửa lỗi giao diện:** Dời đồng hồ áp suất ra vai trên-phải ngoài thân bồn để không che nhãn `BỒN THANH TRÙNG`; chỉ giữ 1 nút ARIA tròn nhỏ góc dưới phải (bỏ nút trùng trên header); gom tiện ích header gọn gàng, giữ nút `E-STOP` luôn nổi bật và bỏ nút/modal E-STOP trùng.
- **Dark/Light mode & Song ngữ VI/EN:** Đồng bộ giao diện sáng/tối cho Drawer điều khiển, ARIA, Blockchain, `/trace/[batchId]`, thêm `loading.tsx`, `error.tsx` và bộ chuyển đổi `VI / EN`.
- **AIoT Simulator Toggle:** Thêm nút Bật/Tắt Simulator (`/api/control/simulator`), nhãn `Dữ liệu mô phỏng (Simulator 1Hz)` và link hướng dẫn phần cứng `/hardware`.
- **AI Anomaly & Forecast:** Đưa `AiAnomalyForecastCard` (Z-Score ISO 10816, dự báo nhiệt +15p, RUL, bất thường môi trường) lên luồng chính `/environment` và `/vision`; ARIA hiển thị rõ model/API đang dùng, dòng nhắc an toàn và bắt buộc người dùng xác nhận trước lệnh nguy hiểm.
- **Blockchain Flow:** Bổ sung thanh hướng dẫn 6 bước trên `/blockchain` và hiển thị hành trình lô + dữ liệu môi trường niêm phong SHA-256 trên `/trace/[batchId]`.

### Bước 4 & 5 — Trình diễn Demo & Tài liệu
- Trang Landing bổ sung Sơ đồ Kiến trúc 3 Trụ cột, nút **"Xem demo"**, mục Nhóm thực hiện đọc từ `src/lib/site-config.ts` (`[Tên thành viên / Trường HUTECH]`).
- Bổ sung **Demo Mode** 7 bước (3–5 phút), sử dụng lại nút **"Mô phỏng sự cố"** và **"Khôi phục bình thường"** ngay trên `/environment` (qua `/api/control/fault-inject`).
- Hoàn thiện `README.md` và `CHANGELOG.md`.

---

## Việc còn tồn đọng / Hướng mở rộng sau cuộc thi
1. **Điền thông tin nhóm thực hiện:** Cập nhật tên thành viên và GVHD thực tế trong `src/lib/site-config.ts` (thay cho placeholder `[Tên thành viên / Trường HUTECH]`).
2. **Chụp ảnh màn hình thật:** Chụp 4 màn hình ứng dụng sau khi chạy `npm run dev` và lưu vào `docs/screenshots/` theo danh sách trong `README.md`.
3. **Kết nối phần cứng thật (nếu mang board ESP32 lên sân khấu):** Nạp firmware từ `/hardware` kèm token thật của thiết bị, tắt Simulator nếu muốn trình diễn 100% dữ liệu từ cảm biến vật lý.
4. **Cấu hình LLM Live (tùy chọn):** Đảm bảo `AI_API_KEY` và `AI_BASE_URL` trong `.env` hoạt động ổn định nếu dùng mạng hội trường (nếu mất mạng, ARIA tự động chuyển sang Local Telemetry AI).
