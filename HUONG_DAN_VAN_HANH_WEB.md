# 📘 HƯỚNG DẪN VẬN HÀNH TOÀN BỘ HỆ THỐNG WEB — NEXUS SCADA ENTERPRISE

> **Bối cảnh vận hành:** **Nhà máy Thực phẩm & Đồ uống VSIP-02 (KCN VSIP Bình Dương)**  
> **Nền tảng:** Hệ thống hợp nhất **AIoT SCADA • Digital Twin • MES/EMS/CMMS • Giám sát Thị giác AI • Chuỗi khối Truy xuất QR • Trợ lý Kỹ thuật ARIA**

---

## PHẦN 1: KHỞI ĐỘNG & TRUY CẬP HỆ THỐNG

### 1.1. Chạy trực tiếp trên máy (Development / Trình diễn)
Mở terminal tại thư mục dự án `c:\BaiThiHutech` và chạy lần lượt:
```bash
npm install        # Chỉ cần chạy 1 lần đầu tiên nếu mới tải mã nguồn
npm run setup      # Tạo CSDL mẫu, seed thiết bị/lô mẻ/Blockchain & seed-template.db
npm run verify     # Chạy kiểm thử tự động PID, Interlock <500ms, LOTO & Blockchain SHA-256
npm run dev        # Khởi chạy web tại http://localhost:3000
```
- **Trang chủ giới thiệu:** `http://localhost:3000`
- **Trang đăng nhập vận hành:** `http://localhost:3000/login`
- **Cổng Hộ chiếu Số QR công khai (không cần đăng nhập):** `http://localhost:3000/trace/VSIP-2026-001`

### 1.2. Chạy bằng Docker Production
```bash
docker compose up --build -d
```
- Web chạy tại cổng `3000`, dữ liệu SQLite lưu bền vững trong volume `/app/data/nexus.db`, kèm broker MQTT Eclipse Mosquitto.
- Khi deploy lên **Vercel / Serverless**, `src/lib/prisma.ts` tự động sao chép `prisma/seed-template.db` sang `/tmp/nexus.db` để không gặp lỗi read-only (`EROFS`), đồng thời mã QR tại `/trace/[batchId]` tự nhận diện domain thật qua `NEXT_PUBLIC_APP_URL` / `x-forwarded-host` / `window.location.origin`.

---

## PHẦN 2: ĐĂNG NHẬP & PHÂN QUYỀN 4 VAI TRÒ (RBAC)

Tại trang `/login`, bạn có thể nhập tài khoản hoặc bấm **Chuyển nhanh Tài khoản Trực ca (Môi trường Staging/FAT)** để đăng nhập 1-click:

| Vai trò (`role`) | Email | Mật khẩu | Quyền hạn thực tế trên Web |
| :--- | :--- | :--- | :--- |
| **Giám đốc Nhà máy (`PLANT_DIRECTOR`)** | `director@nexus-iiot.vn` | `Nexus@2026!` | Toàn quyền: Điều khiển OT, Biến tần, Van, PID, Khóa LOTO, E-STOP, chạy/hủy mẻ MES, chuyển giá điện EVN, tạo phiếu CMMS, ghi nhận Khối Blockchain & dùng ARIA ra lệnh. |
| **Kỹ sư SCADA (`CONTROL_ENGINEER`)** | `engineer@nexus-iiot.vn` | `Nexus@2026!` | Toàn quyền vận hành kỹ thuật OT, PID, LOTO, E-STOP, MES, EMS, CMMS, AI Vision, Blockchain & ra lệnh qua ARIA. |
| **Thanh tra An toàn (`SAFETY_AUDITOR`)** | `auditor@nexus-iiot.vn` | `Nexus@2026!` | Xem toàn bộ giao diện, kiểm định chuỗi băm SHA-256 / Blockchain, in Báo cáo A4 ESG. **Bị chặn (`403`)** mọi lệnh điều khiển máy móc OT. |
| **Nhân viên HSE (`VIEWER`)** | `viewer@nexus-iiot.vn` | `Nexus@2026!` | Chỉ giám sát thông số & hỏi thông tin. **Bị chặn (`403`)** toàn bộ lệnh bật/tắt/chỉnh máy (kể cả khi nhắn ARIA). |

---

## PHẦN 3: THANH CÔNG CỤ TOÀN CỤC (TOPBAR) & PHÍM TẮT

Thanh Topbar nằm cố định phía trên mọi trang điều hành với các công cụ dùng chung:

1. **Hộp lệnh nhanh (`Ctrl+K` / nút `Tìm lệnh`):** Bật cửa sổ tìm kiếm để nhảy nhanh tới bất kỳ phân hệ nào, chọn nhanh thiết bị, mở Bàn giao Ca hoặc bật Wallboard bằng bàn phím.
2. **Chế độ Trình chiếu (`Wallboard (F11)`):** Ẩn Sidebar, phóng toàn màn hình khu vực giám sát P&ID và dải KPI lớn để chiếu lên màn hình trung tâm / hội trường.
3. **Bàn giao Ca trực:** Mở ngăn ghi nhận và ký biên bản bàn giao giữa Ca 1 / Ca 2 / Ca 3 (lưu trực tiếp xuống CSDL kèm nhật ký SOE).
4. **Nút `Trợ lý Kỹ thuật ARIA`:** Mở/đóng khung trợ lý AI thông minh ở góc phải màn hình (xem chi tiết ở **Phần 5**).
5. **Nút Đỏ `E-STOP (DỪNG KHẨN CẤP)` (Bảo vệ 2 bước):**
   - Khi bấm yêu cầu gõ chính xác chữ `ESTOP` để xác nhận tránh bấm nhầm.
   - Khi kích hoạt: Ngắt khẩn cấp toàn bộ Phân khu A (`MTR-01`, `PMP-01`, `FAN-01`), đưa tốc độ về `0 RPM`, mở Van làm mát `VLV-01` lên `100%` để xả áp/giải nhiệt.
   - Muốn chạy lại máy phải bấm **`Reset E-STOP`**.
6. **Còi cảnh báo (biểu tượng Loa) & Giao diện Sáng/Tối:** Bật/tắt âm thanh bíp cảnh báo khi có báo động khẩn `CRITICAL` mới và chuyển theme Sáng/Tối.

---

## PHẦN 4: HƯỚNG DẪN CHI TIẾT 10 PHÂN HỆ TRÊN SIDEBAR

### 1. Trung tâm SCADA & Digital Twin (`/scada`) — Màn hình điều khiển lõi
Màn hình chính vận hành theo thời gian thực (tự cập nhật mỗi **1 giây** qua SSE `/api/telemetry/stream`):

- **Chuyển đổi góc nhìn:**
  - **Sơ đồ Công nghệ P&ID (60FPS):** Hiển thị dòng chảy đường ống, cánh quạt/bơm quay đồng bộ theo `RPM` thực tế và 2 phân khu:
    - *Phân khu A (Dây chuyền Thanh trùng):* `MTR-01` (Động cơ Biến tần), `PMP-01` (Bơm & Bồn thanh trùng), `VLV-01` (Van làm mát tuần hoàn), `FAN-01` (Quạt hút thông gió).
    - *Phân khu B (Kho lạnh & Môi trường QCVN):* `ENV-COLD` (Kho lạnh `-18.6°C`), `ENV-GAS` (Khí độc `CO` / `NH3`), `ENV-PM25` (Bụi mịn `PM2.5`), `ENV-WW` (Quan trắc nước thải `pH` & lưu lượng `L/phút`).
  - **Bản đồ nhiệt 2.5D (Floor Heatmap):** Nhìn trực quan phân bố nhiệt độ/trạng thái từng khu vực xưởng.
  - Bấm trực tiếp vào bất kỳ thiết bị nào trên sơ đồ hoặc bảng 8 thiết bị để mở **Ngăn điều khiển chi tiết** bên phải.

- **3 Tab Công cụ Kỹ thuật bên dưới sơ đồ:**
  1. **Tab `Điều khiển OT & LOTO`:**
     - **Nút Bật / Tắt thiết bị** (`MTR-01`, `PMP-01`, `FAN-01`): Khởi động hoặc dừng ngay thiết bị.
     - **Thanh trượt `Tần số Biến tần (MTR-01)` (`0 Hz – 60 Hz`):** Kéo chọn `SP` (tần số đặt) rồi bấm **`Áp dụng Hz`**. Khi `MTR-01` đang chạy, tăng Hz làm `PV (RPM)` tăng (`~30 RPM / Hz`), kéo theo dòng điện (`A`), công suất (`kW`), độ rung (`mm/s`) và nhiệt độ (`°C`) tăng theo quy luật vật lý; giảm Hz để chạy êm và tiết kiệm điện.
     - **Thanh trượt `Độ mở Van làm mát (VLV-01)` (`0% – 100%`):** Kéo chọn độ mở rồi bấm **`Áp dụng Van %`**. Mở van lớn (`70–100%`) giúp hạ nhiệt động cơ/bồn nhanh hơn; đóng nhỏ (`0–20%`) khiến nhiệt tích tụ nhanh. *(Lưu ý: nếu đang bật PID Auto thì phải tắt PID hoặc để PID tự điều tiết van).*
     - **Khóa An toàn Bảo trì `LOTO` (biểu tượng Ổ khóa trên mỗi thẻ thiết bị):** Khi khóa LOTO cho `MTR-01` hoặc `VLV-01`, thiết bị bị cưỡng bức dừng và **chặn cứng mọi lệnh bật lại** trên toàn web lẫn qua ARIA cho tới khi kỹ sư mở khóa LOTO.
     - **Bảng Kiểm thử Liên động & Diễn tập An toàn (FAT/SAT):** Bấm thử các kịch bản *Kẹt động cơ quá nhiệt (`MOTOR_JAM_OVERHEAT`)*, *Rò rỉ khí độc (`TOXIC_GAS_LEAK`)*, *Mòn vòng bi (`BEARING_DEGRADATION`)*. Khi quá nhiệt/rò khí xảy ra, **Auto-Interlock phản xạ trong `<500ms`** cắt tải động cơ về `0 RPM` (độ rung về vùng deadband tĩnh `<= 0.04 mm/s`), mở van `100%`, bật quạt `100%`, phát cảnh báo ISA-18.2 và hiển thị trạng thái **`AUTO-INTERLOCK LATCHED`**. Bấm **`Xóa sự cố & Phục hồi`** để đưa dây chuyền về bình thường.
  2. **Tab `Vòng kín PID Auto`:**
     - Bật công tắc **`PID Auto-Control`**, nhập nhiệt độ mục tiêu **`Setpoint (SP °C)`** (mặc định `60°C`, dải `40–85°C`) và 3 hệ số `Kp`, `Ki`, `Kd` rồi lưu. Hệ thống tự tính sai số `Error = SP - PV` và tự động mở/đóng Van `VLV-01` (`CV %`) mỗi giây để giữ nhiệt độ bám sát `SP` mà không cần chỉnh tay. *(Bị chặn nếu `MTR-01` hoặc `VLV-01` đang khóa LOTO).*
  3. **Tab `Mô phỏng What-If Sandbox`:**
     - Nhập giả định *Tải sản xuất (`50–150%`)*, *Nhiệt độ môi trường (`15–50°C`)*, chế độ PID/Van tay và biểu giá điện để chạy thử 60 chu kỳ tương lai, dự báo đỉnh nhiệt độ và chi phí điện trước khi áp dụng ngoài thực tế.

- **Hộp đen DVR 120s (Playback Strip):** Chuyển giữa `LIVE` và `REPLAY` để tua lại diễn biến thông số trong 120 giây gần nhất (hữu ích khi điều tra nguyên nhân sự cố sau khi Interlock đã cắt tải).

---

### 2. Sản xuất & HACCP (MES) (`/mes`)
- Chọn một trong 3 công thức sản xuất chuẩn VSIP-02:
  1. `MILK_PASTEURIZATION_75C` — Thanh trùng sữa `75°C`
  2. `JUICE_UHT_121C` — Tiệt trùng nước ép UHT `121°C`
  3. `AUTO_CIP_CLEANING` — Vệ sinh đường ống tự động CIP
- Nhập thể tích mẻ (`500 – 10.000 Lít`) rồi bấm **Khởi chạy Mẻ**. Theo dõi nhiệt độ đỉnh, thời gian giữ nhiệt CCP, trạng thái `PASS/FAIL` hoặc bấm **Hủy mẻ** nếu cần.
- Khi mẻ hoàn tất đạt chuẩn HACCP, hệ thống tự động niêm phong thành **1 Khối mới trên Chuỗi khối Blockchain** và tạo nút **Mở Hộ chiếu QR** (`/trace/[batchId]`).

---

### 3. Năng lượng & Carbon (EMS) (`/ems`)
- Giám sát tổng công suất tức thời (`kW`), sản lượng điện tiêu thụ lũy kế (`kWh`), hệ số công suất **`Cos φ`** (đạt chuẩn EVN khi `>= 0.90`), ước tính tiền điện (`VNĐ`) và lượng phát thải **`kg CO₂`**.
- Chuyển đổi trực tiếp giữa **Biểu giá Bình thường (`1.833 đ/kWh`)** và **Biểu giá Cao điểm (`3.398 đ/kWh`)** để đánh giá chi phí vận hành ca trực.

---

### 4. Telemetry & OEE (`/analytics`)
- Xem biểu đồ chuỗi thời gian của nhiệt độ, dòng điện, độ rung, áp suất, lưu lượng và chất lượng môi trường.
- Theo dõi **OEE** (Availability lũy kế theo ca 8 giờ, Performance, Quality) và chẩn đoán sức khỏe vòng bi động cơ theo tiêu chuẩn **ISO 10816**.

---

### 5. Bảo trì Thiết bị (CMMS) (`/cmms`)
- Quản lý các phiếu công tác bảo trì theo 3 cột Kanban: **`CHỜ XỬ LÝ (PENDING)` → `ĐANG SỬA (IN_PROGRESS)` → `HOÀN THÀNH (COMPLETED)`**.
- Tạo phiếu bảo trì thủ công (hoặc tự động sinh khi diễn tập sự cố/từ ARIA), chọn mức độ ưu tiên (`LOW / MEDIUM / HIGH / URGENT`) và theo dõi trừ/nhập tồn kho phụ tùng thay thế.

---

### 6. Cảnh báo ISA-18.2 & Luật Tự động (`/rules`)
- Xem toàn bộ danh sách cảnh báo theo chuẩn **ISA-18.2** (`UNACK` nhấp nháy đỏ → bấm **Xác nhận (`ACK`)** → **Xóa (`CLEAR`)** sau khi xử lý xong).
- Quản lý và bật/tắt các luật giám sát ngưỡng tự động (nhiệt độ, độ rung, khí CO/NH3, pH nước thải).

---

### 7. Giám sát Thị giác AI (`/vision`)
- Mô phỏng và giám sát 2 camera biên theo thời gian thực:
  - **`CAM-01` (An toàn Lao động PPE & LOTO):** Phát hiện công nhân thiếu mũ bảo hộ/áo phản quang khi vào vùng Bồn áp suất, tự đẩy cảnh báo lên nhật ký HSE.
  - **`CAM-02` (Kiểm định Đóng gói QC):** Đếm sản phẩm đạt chuẩn và phát hiện chai lệch nắp/móp thân để kích hoạt tay gạt khí nén loại bỏ.
- Hỗ trợ **tải ảnh thật từ máy tính** (`.png`, `.jpg`, `.webp`) để hệ thống AI Vision phân tích và ghi nhận sự kiện vào nhật ký.

---

### 8. Chuỗi khối & Truy xuất QR (`/blockchain` & `/trace/[batchId]`)
- **Trang `/blockchain`:**
  - Hiển thị chuỗi các Khối đã xác thực (`GENESIS`, `HACCP_BATCH`, `QCVN_ENV`) kèm `Prev Hash`, `Merkle Root`, `Block Hash`, `Tx Hash`, `Validator Signature` và bảng tóm tắt thông số tiếng Việt (kèm mục mở rộng `"Xem dữ liệu JSON gốc"`).
  - Bấm **`Ghi nhận Khối Quan trắc QCVN`** để đóng dấu ngay chỉ số pH/bụi/khí độc hiện tại lên chuỗi khối.
  - Bấm **`Giả lập sửa trộm DB`** trên một Khối bất kỳ để kiểm chứng: toàn chuỗi ngay lập tức báo **ĐỎ (`PHÁT HIỆN SAI LỆCH DỮ LIỆU`)** do sai lệch Merkle Root; bấm **`Khôi phục Block`** để trả chuỗi về **XANH** nguyên vẹn 100%.
- **Trang công khai `/trace/[batchId]` (Hộ chiếu Số QR):**
  - Mọi lô sản xuất đều có **Mã QR thật** đồng bộ động theo tên miền web đang chạy (`window.location.origin` / `x-forwarded-host`). Dùng điện thoại quét QR sẽ mở ngay trang xác thực nguồn gốc công khai (hiển thị nhiệt độ thanh trùng đỉnh, thời gian giữ nhiệt CCP, phát thải Carbon xanh `kg CO₂` và trạng thái toàn vẹn Blockchain).

---

### 9. Nhật ký SOE & Báo cáo ESG (`/audit`)
- Lưu vết mọi thao tác người dùng/hệ thống và dữ liệu quan trắc **QCVN 40:2011/BTNMT (Cột A)** trong chuỗi băm nối tiếp **SHA-256 Append-Only Ledger**.
- Bấm **Kiểm định Toàn vẹn Ledger** để quét từ bản ghi đầu tới cuối xem có bị chỉnh sửa trái phép không.
- Bấm **Xuất Báo cáo Kiểm toán (A4)** để mở mẫu biên bản chuẩn hành chính và in/lưu file **PDF** nộp đối soát.

---

### 10. Không gian Dữ liệu & Cổng Edge (`/hardware`)
- **Tab `Cây Dữ liệu ISA-95 (UNS)`:** Duyệt cấu trúc phân cấp chuẩn `VSIP_CORP / BINH_DUONG_SITE02 / ...`, xem giá trị tag `OPC-UA` và topic `MQTT Sparkplug B` cập nhật liên tục.
- **Tab `Cổng Mở rộng Phần cứng (Edge SDK)`:** Xem mã nguồn Firmware C++ cho **ESP32/PLC**, Token thiết bị và form gửi thử gói tin đo thực tế qua `POST /api/edge/ingest`.

---

## PHẦN 5: ĐIỀU KHIỂN TOÀN BỘ WEB BẰNG TRỢ LÝ KỸ THUẬT ARIA

Bấm nút **`Trợ lý Kỹ thuật ARIA`** trên Topbar hoặc góc dưới bên phải để mở khung chat. Ngoài việc hỏi đáp thông số thực tế và chào hỏi tự nhiên, **ARIA có thể trực tiếp thao tác hệ thống** bằng tiếng Việt tự nhiên (khi đăng nhập bằng tài khoản `PLANT_DIRECTOR` hoặc `CONTROL_ENGINEER`):

### Các nhóm lệnh ARIA hỗ trợ trực tiếp:
1. **Điều khiển Thiết bị Phân khu A (`control_device`):**
   - *"Bật van làm mát VLV-01 hết công suất lên"* / *"Đặt van làm mát về 40%"*
   - *"Đặt tần số biến tần MTR-01 lên 50 Hz"* / *"Tắt động cơ MTR-01"* / *"Bật quạt hút FAN-01 tốc độ 80%"*
2. **Điều khiển Vòng kín PID (`set_pid_control`):**
   - *"Bật chế độ PID tự động giữ nhiệt độ 58 độ"* / *"Tắt PID Auto"*
3. **Khóa bảo trì LOTO (`set_device_loto`):**
   - *"Khóa LOTO động cơ MTR-01 để bảo trì vòng bi"* / *"Gỡ khóa LOTO cho MTR-01"*
4. **Dừng Khẩn Cấp & Diễn tập Sự cố (`trigger_estop`, `trigger_fault_test`):**
   - *"Kích hoạt dừng khẩn cấp E-STOP"* / *"Reset E-STOP"*
   - *"Diễn tập sự cố quá nhiệt động cơ"* / *"Xóa toàn bộ sự cố và phục hồi dây chuyền"*
5. **Quản lý Năng lượng EVN (`set_ems_tariff`):**
   - *"Chuyển biểu giá điện sang giờ cao điểm"* / *"Đưa biểu giá về giờ bình thường"*
6. **Điều hành Sản xuất MES (`manage_mes_batch`):**
   - *"Chạy mẻ thanh trùng sữa 2000 lít"* / *"Hủy mẻ đang chạy"*
7. **Chuỗi khối Blockchain (`mint_qcvn_block`):**
   - *"Ghi nhận khối quan trắc QCVN 40 lên Blockchain ngay"*
8. **Bảo trì CMMS (`create_cmms_work_order`):**
   - *"Tạo phiếu bảo trì mức khẩn cấp kiểm tra độ rung MTR-01"*
9. **Điều khiển Giao diện (`control_ui`):**
   - *"Mở trang Chuỗi khối"* / *"Bật chế độ Wallboard"* / *"Mở bảng điều khiển bơm PMP-01"*

> **Lưu ý an toàn & phạm vi:**
> - Nếu đăng nhập bằng quyền `VIEWER` hoặc `SAFETY_AUDITOR`, ARIA sẽ từ chối thực thi mọi lệnh điều khiển máy.
> - Nếu hỏi các chủ đề không liên quan đến Nhà máy VSIP-02 và web NEXUS SCADA (nấu ăn, giải trí, thơ ca...), ARIA sẽ từ chối lịch sự để giữ đúng trọng tâm nghiệp vụ công nghiệp.

---

## PHẦN 6: XỬ LÝ NHANH CÁC TÌNH HUỐNG THƯỜNG GẶP

- **Kéo thanh Tần số hoặc bấm Bật máy nhưng máy không chạy (`PV: 0 RPM`):**
  1. Kiểm tra xem thiết bị có đang hiện huy hiệu **Khóa LOTO** không -> bấm vào ổ khóa để gỡ LOTO.
  2. Kiểm tra Topbar xem hệ thống có đang dính **`E-STOP`** hoặc banner **`AUTO-INTERLOCK LATCHED`** không -> bấm `Reset E-STOP` hoặc `Xóa sự cố & Phục hồi`.
  3. Kiểm tra góc trên bên trái xem bạn có đang đăng nhập bằng vai trò **`VIEWER`** hay **`SAFETY_AUDITOR`** không -> chuyển sang `PLANT_DIRECTOR` hoặc `CONTROL_ENGINEER`.
- **Chỉnh Van làm mát `VLV-01` nhưng vài giây sau tự nhảy về mức khác:** Do **Vòng kín PID Auto** đang bật và tự điều chỉnh van để bám Setpoint nhiệt độ. Hãy tắt PID Auto ở tab `Vòng kín PID Auto` (hoặc ra lệnh qua ARIA, hệ thống sẽ tự tắt PID giùm bạn).
- **Khôi phục toàn bộ dữ liệu sạch như lúc mới bàn giao:** Dừng server (`Ctrl+C`) và chạy `npm run setup`.
