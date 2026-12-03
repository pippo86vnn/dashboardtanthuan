# Dashboard Theo dõi PCGD-XMC & Thu nhập bình quân – Phường Tân Thuận

Ứng dụng web công khai (không cần đăng nhập để xem), ưu tiên hiển thị trên điện thoại di động (**mobile-first**), dùng để theo dõi tiến độ thu thập và nhập liệu phiếu điều tra của **51 khu phố (KP01–KP51)**, Phường Tân Thuận (TP.HCM) cho 2 nội dung:

1. **PCGD-XMC**: Phiếu điều tra Phổ cập giáo dục – Xóa mù chữ (có tách *Thường trú* / *Tạm trú*).
2. **TNBQ**: Phiếu điều tra Thu nhập bình quân (tổng hợp chung).

Đơn vị quản lý: **Phòng Văn hóa - Xã hội, UBND Phường Tân Thuận**.

---

## Cấu trúc dự án

```text
├── apps-script/
│   └── Code.gs                  # Mã nguồn Google Apps Script (API GET/POST + setupSheets)
├── .github/workflows/
│   └── deploy.yml               # GitHub Actions tự động build & deploy GitHub Pages
├── public/
│   └── logo.jpg                 # Logo UBND Phường Tân Thuận (đã tải nội bộ, không hotlink)
├── src/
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
   - `CauHinh`: `han_chot=2026-12-13`, `nguong_do=50`, `nguong_vang=80`, `ten_don_vi`, `cap_nhat_cuoi`.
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

*UBND Phường Tân Thuận – Phòng Văn hóa - Xã hội*
