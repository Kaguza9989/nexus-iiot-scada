# ⚡ NEXUS SCADA V5.0 — Flagship Industrial Command Center Edition

> **Nền tảng Điều hành Nhà máy Thông minh Toàn diện (ISA-101 Aerospace Dark HMI + Interactive P&ID + 2.5D Floor Heatmap + `Ctrl+K` Command Palette + Wallboard Mode + PID Auto + What-If + DVR Historian + SHA-256 Ledger + ISA-95 UNS + MES/EMS/CMMS)**  
> Triển khai cho **Nhà máy Thực phẩm & Đồ uống VSIP-02 (KCN VSIP Bình Dương)**.

---

## 1. Điểm nhấn Giao diện & Trải nghiệm Phòng Điều khiển V5.0

1. **Hệ màu ISA-101 Dark Glassmorphism & Zero Layout Shift:**
   - Nền tối đa lớp (`bg-slate-950` / `backdrop-blur-md`), viền mảnh và đổ bóng ánh sáng theo trạng thái (`emerald`, `cyan`, `amber`, `rose`).
   - Toàn bộ đồng hồ đo, RPM, nhiệt độ, điện năng áp dụng `tabular-nums` chống rung giật chữ khi stream `1s`.
2. **Sơ đồ P&ID Kỹ thuật Tương tác & Drawer Điều khiển Nhanh:**
   - Bồn thanh trùng Inox cắt lớp thấy chất lỏng sóng sánh, động cơ VFD có cánh tản nhiệt & hào quang trạng thái, van tuyến tính có thanh độ mở, ống dẫn thay đổi tốc độ hạt dòng chảy theo lưu lượng thực (`L/phút`).
   - Rê chuột xem Tooltip kính mờ tức thì; bấm trực tiếp vào bất kỳ thiết bị nào để mở **Device Quick-Control Drawer** ngay bên phải.
3. **Bản đồ Không gian Phân xưởng 2.5D (Floor Plan Heatmap):**
   - Chuyển đổi trực tiếp giữa **Sơ đồ P&ID** và **Mặt bằng 4 Phân khu VSIP-02** (Khu Nguyên liệu, Khu Chế biến & Động lực, Kho lạnh `-18°C`, Trạm Nước thải & HSE) kèm vùng tỏa nhiệt / tán khí trực quan.
4. **Command Palette (`Ctrl+K`) & Chế độ Wallboard (`F11`):**
   - Nhấn `Ctrl+K` mở hộp lệnh tức thì tìm kiếm thiết bị (`MTR-01`, `PMP-01`, `LOTO`, `PID`), nhảy phân hệ hoặc kích hoạt thao tác nhanh.
   - Nhấn **Wallboard (F11)** thu gọn Sidebar, bung toàn màn hình trình chiếu Sơ đồ P&ID cùng dải KPI OEE/kW/Kho lạnh/Cảnh báo.
5. **Mẫu Báo cáo In Ấn Doanh nghiệp A4 (`ExecutiveReportModal`):**
   - Tại `/audit`, xem trước và In/Lưu PDF chuẩn A4 có Quốc hiệu, bảng QCVN 40:2011/BTNMT, mã QR/Root Hash SHA-256, biên bản giao ca và khung chữ ký 3 cấp.
6. **Tối ưu 60FPS:** Tách biểu đồ Recharts bằng `React.memo` và tắt hiệu ứng tái vẽ trên các chuỗi polling thời gian thực.

---

## 2. Tài khoản Trực ca & Phân quyền RBAC

| Vai trò (`role`) | Email đăng nhập | Mật khẩu | Quyền hạn OT/IT |
| :--- | :--- | :--- | :--- |
| **Giám đốc Nhà máy (`PLANT_DIRECTOR`)** | `director@nexus-iiot.vn` | `Nexus@2026!` | Toàn quyền OT, PID, LOTO, E-STOP, MES/HACCP, CMMS, Giao ca & Verify SHA-256 |
| **Kỹ sư SCADA (`CONTROL_ENGINEER`)** | `engineer@nexus-iiot.vn` | `Nexus@2026!` | Điều khiển Thiết bị, PID Auto, LOTO, ISA-18.2 ACK, MES, CMMS & Nhập kho |
| **Thanh tra An toàn (`SAFETY_AUDITOR`)** | `auditor@nexus-iiot.vn` | `Nexus@2026!` | Kiểm định chuỗi băm SHA-256 (`POST /api/audit/verify`) & In Báo cáo A4 (chặn `403` lệnh OT) |
| **Nhân viên HSE (`VIEWER`)** | `viewer@nexus-iiot.vn` | `Nexus@2026!` | Giám sát Digital Twin, What-If, UNS & xuất báo cáo (chặn `403` mọi lệnh OT) |

---

## 3. Cài đặt & Triển khai Nhanh

```bash
npm install
npm run setup
npm run dev
```

Mở trình duyệt tại **`http://localhost:3000`**.
