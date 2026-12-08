# 🎤 HƯỚNG DẪN DEMO & PHẢN BIỆN HỘI ĐỒNG — NEXUS V7.0 GOLDEN MASTER (BẢNG D)

> **Đề tài:** *NEXUS AIoT & Blockchain SCADA — Nền tảng Số hóa Vận hành Xanh, Tự động hóa Vòng kín & Truy xuất Nguồn gốc Bất biến cho Nhà máy Thực phẩm & Đồ uống VSIP-02*  
> **Bảng thi:** Bảng D — Trí tuệ nhân tạo (AI), Chuỗi khối (Blockchain) & Internet vạn vật thông minh (AIoT / IIoT)

---

## PHẦN I: KỊCH BẢN TRÌNH DIỄN 5 PHÚT TRÊN SÂN KHẤU (TIMELINE TỪNG GIÂY)

### Phút 0:00 – 1:00 | Ấn tượng đầu tiên: Command Center & Digital Twin Vật lý
- **Màn hình:** Đăng nhập bằng 1-click tài khoản **Giám đốc Nhà máy (`PLANT_DIRECTOR`)**, bật chế độ **Wallboard (`F11`)**.
- **Lời dẫn:** *"Thưa Hội đồng, doanh nghiệp SMEs Việt Nam gặp 3 rào cản: thiếu tự động hóa an toàn OT, rủi ro bị làm giả nhật ký chất lượng/môi trường khi xuất khẩu, và chi phí điện giờ cao điểm. NEXUS V7.0 hợp nhất trọn vẹn 3 công nghệ Bảng D vào một phòng điều hành thực chiến cho nhà máy VSIP-02."*
- **Thao tác:** Kéo thanh tần số biến tần `MTR-01` hoặc bật **PID Auto-Control** -> chỉ cho Giám khảo thấy công thức vật lý liên kết chặt chẽ: Tần số tăng -> `RPM`, dòng điện (`A`), nhiệt độ bồn thanh trùng (`°C`) tăng đồng bộ; Van làm mát `VLV-01` tự động điều tiết theo `Error = SP - PV`.

### Phút 1:00 – 2:00 | An toàn OT Cấp Tập đoàn: Auto-Interlock <500ms, LOTO & DVR 120s
- **Thao tác:**
  1. Bấm **Diễn tập sự cố quá nhiệt (`MOTOR_JAM_OVERHEAT`)** trong Bảng FAT/SAT.
  2. Chỉ ngay trạng thái **AUTO-INTERLOCK LATCHED (<500ms)**: Động cơ `MTR-01` tự cắt nguồn, `RPM = 0`, độ rung triệt tiêu về vùng deadband tĩnh (`<= 0.04 mm/s`), Van làm mát mở 100%, còi báo động ISA-18.2 phát âm thanh.
  3. Bấm **Clear Faults**, chuyển sang tab **Khóa LOTO** -> Khóa bảo trì `MTR-01` -> Thử bấm Khởi động lại động cơ để chứng minh **chặn cứng ở tầng Backend Engine**. Mở khóa LOTO.
  4. Mở **Hộp đen DVR 120s**, tua lại đường cong sự cố vừa xảy ra.

### Phút 2:00 – 3:00 | Trụ cột AI: Edge Computer Vision & NEXUS AI Copilot (LLM)
- **Thao tác:**
  1. Vào tab **`/vision` (AI Vision Edge Camera)**: Bật mô phỏng `CAM-01` phát hiện nhân sự thiếu mũ bảo hộ/áo phản quang vào vùng LOTO -> Tự động đẩy cảnh báo lên ISA-18.2; `CAM-02` phát hiện chai lỗi nắp -> Kích hoạt tay gạt khí nén loại sản phẩm. *(Nếu sẵn file ảnh mẫu, tải trực tiếp lên để AI Vision phân tích đa phương thức)*.
  2. Mở widget **NEXUS AI Copilot** ở góc màn hình -> Bấm nút gợi ý **"Phân tích sự cố & Gợi ý tối ưu EVN"** -> AI đọc Telemetry real-time để trả lời chi tiết bằng tiếng Việt chuyên ngành (hoạt động mượt cả khi dùng Google Gemini API lẫn chế độ Local Context-Aware khi mất mạng).

### Phút 3:00 – 4:15 | Trụ cột Blockchain & Quét Mã QR Thật Bằng Điện Thoại
- **Thao tác:**
  1. Vào tab **`/blockchain` (Blockchain Explorer)** -> Nhấn **"Đúc Block Quan trắc QCVN"**, chỉ cho Giám khảo thấy `Prev Hash`, `Merkle Root`, `TxHash`, và `Validator PoA`.
  2. Bấm **"Hộ chiếu Số QR"** của lô `VSIP-2026-001` để mở trang công khai **`/trace/[batchId]`**.
  3. **Khoảnh khắc ăn điểm tuyệt đối:** Mời Ban Giám khảo **đưa điện thoại cá nhân lên quét trực tiếp mã QR trên màn chiếu** (nếu đã deploy Cloud/Vercel hoặc cùng mạng LAN). Điện thoại mở ngay Hộ chiếu Số với nhiệt độ đỉnh HACCP và dấu chân Carbon (`kg CO₂`).
  4. Trên màn chiếu, bấm **"Giả lập sửa trộm DB"** -> Trang ngay lập tức báo **ĐỎ: PHÁT HIỆN DỮ LIỆU BỊ SỬA TRÁI PHÉP** vì sai lệch Merkle Root! Bấm **"Khôi phục Block hợp lệ"** để đưa chuỗi về Xanh.

### Phút 4:15 – 5:00 | Tổng kết Giá trị Thương mại & Khả năng Mở rộng
- **Thao tác:** Mở nhanh tab **MES & CMMS** + **Xuất Báo cáo Kiểm toán A4** (có chữ ký số SHA-256).
- **Chốt hạ:** *"NEXUS V7.0 không chỉ là đồ án giao diện — toàn bộ Engine vật lý, PID, Interlock, SHA-256 và Blockchain đã được kiểm thử tự động 100% qua `npm run verify`, sẵn sàng đóng gói Docker hoặc kết nối PLC/ESP32 qua Edge Gateway SDK để triển khai cho các nhà máy SMEs Việt Nam."*

---

## PHẦN II: 8 CÂU HỎI PHẢN BIỆN HÓC BÚA & ĐÁP ÁN CHUẨN KỸ SƯ

### 1. Hội đồng: *"Các bạn không có mạch phần cứng PLC/ESP32 trên sân khấu, làm sao chứng minh đây không phải đồ họa giả lập cứng (hardcoded UI)?"*
- **Trả lời:** Toàn bộ thông số trên P&ID đến từ **Virtual PLC Physics Engine** chạy chu kỳ 1 giây tại `src/server/engine/plant-engine.ts` kết hợp thuật toán **PID vòng kín (`Kp, Ki, Kd`)**. Khi chúng em thay đổi tần số hoặc Setpoint, dòng điện, lưu lượng, áp suất và nhiệt độ biến thiên theo phương trình cân bằng nhiệt và thủy lực thực tế — đồng thời có sẵn **Edge Gateway SDK (MQTT Sparkplug B / ESP32 C++ Firmware)** để cắm mạch thật chạy ngay mà không cần sửa UI. Toàn bộ logic này đều vượt qua bộ test tự động `npm run verify`.

### 2. Hội đồng: *"Nếu hội trường mất Internet hoặc hết quota Gemini API, tính năng AI Copilot có bị lỗi crash không?"*
- **Trả lời:** Không bao giờ chết. Chúng em thiết kế kiến trúc **Hybrid LLM Fallback**: nếu có `GEMINI_API_KEY` hợp lệ, hệ thống gọi **Google Gemini (`@google/genai`)** kèm snapshot Telemetry thời gian thực; nếu offline hoặc chưa cấu hình key, hệ thống tự chuyển mượt sang **Local Context-Aware AI Engine** đọc trực tiếp dòng điện, nhiệt độ, QCVN, khung giờ điện EVN (Cao điểm/Thấp điểm) và nhật ký báo động để phản hồi ngay lập tức trong <50ms.

### 3. Hội đồng: *"Blockchain trong hệ thống là Public Chain (Ethereum/Solana) hay Private? Tại sao lại chạy trên cơ sở dữ liệu nội bộ?"*
- **Trả lời:** Trong công nghiệp thực phẩm và OT/SCADA, việc đẩy dữ liệu thô từng giây lên Public Chain gây tắc nghẽn và tốn phí Gas. Chúng em chọn kiến trúc **Consortium Proof-of-Authority (PoA) Ledger** theo chuẩn **Hyperledger/Enterprise Traceability**: mỗi Block gom dữ liệu lô hàng HACCP & QCVN bằng **Merkle Root SHA-256**, liên kết `PrevHash` tuyến tính và ký bằng `Validator Signature`. Bất kỳ tác động sửa trực tiếp một ký tự trong DB đều bị `verifyBlockchain()` phát hiện sai lệch hash tức thì — đúng như màn **"Giả lập sửa trộm DB"** vừa trình diễn.

### 4. Hội đồng: *"Khi deploy lên Cloud miễn phí như Vercel (Serverless read-only), SQLite có bị lỗi `EROFS: read-only file system` không?"*
- **Trả lời:** Ở bản **V7.0 Golden Master**, chúng em đã giải quyết triệt để vấn đề này trong `src/lib/prisma.ts`: khi phát hiện môi trường Serverless read-only (`VERCEL` / `AWS_LAMBDA`), hệ thống tự động sao chép file cơ sở dữ liệu mẫu đã seed sẵn (`prisma/seed-template.db`) vào thư mục ghi tạm (`/tmp/nexus.db`), còn trên Docker/VPS thì lưu bền vững tại volume `/app/data/nexus.db`, và hỗ trợ kết nối PostgreSQL/TimescaleDB khi mở rộng quy mô tập đoàn.

### 5. Hội đồng: *"Mã QR truy xuất nguồn gốc (`/trace/[batchId]`) có mở được trên điện thoại ngoài sân khấu không?"*
- **Trả lời:** Có ạ. Ở V7.0, đường dẫn QR không hề hardcode `localhost:3000`, mà đồng bộ động theo **`x-forwarded-host` / `NEXT_PUBLIC_APP_URL`** ở Server SSR và **`window.location.origin`** ở phía Client. Khi ứng dụng chạy trên tên miền Cloud thật, điện thoại quét QR sẽ mở trực tiếp Hộ chiếu Số công khai không cần đăng nhập (route public trong `middleware.ts`), trong khi toàn bộ API điều khiển OT vẫn bị khóa chặt bởi JWT HttpOnly + RBAC.

### 6. Hội đồng: *"Làm sao ngăn trường hợp Thanh tra môi trường hoặc Hacker nội bộ sửa lịch sử xả thải QCVN trong quá khứ?"*
- **Trả lời:** Ngoài lớp Blockchain theo lô, mọi bản ghi `EnvironmentReading` và `AuditLog` đều được đóng dấu chuỗi băm tuần tự **SHA-256 Append-Only Ledger** (`prevHash` + `payloadHash` -> `entryHash`). Chức năng Kiểm toán viên (`SAFETY_AUDITOR`) quét lại toàn bộ chuỗi từ bản ghi gốc để phát hiện nếu có dòng dữ liệu nào bị xóa hoặc chỉnh sửa trái phép.

### 7. Hội đồng: *"Khi vòng kín PID Auto đang chạy mà Kỹ sư muốn can thiệp khóa LOTO bảo trì thì có bị xung đột lệnh không?"*
- **Trả lời:** Không, vì chúng em áp dụng **phân cấp ưu tiên an toàn chuẩn IEC 61511**: `E-STOP` và `LOTO` luôn nằm ở tầng cao nhất (**Hard-Interlock Priority**). Nếu cố bật PID Auto khi `MTR-01` hoặc `VLV-01` đang khóa LOTO, Engine từ chối ngay lập tức; và nếu đang chạy PID mà bật LOTO/E-STOP, động cơ bị cắt nguồn và khóa cưỡng bức hoàn toàn.

### 8. Hội đồng: *"Chi phí triển khai hệ thống này cho một nhà máy SMEs Việt Nam là bao nhiêu? Hướng thương mại hóa thế nào?"*
- **Trả lời:** Điểm mạnh lớn nhất của NEXUS là **tận dụng phần cứng giá rẻ & kiến trúc Web mở**: thay vì mua bản quyền SCADA ngoại đắt đỏ hàng chục nghìn USD, nhà máy SMEs chỉ cần một máy chủ mini/Docker nội bộ kèm vài node **ESP32/Modbus RTU Gateway (~500 nghìn đồng/điểm đo)**. Doanh nghiệp thu hồi vốn nhanh nhờ giảm tiền điện giờ cao điểm EVN, ngăn sự cố cháy hỏng động cơ qua Interlock <500ms, và đạt chứng chỉ truy xuất nguồn gốc QR/ESG để xuất khẩu.
