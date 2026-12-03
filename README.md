# Dashboard Theo dõi PCGD-XMC & Thu nhập bình quân – Phường Tân Thuận

Ứng dụng web công khai (không cần đăng nhập để xem), ưu tiên hiển thị trên điện thoại di động (**mobile-first**), dùng để theo dõi tiến độ thu thập và nhập liệu phiếu điều tra của **51 khu phố (KP01–KP51)**, Phường Tân Thuận (TP.HCM) cho 2 nội dung:

1. **PCGD-XMC**: Phiếu điều tra Phổ cập giáo dục – Xóa mù chữ (có tách *Thường trú* / *Tạm trú*).
2. **TNBQ**: Phiếu điều tra Thu nhập bình quân (tổng hợp chung).

Đơn vị quản lý: **Phòng Văn hóa - Xã hội, UBND Phường Tân Thuận**.

---

## Cấu trúc dự án

```text
├── apps-script/
│   ├── Code.gs                  # API Dashboard (GET/POST + setupSheets) & router sang AI
│   └── AiModule.gs              # API Nhập liệu AI (Gemini + xoay 3+1 key + Drive riêng + setupAiSheets)
├── .github/workflows/
│   └── deploy.yml               # GitHub Actions tự động build & deploy GitHub Pages
├── public/
│   └── logo.jpg                 # Logo UBND Phường Tân Thuận (đã tải nội bộ, không hotlink)
├── src/
│   ├── ai/                      # Module Nhập liệu phiếu PCGD-XMC bằng AI (#/admin/nhap-lieu-ai)
│   │   ├── components/          # 5 tab: Tải phiếu, Đối chiếu 2 cột, So sánh model, Xuất file, Cấu hình
│   │   └── __tests__/           # Unit test Vitest (chuẩn hóa, luật kiểm tra, xoay key, xuất 51 cột)
│   ├── components/              # Header, biểu đồ 14 ngày, badge, tiến độ, toast, skeleton
│   ├── context/                 # Quản lý state dữ liệu, cache localStorage, chế độ demo
│   ├── data/                    # Dữ liệu khởi tạo 51 KP & bộ sinh dữ liệu mẫu 14 ngày
│   ├── pages/                   # Trang chủ, PCGD-XMC, Thu nhập BQ, Quản trị (PIN)
│   ├── services/                # Gọi API GET/POST (text/plain tránh preflight CORS)
│   └── utils/                   # Công thức mục 4 & định dạng số kiểu Việt Nam
├── khu_pho_seed.csv             # Dữ liệu khởi tạo gốc 51 khu phố (không chứa SĐT/STK)
├── .env.example                 # Mẫu biến môi trường VITE_API_URL
└── README.md
```

---

## Phần 1: Cài đặt Google Sheets & Google Apps Script

### Bước 1: Tạo Google Sheet mới
1. Truy cập [Google Sheets](https://sheets.google.com) và tạo một bảng tính mới (ví dụ đặt tên: `Dashboard VHXH Tan Thuan 2026`).
2. Trên thanh menu, chọn **Tiện ích mở rộng (Extensions) → Apps Script**.

### Bước 2: Dán mã nguồn `Code.gs`
1. Mở file [`apps-script/Code.gs`](apps-script/Code.gs) trong repo này và sao chép toàn bộ nội dung.
2. Xóa toàn bộ mã mặc định trong trình soạn thảo Apps Script (`Code.gs`), dán mã mới vào và bấm **Lưu (Ctrl + S)**.

### Bước 3: Chạy hàm `setupSheets()` để khởi tạo 5 sheet
1. Trên thanh công cụ Apps Script, chọn hàm **`setupSheets`** ở ô thả xuống kế bên nút Debug.
2. Bấm **Chạy (Run)**.
3. Lần đầu chạy, Google sẽ yêu cầu cấp quyền truy cập bảng tính → chọn tài khoản Google của bạn → **Nâng cao (Advanced)** → **Đi tới dự án (không an toàn)** → **Cho phép (Allow)**.
4. Kiểm tra lại Google Sheet: hệ thống đã tự tạo đầy đủ **5 sheet**:
   - `DanhMucKP`: 51 khu phố từ `khu_pho_seed.csv` (chỉ có họ tên ĐTV và người nhập liệu; 40/51 KP để trống người nhập liệu đúng thực tế).
   - `ChiTieu`: 51 dòng `PCGD` (đã nạp chỉ tiêu các KP có số liệu, để trống ô chưa có chỉ tiêu) và 51 dòng `TNBQ` (để trống chờ admin nhập).
   - `LichSu`: Lưu lịch sử số liệu cộng dồn theo ngày (`ngay`, `kp_id`, `noi_dung`, thu/nhập thường trú & tạm trú).
   - `CauHinh`: `han_chot=2027-01-13`, `nguong_do=50`, `nguong_vang=80`, `ten_don_vi`, `cap_nhat_cuoi`.
   - `NhatKy`: Nhật ký thao tác quản trị (ghi chú rõ khi admin bấm **"Vẫn lưu"** vượt chỉ tiêu).

> **Lưu ý:** Hàm `setupSheets()` an toàn khi chạy lại (chỉ nạp dữ liệu cho sheet đang trống, không ghi đè dữ liệu bạn đã cập nhật).

### Bước 4: Đặt mã PIN quản trị (`ADMIN_PIN`)
> Tuyệt đối **không** ghi mã PIN vào Google Sheet hay mã nguồn frontend.

1. Trong trình soạn thảo Apps Script, bấm biểu tượng bánh răng **Cài đặt dự án (Project Settings)** ở thanh bên trái.
2. Cuộn xuống mục **Thuộc tính tập lệnh (Script Properties)** → bấm **Thêm thuộc tính tập lệnh (Add script property)**.
3. Điền:
   - **Thuộc tính (Property):** `ADMIN_PIN`
   - **Giá trị (Value):** Mã PIN bí mật của cán bộ Phòng (khuyến nghị 6 chữ số trở lên, ví dụ `842916`).
4. Bấm **Lưu thuộc tính tập lệnh (Save script properties)**.

> Nếu nhập sai PIN quá **5 lần trong 15 phút**, hệ thống tự khóa tạm chức năng quản trị 15 phút bằng `CacheService`.

### Bước 5: Triển khai Web App (Deploy)
1. Bấm nút **Triển khai (Deploy)** ở góc trên phải → chọn **Tùy chọn triển khai mới (New deployment)**.
2. Bấm biểu tượng bánh răng ở mục *Chọn loại* → chọn **Ứng dụng web (Web app)**.
3. Cấu hình bắt buộc:
   - **Mô tả (Description):** `Dashboard VHXH API v1`
   - **Thực thi dưới tên (Execute as):** `Tôi (Me)`
   - **Người có quyền truy cập (Who has access):** `Bất kỳ ai (Anyone)`
4. Bấm **Triển khai (Deploy)** và sao chép **URL ứng dụng web** (có dạng `https://script.google.com/macros/s/.../exec`).

> **Mẹo khi cập nhật `Code.gs` về sau:** Vào *Deploy → Manage deployments → biểu tượng cây bút → Version: New version → Deploy* để giữ nguyên URL cũ.

---

## Phần 2: Chạy thử trên máy cá nhân (Local)

Yêu cầu: **Node.js ≥ 18** (khuyến nghị Node 20/22/24).

```bash
# 1. Cài đặt thư viện
npm install

# 2. Tạo file cấu hình .env từ mẫu
cp .env.example .env
# Mở file .env và dán Web App URL vừa sao chép vào biến VITE_API_URL=https://script.google.com/.../exec

# 3. Chạy môi trường phát triển
npm run dev
```

### Chế độ dữ liệu mẫu (Demo Mode)
Để xem trước toàn bộ giao diện, biểu đồ 14 ngày, bộ lọc 51 khu phố và form Quản trị mà chưa cần gắn API thật:
- Mở đường dẫn: `http://localhost:5173/#/?demo=1` (hoặc trên GitHub Pages: `https://<user>.github.io/<repo>/#/?demo=1`).
- Thanh vàng **"DỮ LIỆU MẪU"** sẽ xuất hiện phía dưới header.
- Khi vào trang **Quản trị** ở chế độ mẫu, có thể nhập mã PIN bất kỳ từ 4 ký tự trở lên để thử nhập số liệu; dữ liệu chỉ lưu tạm trong bộ nhớ trình duyệt và cập nhật ngay lên biểu đồ/thẻ KPI để kiểm tra.

---

## Phần 3: Build và triển khai lên GitHub Pages

Dự án đã cấu hình sẵn `HashRouter`, `vite.config.ts` (tự nhận `VITE_BASE_PATH`), và workflow [`.github/workflows/deploy.yml`](.github/workflows/deploy.yml).

### Cách triển khai tự động bằng GitHub Actions (khuyến nghị)
1. Tạo repository mới trên GitHub và đẩy toàn bộ mã nguồn lên nhánh `main`:
   ```bash
   git init
   git add .
   git commit -m "Khoi tao Dashboard VHXH Tan Thuan"
   git branch -M main
   git remote add origin https://github.com/<ten-tai-khoan>/<ten-repo>.git
   git push -u origin main
   ```
2. Vào **Settings → Secrets and variables → Actions → tab Variables → New repository variable**:
   - Name: `VITE_API_URL`
   - Value: URL Web App của Google Apps Script (`https://script.google.com/macros/s/.../exec`)
3. Vào **Settings → Pages**:
   - Ở mục **Build and deployment → Source**, chọn **GitHub Actions**.
4. Vào tab **Actions** và chạy lại workflow `Deploy Dashboard lên GitHub Pages` (hoặc push một commit mới).
5. Sau khoảng 1–2 phút, trang web sẽ hoạt động tại `https://<ten-tai-khoan>.github.io/<ten-repo>/`.

### Build thủ công kiểm tra local
```bash
npm run build
npm run preview
```

---

## Ghi chú các quyết định thiết kế (cho các điểm mở trong đặc tả)

1. **5 sheet trong `setupSheets()`**: Gồm 4 sheet dữ liệu chính (`DanhMucKP`, `ChiTieu`, `LichSu`, `CauHinh`) và sheet thứ 5 là `NhatKy` dùng làm nhật ký ghi lại mọi thao tác quản trị, đặc biệt ghi chú trường hợp admin xác nhận **"Vẫn lưu"** khi số liệu vượt chỉ tiêu (`force: true`).
2. **Cách tính chênh lệch "so với hôm qua" khi hôm nay chưa nhập số liệu**:
   - Khi hôm nay đã có dữ liệu mới, hệ thống so sánh dòng mới nhất với dòng mới nhất có `ngay < hôm nay`.
   - Nếu trong buổi sáng chưa có khu phố nào cập nhật cho hôm nay, ngày tham chiếu tự lùi về ngày có dữ liệu mới nhất để bảng *Khu phố tiến nhiều nhất* và các thẻ KPI vẫn phản ánh được bước tiến của ngày báo cáo gần nhất (và hiển thị rõ *"Số liệu ngày dd/mm/yyyy"*).
3. **Biểu đồ xu hướng 14 ngày**: Vì mỗi dòng `LichSu` là số liệu cộng dồn và không phải mọi KP đều cập nhật cùng một ngày, tại mỗi ngày trên trục X, tổng toàn phường lấy ảnh chụp cộng dồn mới nhất có `ngay ≤ ngày đó` của từng KP có chỉ tiêu. Khi chưa có tối thiểu 2 ngày dữ liệu sẽ hiển thị *"Chưa đủ dữ liệu để vẽ xu hướng"*.
4. **Sắp xếp "Khu phố cần quan tâm"**: Lọc bỏ các KP chưa có chỉ tiêu, lấy 5 KP có `tien_do` thấp nhất rồi ưu tiên đưa các KP đang thiếu nhân sự lên đầu danh sách 5 KP này. Nút *"Xem tất cả"* chuyển sang tab **Khu phố** đã lọc nhóm Đỏ (nếu có) và sắp xếp tiến độ từ thấp đến cao.
5. **Tỷ lệ nhập liệu / thu vào (`N / T`)**: Hiển thị `—` khi số phiếu thu vào bằng `0`.
6. **Cấu hình `base` cho GitHub Pages**: `vite.config.ts` mặc định dùng `./` (tương thích mọi thư mục con khi dùng `HashRouter`) và khi chạy qua GitHub Actions sẽ tự truyền `VITE_BASE_PATH="/<ten-repo>/"`.
7. **Bảo mật & quyền riêng tư**: `Code.gs` chỉ đọc đúng 4 cột đầu của `DanhMucKP` (`kp_id`, `ten_kp`, `dtv`, `nhap_lieu`) và chủ động chặn chuỗi có từ 8 chữ số liên tiếp trở lên ở API `saveStaff` để ngăn nhập nhầm SĐT, STK ngân hàng hoặc CCCD.

---

## Phần 4: Cài đặt & Sử dụng Module Nhập liệu phiếu PCGD-XMC bằng AI (`#/admin/nhap-lieu-ai`)

Module dành riêng cho **Admin Phòng VH-XH** (bảo vệ bằng cùng mã PIN `ADMIN_PIN`, ưu tiên thao tác trên máy tính ≥ 1024px cho màn hình đối chiếu 2 cột; trên điện thoại hỗ trợ chụp/tải ảnh phiếu).

### Bước 1: Thêm `AiModule.gs` và chạy `setupAiSheets()`
1. Mở dự án Google Apps Script hiện có (đang chứa `Code.gs`).
2. Cập nhật lại `Code.gs` bằng bản mới nhất trong repo (đã bổ sung nhánh điều phối `ai*`).
3. Bấm dấu **+** bên mục *Tệp (Files)* → chọn **Tập lệnh (Script)** → đặt tên **`AiModule`** → dán toàn bộ nội dung [`apps-script/AiModule.gs`](apps-script/AiModule.gs) và lưu lại.
4. Chọn hàm **`setupAiSheets`** trên thanh công cụ và bấm **Chạy (Run)** (cấp thêm quyền Google Drive & kết nối mạng ngoài `UrlFetchApp` khi Google hỏi).
5. Hệ thống tự tạo **6 sheet**: `AI_Phieu`, `AI_KetQua`, `AI_Dong` (51 cột chuẩn + `phieu_id` + `nguon_run_id`), `AI_Truong`, `AI_Config`, `AI_Log` (tự dọn giữ 30 ngày) và **1 thư mục Google Drive riêng tư** (`AI_PCGD_TanThuan_Private`, không chia sẻ công khai).

### Bước 2: Tạo 3 key Free và 1 key Trả phí, đặt vào Script Properties
1. **3 key miễn phí (Chế độ A – thử nghiệm):** đăng nhập 3 tài khoản Google khác nhau vào [Google AI Studio](https://aistudio.google.com/apikey), tạo 3 API key.
2. **1 key trả phí (Chế độ B – dữ liệu thật):** dùng tài khoản Google Cloud đã gắn thanh toán (Paid tier) tạo 1 API key.
3. Trong Apps Script, vào **Project Settings → Script Properties → Add script property**, thêm 4 biến sau (tuyệt đối **không** đưa key vào Sheet, `.env` hay frontend):
   - `GEMINI_FREE_1`: key miễn phí #1
   - `GEMINI_FREE_2`: key miễn phí #2
   - `GEMINI_FREE_3`: key miễn phí #3
   - `GEMINI_PAID_1`: key trả phí
4. Vào **Deploy → Manage deployments → biểu tượng cây bút → Version: New version → Deploy** để áp dụng bản mới.

### Bước 3: Kiểm tra key, kiểm tra model và nhập danh mục trường
1. Đăng nhập trang `#/admin` → bấm nút **"Nhập liệu phiếu bằng AI (Test)"** (hoặc mở trực tiếp `#/admin/nhap-lieu-ai`).
2. Vào tab **Cấu hình**:
   - Bấm **"Kiểm tra key"** để xác nhận cả 3+1 key hoạt động (giao diện chỉ hiện 4 ký tự cuối và trạng thái HTTP 200).
   - Bấm **"Kiểm tra model"**: hệ thống gọi `models.list` trên Gemini API để xác minh từng Model ID (đặc biệt các model đánh dấu **`[XÁC MINH]`** như `gemini-3.5-flash-lite`, `gemini-3.8-flash`). Nếu ID chưa tồn tại, bấm trực tiếp nút gợi ý ID gần giống và bấm **Lưu toàn bộ cấu hình**.
   - **Cấu hình tham số suy luận (Thinking) đúng chuẩn Gemini API:**
     - Dòng **Gemini 2.5** (`gemini-2.5-flash-lite`) dùng `thinkingBudget` (số nguyên: `0` tắt, `-1` tự động, hoặc `1024`...).
     - Dòng **Gemini 3.x** (`gemini-3.1-flash-lite`...) dùng `thinkingLevel` (`minimal`, `low`, `medium`, `high`).
     - Mặc định để trống (không gửi `thinkingConfig`, dùng mặc định của model); không bao giờ gửi cả hai cùng lúc.
   - **Bảng giá:** `gemini-3.1-flash-lite` điền tạm `0.25 / 1.50`, `gemini-3.8-flash` điền tạm `0.75 / 3.75`; hai model còn lại để trống (hiển thị `"—"` cho đến khi admin tự nhập).
   - **Danh mục trường (`AI_Truong`):** dán CSV 4 cột `ma_truong,ten_truong,cap_hoc,quan_huyen` vào mục 3 và bấm **Nhập danh mục trường**. Nếu chưa nhập, màn hình Đối chiếu sẽ hiện cảnh báo *"Thiếu danh mục trường"*.

### Bước 4: Chạy thử 100 phiếu & So sánh model
1. Ở thanh trên cùng chọn **Chế độ A – Free (3 key)** và **bắt buộc tích** ô *"Tôi xác nhận đây là dữ liệu thử"* (chỉ dùng phiếu mẫu hoặc phiếu đã che thông tin công dân).
2. Vào tab **Tải phiếu**: chọn KP, chọn nhiều ảnh (hệ thống tự ghép Mặt 1 – Mặt 2 theo tên file `_1/_2`, `a/b` hoặc 2 ảnh liên tiếp; tự nén EXIF cạnh dài 1800px JPEG 80% phía trình duyệt) → bấm **"Tải lên & chạy AI"**.
   - Khi 1 key gặp `429`, hệ thống tự cooldown (60 giây cho giới hạn phút, đến 0h giờ Thái Bình Dương hoặc bấm **"Mở lại"** cho giới hạn ngày) và xoay sang key kế tiếp. Nếu cả 3 key đều hết, hàng đợi tạm dừng (chỉ tự sang key trả phí nếu admin chủ động bật cờ trong tab Cấu hình).
   - Khi gặp `404` (model không tồn tại/không có ở gói này), hệ thống dừng model đó và **không** đổi key.
3. Vào tab **Đối chiếu**: kiểm tra 2 cột (trái: ảnh zoom/kéo/xoay 90°; phải: đầu phiếu + bảng nhân khẩu tô vàng = AI chưa chắc, đỏ = lỗi luật, xanh = admin đã sửa). Dùng `Tab`/`Enter` để di chuyển, `Ctrl+Enter` để **Xác nhận phiếu** (lưu vào `AI_Dong` làm bản chuẩn *ground truth*).
4. Vào tab **So sánh model**: chọn 50–100 phiếu đã tải và chọn nhiều model → bấm **"Chạy so sánh lần lượt"**. Bảng kết quả hiển thị `% phiếu không cần sửa`, `% ô sai`, độ chính xác theo 7 nhóm trường, tốc độ, token, chi phí/phiếu và ước tính chi phí cho `K` phiếu (mặc định `60.000`) có/không dùng Batch → xuất CSV.

### Bước 5: Xuất file & Nhập thử vào phần mềm PCGD
1. Vào tab **Xuất file**, lọc theo KP/ngày (chỉ lấy phiếu `da_xac_nhan`).
2. Bấm **Xuất file `.xls`** (hoặc xuất thêm `.xlsx` và `.csv`). File xuất giữ đúng 4 dòng tiêu đề của sheet `MauNhapLieu`, đúng 51 cột, cột `TT` liên tục và các nhân khẩu cùng hộ nằm liền kề nhau.
3. **Cách nhập thử vào phần mềm PCGD:**
   - **Cách 1 (trực tiếp):** Mở file `.xls` xuất ra bằng Excel để kiểm tra nhanh 51 cột (đặc biệt cột 32–34), lưu lại rồi chọn nhập trong phần mềm PCGD.
   - **Cách 2 (an toàn nhất nếu phần mềm PCGD kiểm tra Data Validation / macro trong file mẫu gốc):** Vì SheetJS khi ghi `.xls` (BIFF8) không giữ lại danh sách chọn (Data Validation) và định dạng gốc của mẫu phần mềm, admin mở song song file `.xlsx`/`.xls` vừa xuất và file mẫu gốc `nhap_phieudieutra_-_tân_thuận.xls`, copy toàn bộ dữ liệu từ **dòng 5 (cột A đến cột AY)** rồi dán **Paste Special → Values** vào dòng 5 của file mẫu gốc, sau đó nhập vào phần mềm PCGD.
4. *(Tùy chọn)* Khi cần cộng dồn số phiếu đã xác nhận (tách Thường trú/Tạm trú) lên Dashboard tiến độ chính, bật cờ `push_to_dashboard` ở tab **Cấu hình** rồi bấm nút cập nhật trong tab **Xuất file**.

### Chạy unit test kiểm thử tự động
```bash
npm test
```
Chạy bộ 17 test tự động (Vitest) kiểm tra: mẫu thử `phieudieutra_2_mat.xls` (4 nhân khẩu), tách họ tên (gồm quy tắc 1 chữ cái đầu), parse ngày sinh, chuẩn hóa năm học, so khớp tên trường, đầy đủ luật kiểm tra Mục 8, xoay vòng key 429, xử lý 404, xuất file `.xls`/`.xlsx` 51 cột liền kề theo hộ và tính bảng so sánh model.

### Ghi chú các điểm mở / `[XÁC MINH]` của Module AI
1. **[XÁC MINH] Cột 32–34 (Xóa mù chữ):** Do `HuongDan` và tiêu đề `MauNhapLieu` khác nhau, mặc định tạm ánh xạ `hoc_xmc → cột 32`, `cn_bc → cột 33`, `tai_mu → cột 34` và hiển thị cảnh báo vàng trong tab **Cấu hình** để admin đổi trực tiếp không cần sửa code.
2. **Các luật kiểm tra ở mức cảnh báo vàng (cho phép duyệt qua):** (a) thiếu danh mục trường `AI_Truong`; (b) ngày/tháng sinh được đặt mặc định `01` do trên phiếu chỉ ghi tháng-năm hoặc năm; (c) trẻ khuyết tật đang đi học chưa tích cột Khả năng học tập; (d) nghi ngờ trùng nhân khẩu cùng họ tên + ngày sinh trong 1 hộ; (e) tuổi tốt nghiệp nghề quá thấp (< 15 tuổi).
3. **Chế độ dữ liệu mẫu (`#/admin/nhap-lieu-ai?demo=1`):** Nạp sẵn phiếu mẫu 4 nhân khẩu từ `phieudieutra_2_mat.xls` kèm ảnh mô phỏng 2 mặt và kết quả chạy thử 2 model để kiểm tra toàn bộ 5 tab trước khi gắn API thật.

---

*UBND Phường Tân Thuận – Phòng Văn hóa - Xã hội*
