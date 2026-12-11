# An Cường • Website Bốc Thăm May Mắn Tất Niên (Lucky Draw)

Ứng dụng trình chiếu sân khấu màn hình LED 60fps dành riêng cho tiệc Tất niên **Công ty An Cường**, xây dựng trên nền tảng **Nuxt 4 + Tailwind CSS v4 + Pinia Persistedstate + GSAP + Web Crypto API + Web Audio API**, sẵn sàng deploy trên **Vercel**.

---

## 1. Tính năng nổi bật

- **Kịch bản 9 lượt quay cho 16 giải thưởng tăng dần cảm xúc:**
  - **Giai đoạn 1 — Khởi động (`Batch Draw`):** 10 Giải Khuyến Khích chia 3 lượt theo đúng từng món quà (`3 Bộ cốc bình thuỷ tinh` → `3 Bộ bát đĩa sứ` → `4 Ấm siêu tốc`), chốt nối tiếp *Bụp-Bụp-Bụp* kèm quay bù riêng từng thẻ vắng mặt.
  - **Giai đoạn 2 — Hồi hộp (`Single Slot`):** 3 Giải Ba (`Bếp từ ăn lẩu`, `Bộ nồi cao cấp`, `Quạt điều hoà`) cuộn 3D dọc + giảm tốc *Near-Miss Tease* 3.6 giây.
  - **Giai đoạn 3 — Đỉnh cao (`Two-Stage Grand Finale`):** 2 Giải Nhì (`Nồi chiên hơi nước`, `Cây lọc nước`) & 1 Giải Nhất (`Máy giặt cao cấp`) — **Tầng 1 khóa Bộ phận** cho cả bàn tiệc hò reo, **Tầng 2 trống dồn tìm Chủ nhân** trong bộ phận đó.
- **Công bằng toán học 100%:** Sử dụng `crypto.getRandomValues()` chống modulo bias; ở chế độ 2 tầng vẫn chốt ngầm cá nhân trên toàn danh sách trước để phòng ít người và phòng đông người có xác suất trúng bằng nhau tuyệt đối ($1/N$).
- **Chạy 100% Offline chống rớt mạng hội trường:** Đồng bộ Google Sheet trước giờ G xuống `localStorage` (có thêm chế độ Upload/Paste CSV cứu hộ Offline).
- **Điều khiển 2 màn hình (`BroadcastChannel` Dual-Screen):** Kéo `/` sang màn LED Fullscreen, giữ `/admin` ở màn Laptop làm **Bàn Đạo Diễn Live** mà không bao giờ lộ chuột lên màn LED.

---

## 2. Chạy ở máy Local

```bash
npm install
npm run dev
```

- Màn hình trình chiếu Sân khấu LED: `http://localhost:3000/`
- Trung tâm Quản trị & Bàn Đạo Diễn: `http://localhost:3000/admin` *(Mã PIN mặc định local: `2026`)*

Chạy bộ kiểm thử tự động & kiểm tra kiểu TypeScript:

```bash
npm test
npx nuxi typecheck
npm run build
```

---

## 3. Hướng dẫn Deploy lên Vercel

1. Đẩy source code lên GitHub / GitLab.
2. Vào **Vercel Dashboard → Add New Project** → Chọn repository này (Vercel tự nhận diện **Nuxt**).
3. Khai báo **Environment Variables** trong cài đặt Project trên Vercel (xem mẫu `.env.example`):
   - `NUXT_GOOGLE_SHEET_ID` = `<ID-Google-Sheet-của-công-ty>`
   - `NUXT_GOOGLE_SHEET_GID` = `0`
   - `NUXT_ADMIN_PIN` = *(Mã PIN bảo mật riêng của BTC, ví dụ `8686`)*
   - `NUXT_SESSION_SECRET` = *(Bắt buộc trên Production: Chuỗi bí mật ngẫu nhiên dài tối thiểu 32 ký tự)*
4. Đảm bảo file Google Sheet có 2 cột tiêu đề `HoTen`, `BoPhan` và bật quyền chia sẻ **"Bất kỳ ai có đường liên kết đều có thể xem" (Anyone with the link → Viewer)**.
5. Nhấn **Deploy**.

---

## 4. Bảng Phím Tắt Vận Hành Sân Khấu (In cho Kỹ Thuật Viên)

| Phím tắt | Chức năng trên màn hình Sân khấu (`/`) |
| :--- | :--- |
| `Space` | Bắt đầu quay / Khóa Bộ phận / Chốt dừng (có khóa chống bấm đúp 1.0s) |
| `Enter` | Xác nhận trao giải & lưu kết quả (hoặc qua lượt kế khi đã trao đủ) |
| `R` | Đánh dấu người vừa mở **Vắng mặt** & tự động quay bù ngay |
| `1`, `2`, `3`, `4` | Quay bù riêng đúng thẻ số `1..4` bị vắng mặt trong lượt Giải Khuyến Khích |
| `←` / `→` | Chuyển lùi / tiến giữa 9 lượt giải thưởng (khi sân khấu đang chờ) |
| `/` | Bật thanh **Soi tên minh bạch** lên Quả cầu 3D (gõ không dấu + `Enter`) |
| `V` | Bật/Tắt **Chế độ Đón Khách Full Quả Cầu 3D** (328 tên phủ toàn màn LED) |
| `D` | Mở **Modal Danh sách người chơi** (có tìm kiếm & lọc theo từng Bộ phận) |
| `F` | Bật / Tắt Toàn màn hình (Fullscreen) |
| `M` | Bật / Tắt nhanh âm thanh sân khấu (Mute) |
| `Ctrl + Shift + A` | Mở nhanh Trung tâm Quản trị `/admin` ở tab mới |
