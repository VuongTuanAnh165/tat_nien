# KẾ HOẠCH TRIỂN KHAI: WEBSITE BỐC THĂM TRÚNG THƯỞNG TẤT NIÊN (LUCKY DRAW)

## 1. Tổng quan & Mục tiêu Dự án
- **Mục tiêu:** Xây dựng ứng dụng web trình chiếu trên màn hình lớn/LED cho tiệc Tất niên công ty, đảm bảo tính **kịch tính, công bằng, mượt mà (60fps), không giật lag** và **an toàn tuyệt đối** trước các sự cố mạng/máy chiếu.
- **Tech Stack cốt lõi:**
  - **Framework:** Nuxt 3 (Vue 3 + TypeScript + Composition API).
  - **Styling:** Tailwind CSS (tối ưu responsive cho tỷ lệ màn hình 16:9 / màn LED lớn).
  - **State Management:** Pinia + `pinia-plugin-persistedstate` (lưu trạng thái xuống `localStorage` chống mất dữ liệu khi F5).
  - **Animation & Effects:** `gsap` (hiệu ứng trượt/phanh số mượt chuẩn GPU), `canvas-confetti` (pháo giấy/pháo hoa).
  - **Audio Engine:** `howler` (xử lý âm thanh đa lớp, độ trễ bằng 0).
  - **Deployment:** Vercel (tận dụng Nitro Server Routes làm API trung gian).

---

## 2. Cơ cấu Giải thưởng & Kịch bản Sân khấu (Stage Pacing)

Do dữ liệu đầu vào gồm 2 trường: **Họ tên** và **Bộ phận** (không dùng mã số), kịch bản sẽ khai thác tối đa **tâm lý tập thể theo Bộ phận** để tạo tiếng reo hò ở từng bàn tiệc.

Tổng cộng có **16 giải thưởng**, được chia thành **3 cấp độ kịch tính** tăng dần:

### Giai đoạn 1: Khởi động sôi nổi — 10 Giải Khuyến Khích
- **Chế độ:** `Batch Draw` (Quay theo lô — chia làm **2 lượt, mỗi lượt 5 người**).
- **Lý do:** Nếu quay lẻ 10 lần sẽ mất thời gian và làm loãng không khí. Quay 5 người/lượt giúp hiển thị chữ đủ to trên màn LED và giữ nhịp chương trình gọn gàng.
- **Diễn biến:**
  1. Màn hình hiện 5 khung thẻ (Card) xếp ngang/lưới.
  2. Bấm `Space`: Cả 5 thẻ cùng chạy tên nhân viên ngẫu nhiên với tốc độ cao + nhạc nền dồn dập.
  3. Sau 3 giây, hệ thống tự động (hoặc bấm phím) chốt lần lượt từng thẻ từ trái sang phải (*Bụp - Bụp - Bụp - Bụp - Bụp*, cách nhau 0.6s).
  4. Bắn pháo giấy nhẹ + hiện nút xác nhận lưu cả 5 người (hoặc đánh dấu vắng mặt từng thẻ để quay bù riêng thẻ đó).

### Giai đoạn 2: Tăng tốc hồi hộp — 3 Giải Ba
- **Chế độ:** `Single Slot` (Quay từng người một).
- **Diễn biến:**
  1. Màn hình hiển thị 1 khung Slot lớn ở chính giữa.
  2. Bấm `Space`: Các thẻ tên trượt dọc tốc độ cao (motion blur nhẹ).
  3. Bấm `Space` lần 2 (để MC hoặc Sếp chủ động dừng): Thanh trượt hãm tốc trong 3 giây (easing `power4.out`), lướt qua 2–3 cái tên cuối cùng cực chậm trước khi khớp vào người trúng giải.
  4. Hiện đầy đủ: **HỌ TÊN (rất to)** + **Bộ phận (bên dưới)** + pháo giấy vừa.

### Giai đoạn 3: Đỉnh cao kịch tính — 2 Giải Nhì & 1 Giải Nhất
- **Chế độ:** `Two-Stage Reveal` (Hé lộ 2 tầng — Đòn tâm lý cực mạnh).
- **Diễn biến:**
  - **Bước 1 — Khóa Bộ phận (Tạo tiếng hò reo theo bàn):**
    - Màn hình chỉ quay tên các **Bộ phận** có nhân sự đủ điều kiện.
    - Sau khi hãm tốc 3 giây, màn hình nổ hiệu ứng ánh sáng và ghim chặt tên **BỘ PHẬN** (Ví dụ: *"PHÒNG KINH DOANH"*).
    - *Hiệu ứng tâm lý:* Toàn bộ bàn tiệc của bộ phận đó sẽ lập tức đứng dậy, vỗ tay và dán mắt lên màn hình.
  - **Bước 2 — Truy tìm chủ nhân (Đau tim đến giây cuối):**
    - Hệ thống lọc danh sách chạy chỉ còn các thành viên thuộc bộ phận vừa chốt (hoặc vẫn chạy tổng nhưng khóa kết quả vào người đã chọn sẵn bằng thuật toán).
    - Tốc độ trượt chậm dần kéo dài 4–5 giây cuối kèm tiếng trống dồn (*Drumroll*).
    - Chốt **HỌ TÊN** người chiến thắng -> Bùng nổ hiệu ứng pháo hoa 2 bên màn hình + nhạc chiến thắng (*Fanfare*) + Spotlight chiếu sáng.

---

## 3. Thiết kế UI/UX, Hiệu ứng & Âm thanh

### 3.1. Giao diện (Visual Design)
- **Phong cách:** Sang trọng, hiện đại, chuẩn không khí Tất niên (*Year End Party*).
- **Bảng màu (Color Palette):**
  - Nền chính: Đỏ Đô Hoàng Gia (`#4A0404` -> `#1A0202` radial gradient) hoặc Xanh Đêm (`#0B1021`) để làm nổi bật chữ trên màn LED, không gây chói mắt.
  - Màu nhấn (Accent): Vàng Kim (`#F5D061` -> `#D4AF37` gradient ánh kim) cho viền khung quay và tên người trúng.
  - Chữ chính: Trắng tinh khiết (`#FFFFFF`) với đổ bóng nhẹ (`text-shadow`) để đọc rõ từ khoảng cách 30–50m.
- **Bố cục màn hình chiếu (`/`):**
  - **Tối giản tuyệt đối:** Không thanh menu, không bảng danh sách dài, không hiển thị con trỏ chuột khi không di chuyển.
  - **Header gọn:** Logo công ty + Tên hạng mục giải đang quay + Hình ảnh/Tên phần quà + Số lượng còn lại (VD: *Giải Nhì — 1/2*).
  - **Center Stage:** Khu vực quay chiếm 70% diện tích màn hình.
  - **Footer ẩn:** Chỉ hiện mờ các phím tắt hoặc ẩn hoàn toàn khi vào chế độ trình chiếu.

### 3.2. Hệ thống Âm thanh 4 lớp (`Howler.js`)
Tất cả file âm thanh (`.mp3`/`.webm` dung lượng nhẹ) được **preload sẵn** khi mở trang:
1. `spin-loop.mp3`: Tiếng vòng quay/nhạc nền dồn dập khi đang chạy.
2. `tick.mp3`: Tiếng *tách/ting* nhẹ khi tên lướt qua ở giai đoạn giảm tốc.
3. `drumroll.mp3`: Tiếng trống dồn cho 3 giây cuối của Giải Nhì & Giải Nhất.
4. `win-fanfare.mp3` + `applause.mp3`: Tiếng kèn chiến thắng và vỗ tay khi công bố tên.

### 3.3. Điều khiển bằng Phím tắt (Keyboard-First)
Giúp kỹ thuật viên thao tác mượt mà mà không cần rê chuột lên màn hình LED:
- `Space`: Bắt đầu quay / Dừng quay.
- `Enter`: Xác nhận người trúng hợp lệ & lưu kết quả.
- `R`: Đánh dấu người trúng **Vắng mặt / Không hợp lệ** (loại khỏi danh sách khả dụng và quay bù ngay).
- `ArrowLeft` / `ArrowRight`: Chuyển nhanh giữa các hạng mục giải thưởng.
- `F`: Bật/Tắt chế độ toàn màn hình (Fullscreen).
- `M`: Bật/Tắt nhanh âm thanh (Mute).
- `Ctrl + Shift + A`: Mở bảng điều khiển nhanh (Admin Drawer) để xem lịch sử trúng giải hoặc đồng bộ lại dữ liệu.

---

## 4. Kiến trúc Hệ thống, Luồng Dữ liệu & Bảo mật

### 4.1. Luồng tích hợp Google Sheets (An toàn & Ổn định)
Không gọi trực tiếp Google Sheets từ trình duyệt (Frontend) để tránh lộ thông tin và lỗi CORS. Thay vào đó dùng **Nuxt Server Route**:
1. **Google Sheet:** Chứa 2 cột chuẩn hóa `Họ tên` và `Bộ phận`.
2. **Backend Proxy (`/api/participants`):**
   - Server Nitro đọc dữ liệu từ Google Sheets (qua Google Sheets API v4 bằng Service Account/API Key lưu trong `.env` trên Vercel, hoặc đọc CSV/GViz URL bí mật).
   - Server làm sạch dữ liệu: `trim()` khoảng trắng, loại bỏ dòng trống, gán `id` duy nhất cho từng người.
   - Trả về JSON gọn nhẹ cho Frontend.
3. **Offline Fallback (Chống rớt mạng tại tiệc):**
   - Trước giờ G, kỹ thuật viên bấm **"Đồng bộ dữ liệu"** ở trang `/admin`. Toàn bộ danh sách nhân viên được lưu vào `Pinia` + `localStorage`.
   - Trong suốt buổi tiệc, quá trình quay chạy **100% ở phía Client**, không phụ thuộc vào kết nối Internet.

### 4.2. Thuật toán Random Công bằng (Fairness)
- **Tuyệt đối không dùng `Math.random()`** (do tính giả ngẫu nhiên yếu).
- Sử dụng **Web Crypto API (`window.crypto.getRandomValues()`)** kết hợp thuật toán **Fisher-Yates Shuffle** để chọn ngẫu nhiên thực sự, đảm bảo xác suất đều tuyệt đối cho mọi nhân viên.
- **Chống trùng lặp:** Ngay khi một người được xác nhận trúng giải (`Enter`) hoặc bị loại do vắng mặt (`R`), `id` của họ sẽ bị loại khỏi mảng `eligibleParticipants`.

### 4.3. Bảo mật (Security)
- **Biến môi trường:** Mọi thông tin kết nối Google Sheet (`GOOGLE_SHEET_ID`, `GOOGLE_API_KEY`...) chỉ lưu ở `runtimeConfig` (server-only) trên Vercel, tuyệt đối không expose ra `public`.
- **Bảo vệ trang Quản trị (`/admin`):** Yêu cầu mã PIN / Mật khẩu (xác thực qua API `/api/auth` sử dụng HttpOnly Cookie) để tránh người ngoài truy cập vào thay đổi cấu hình giải thưởng hoặc reset dữ liệu.
- **Sanitize dữ liệu:** Làm sạch text từ Google Sheet trước khi render (Vue tự động escape HTML, không dùng `v-html`) để phòng chống XSS.

---

## 5. Cấu trúc Thư mục Dự án (Clean Architecture)

```text
lucky-draw-yep/
├── app.vue
├── nuxt.config.ts
├── assets/
│   ├── css/main.css              # Tailwind & custom keyframes
│   └── sounds/                   # Audio files (spin, tick, drumroll, win)
├── components/
│   ├── stage/
│   │   ├── BatchDrawStage.vue    # Giao diện quay 5 người (Giải KK)
│   │   ├── SingleSlotStage.vue   # Giao diện quay 1 người (Giải Ba)
│   │   └── GrandFinaleStage.vue  # Giao diện quay 2 tầng (Giải Nhì, Nhất)
│   ├── ui/
│   │   ├── PrizeHeader.vue       # Hiển thị tên giải, ảnh quà, tiến độ
│   │   ├── WinnerModal.vue       # Popup vinh danh + nút Xác nhận / Vắng mặt
│   │   └── ConfettiLayer.vue     # Quản lý hiệu ứng pháo hoa
│   └── admin/
│       ├── SheetSyncPanel.vue    # Đồng bộ Google Sheet & xem trước DS
│       ├── PrizeConfigPanel.vue  # Cấu hình tên quà, số lượng
│       └── HistoryTable.vue      # Lịch sử trúng giải & Export CSV
├── composables/
│   ├── useAudio.ts               # Wrapper cho Howler.js
│   ├── useCryptoRandom.ts        # Thuật toán random bằng Web Crypto API
│   └── useHotkeys.ts             # Quản lý phím tắt sân khấu
├── pages/
│   ├── index.vue                 # Màn hình trình chiếu chính (Stage)
│   └── admin.vue                 # Trang quản trị & xuất báo cáo
├── server/
│   ├── api/
│   │   ├── participants.get.ts   # Proxy lấy & chuẩn hóa DS từ Google Sheet
│   │   └── auth.post.ts          # Xác thực mã PIN trang Admin
│   └── utils/
│       └── googleSheet.ts        # Logic parse dữ liệu Google Sheet
├── stores/
│   └── useDrawStore.ts           # Pinia store (DS người chơi, Giải, Lịch sử)
└── types/
    └── draw.ts                   # TypeScript interfaces (Participant, Prize, Winner)
```

---

## 6. Lộ trình Triển khai (Implementation Phases)

- **Phase 1: Khởi tạo & Kiến trúc lõi (Core Setup)**
  - Khởi tạo Nuxt 3 + TypeScript + Tailwind CSS + Pinia + Persistence.
  - Định nghĩa đầy đủ TypeScript interfaces (`Participant`, `Prize`, `DrawResult`).
  - Xây dựng `useCryptoRandom` và viết unit test kiểm tra không trùng lặp.
- **Phase 2: Tích hợp Google Sheets & Trang Admin**
  - Xây dựng Nitro API `/api/participants` kết nối Google Sheets.
  - Xây dựng trang `/admin` có bảo vệ mã PIN: Đồng bộ dữ liệu, xem danh sách, cấu hình cơ cấu 16 giải thưởng, quản lý lịch sử và nút **Export kết quả ra file CSV/Excel**.
- **Phase 3: Xây dựng 3 Chế độ Quay & Hiệu ứng (Stage & Motion)**
  - Code `BatchDrawStage` (10 Giải KK), `SingleSlotStage` (3 Giải Ba), `GrandFinaleStage` (2 Giải Nhì, 1 Giải Nhất).
  - Tinh chỉnh animation bằng GSAP (`transform: translate3d` để ép chạy trên GPU, đạt 60fps mượt mà).
- **Phase 4: Âm thanh, Pháo hoa & Phím tắt**
  - Tích hợp `Howler.js` và đồng bộ thời điểm phát âm thanh với animation GSAP.
  - Tích hợp `canvas-confetti` theo từng cấp độ giải.
  - Gắn hệ thống phím tắt `useHotkeys`.
- **Phase 5: Kiểm thử & Deploy Vercel**
  - Test tải (Stress test) với danh sách giả lập 500–1000 nhân sự.
  - Test kịch bản sự cố: Tắt mạng giữa chừng, bấm `F5` giữa chừng, quay bù khi vắng mặt.
  - Deploy lên Vercel, cấu hình Environment Variables và chạy thử trên màn hình độ phân giải 1920x1080.