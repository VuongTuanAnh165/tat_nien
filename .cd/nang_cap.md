# KẾ HOẠCH NÂNG CẤP CHẾ ĐỘ CHƠI & HIỆU ỨNG SÂN KHẤU (300+ NGƯỜI CHƠI)

Tài liệu này tập trung chi tiết vào việc nâng cấp trải nghiệm trình chiếu, hiệu ứng thị giác và cơ chế quay cho **16 giải thưởng** (10 Khuyến khích, 3 Giải Ba, 2 Giải Nhì, 1 Giải Nhất) trên nền tảng Nuxt 3 + Tailwind CSS + GSAP + Canvas 2D.

---

## 1. Kiến trúc Lớp Hiển thị (2-Layer Stage Architecture)

Để hiển thị mượt **60fps** hơn 300 cái tên tiếng Việt có dấu trên màn hình LED mà không gây giật lag laptop, màn hình trình chiếu sẽ được tách làm 2 lớp chồng lên nhau:

1. **Lớp nền (`SphereCanvas.vue` — HTML5 Canvas 2D + 3D Projection):**
   * Chịu trách nhiệm vẽ toàn bộ >300 nhân sự phân bố đều trên bề mặt một **Quả cầu 3D** (dùng thuật toán *Fibonacci Sphere*).
   * **Hiệu ứng chiều sâu:** Tính toán tọa độ $z$ sau khi xoay trục $X, Y$. Điểm nào gần màn hình ($z$ lớn) sẽ có cỡ chữ to, độ sáng 100%, màu Vàng Ánh Kim (`#F5D061`) hoặc Trắng sáng; điểm ở mặt sau ($z$ nhỏ) sẽ thu nhỏ dần và giảm `globalAlpha` xuống `0.15`.
   * **Nền Đỏ Đô Hoàng Gia:** Radial gradient `#5B0B14` (tâm) -> `#2A0408` (viền) kết hợp các hạt bụi vàng (gold particles) trôi nhẹ.
2. **Lớp Kịch bản (`OverlayStage` — Vue 3 + Tailwind + GSAP):**
   * Nằm đè lên Canvas (`pointer-events: none` khi đang quay).
   * Hiển thị các thẻ tên trúng thưởng, Đấu trường Top 5, hiệu ứng hé lộ Bộ phận, Pháo hoa (`canvas-confetti`) và thanh Tìm kiếm ẩn.

---

## 2. Trạng thái Máy (Gameplay State Machine)

Quản lý toàn bộ luồng chơi bằng một biến trạng thái `stageState` để tránh bấm nhầm phím giữa chừng:

```ts
export type StageState =
  | 'IDLE'            // Quả cầu 3D xoay chậm, chờ bấm quay
  | 'SEARCHING'       // Đang bật thanh tìm tên (phím /) và zoom vào 1 người
  | 'SPINNING'        // Quả cầu tăng tốc xoay tít + nhạc dồn dập
  | 'REVEAL_DEPT'     // (Giải Ba/Nhì) Nổ tên Bộ phận trước 1.5s
  | 'TOP5_SHOWDOWN'   // (Giải Nhất) Hiện 5 ứng viên, chờ MC khuấy động
  | 'TOP5_ELIMINATE'  // (Giải Nhất) Đèn chạy loại dần 4 người
  | 'RESULT'          // Công bố người thắng + Pháo hoa + Chờ Xác nhận (Enter) / Hủy (R)
```

---

## 3. Tính năng Mở màn: "Tìm tên minh bạch" (Hidden Spotlight Search)

* **Kích hoạt:** Kỹ thuật viên bấm phím `/` (hoặc `Ctrl + F`).
* **Giao diện:** Một thanh input nhỏ, tối giản trượt lên ở mép dưới màn hình (không che quả cầu).
* **Luồng hoạt động:**
  1. Gõ tên (hỗ trợ tìm không dấu, ví dụ gõ `tuan` ra `Nguyễn Minh Tuấn`).
  2. Chọn 1 người và bấm `Enter`.
  3. **Hiệu ứng trên Canvas:** Quả cầu tính toán góc xoay ngắn nhất để đưa tọa độ 3D của người đó xoay vút về chính giữa mặt trước ($z = \text{max}$).
  4. Các tên khác mờ xuống `0.1`, riêng tên người đó phóng to gấp 2.5 lần, tỏa hào quang vàng rực trong 3 giây kèm âm thanh *Ting!* sáng.
  5. Bấm `Esc` để đóng thanh tìm kiếm, quả cầu quay lại chế độ `IDLE`.

---

## 4. Chi tiết 4 Chế độ Quay theo Hạng mục Giải thưởng

### Chế độ 1: Pháo hoa Liên hoàn — 10 Giải Khuyến Khích (2 lượt × 5 người)
* **Mục tiêu:** Nhanh, rộn ràng, giữ nhịp sôi nổi.
* **Luồng xử lý:**
  1. `IDLE` -> Bấm `Space`: Chuyển sang `SPINNING`. Quả cầu xoay tăng tốc dần trong 2 giây.
  2. Hệ thống rút ngẫu nhiên (Web Crypto API) **5 người** hợp lệ cùng lúc.
  3. Quả cầu thu nhỏ nhẹ và mờ xuống làm nền.
  4. **Hiệu ứng GSAP Timeline:** 5 vệt sáng pháo hoa bắn từ đáy màn hình lên 5 vị trí xếp ngang (hoặc 3 trên – 2 dưới). Cách nhau mỗi `0.5s`, từng quả nổ *Bụp!* (`confetti` cục bộ + âm thanh nổ) để bung ra thẻ **Họ tên + Bộ phận** của từng người.
  5. Chuyển sang `RESULT`: Kỹ thuật viên bấm `Enter` để lưu cả 5 người. *(Nếu có 1 người vắng mặt, click trực tiếp vào dấu `X` nhỏ trên thẻ người đó để loại và quay bù riêng đúng 1 thẻ đó).*

### Chế độ 2: Xoáy cầu & Hé lộ 2 nhịp — 3 Giải Ba
* **Mục tiêu:** Tạo tiếng reo hò tập thể theo từng Bộ phận/Phòng ban.
* **Luồng xử lý:**
  1. `IDLE` -> Bấm `Space`: Quả cầu xoay tít tốc độ cao (`SPINNING`).
  2. Bấm `Space` lần 2 (để MC/Sếp chủ động dừng): Hệ thống chốt ngẫu nhiên 1 người chiến thắng (biết trước cả `fullName` và `department`).
  3. **Nhịp 1 (`REVEAL_DEPT` - 1.8 giây):** Quả cầu phanh gấp. Màn hình nổ một banner ánh kim cực lớn ở chính giữa hiển thị **TÊN BỘ PHẬN** (VD: `PHÒNG KỸ THUẬT`) kèm âm thanh trống dồn (*Drumroll*).
  4. **Nhịp 2 (`RESULT`):** Sau 1.8 giây hồi hộp, hiệu ứng sáng lóa nhẹ, thẻ **HỌ TÊN** chính xác bung ra cực to bên dưới tên Bộ phận + bắn pháo hoa 2 bên + nhạc chiến thắng (*Fanfare*).

### Chế độ 3: Xoáy cầu Căng thẳng — 2 Giải Nhì
* **Mục tiêu:** Đẩy độ kịch tính cao hơn Giải Ba một bậc.
* **Luồng xử lý:** Tương tự Giải Ba nhưng kéo dài nhịp giảm tốc và hiệu ứng sân khấu:
  1. Khi dừng quay, quả cầu tỏa hiệu ứng **bão sáng (vortex)** hút các điểm sáng vào tâm trong 2.5 giây.
  2. Nổ **TÊN BỘ PHẬN** -> giữ nhịp `2.5 giây` kèm tiếng trống dồn tăng dần âm lượng.
  3. Bung **HỌ TÊN** người trúng + hiển thị nổi bật hình ảnh/tên phần quà Giải Nhì + bắn pháo hoa 2 đợt liên tiếp.

### Chế độ 4: Đấu trường Top 5 Chung kết — 1 Giải Nhất (Đỉnh điểm)
* **Mục tiêu:** Kéo 5 bàn tiệc cùng đứng dậy hò hét, tạo cao trào lớn nhất đêm tiệc.
* **Luồng xử lý (Bán tự động theo nhịp MC):**
  1. `IDLE` -> Bấm `Space`: Quả cầu xoay cực đại + hiệu ứng hạt vàng bay loạn xạ (`SPINNING`).
  2. Bấm `Space` lần 2 -> Chuyển sang `TOP5_SHOWDOWN`:
     * Hệ thống rút ngẫu nhiên **5 ứng viên** (ưu tiên đa dạng bộ phận nếu có thể, nhưng vẫn đảm bảo random công bằng hoàn toàn — thực chất chỉ cần random thuần 5 người từ danh sách còn lại, trong đó chọn sẵn ngẫu nhiên 1 người làm `finalWinner`).
     * 5 thẻ ứng viên bay từ tâm quả cầu ra xếp thành 1 hàng ngang cực lớn giữa màn hình.
     * **Tạm dừng tại đây** (nhạc nền hồi hộp chạy vòng lặp) để MC đọc to tên cả 5 người và khuấy động 5 bàn tiệc.
  3. Bấm `Space` lần 3 -> Chuyển sang `TOP5_ELIMINATE`:
     * Một khung sáng Vàng Kim chạy nhảy qua lại giữa 5 thẻ ứng viên kèm tiếng *Ting - Ting - Ting* (GSAP kiểm soát tốc độ: nhanh -> chậm dần đều trong 4.5 giây).
     * Có thể kết hợp hiệu ứng **loại dần**: cứ sau 1 nhịp chậm, 1 thẻ không trúng sẽ tối màu và hạ thấp xuống, giữ lại 2 người cuối cùng đấu trực tiếp trong 1.5 giây nghẹt thở.
  4. Chuyển sang `RESULT`:
     * 4 thẻ còn lại mờ hẳn đi, thẻ người chiến thắng phóng to vào chính giữa màn hình.
     * Pháo hoa nổ toàn màn hình liên tục trong 5 giây + Nhạc chiến thắng hoành tráng nhất.
* **Công tắc dự phòng (Safety Toggle):** Trong menu cài đặt ẩn, có 1 nút gạt `Bật chế độ Top 5 cho Giải Nhất` (mặc định `true`). Nếu sự kiện bị trễ giờ, có thể tắt nhanh để Giải Nhất quay 1 phát ra luôn như Giải Nhì.

---

## 5. Cấu trúc File Cần Tạo / Nâng cấp

```text
components/
└── stage/
    ├── SphereCanvas.vue          # Core Canvas 3D vẽ >300 tên + hiệu ứng xoay/zoom tìm kiếm
    ├── HiddenSearchBar.vue       # Thanh tìm tên ẩn (mở bằng phím /)
    ├── BatchFireworkOverlay.vue  # Hiệu ứng 5 thẻ pháo hoa (Giải Khuyến khích)
    ├── TwoStepRevealOverlay.vue  # Hiệu ứng hé lộ Bộ phận -> Tên (Giải Ba & Nhì)
    └── Top5ShowdownOverlay.vue   # Hiệu ứng Đấu trường 5 ứng viên (Giải Nhất)

composables/
└── useStageController.ts         # Quản lý State Machine, điều phối giữa Canvas và Overlay
```

---

## 6. Checklist Tối ưu Hiệu năng & Trải nghiệm Sân khấu

* **Canvas Retina/LED Sharpness:** Luôn nhân kích thước Canvas với `window.devicePixelRatio` (tối đa `2`) để chữ trên màn hình lớn sắc nét, không bị mờ răng cưa.
* **Không render thừa:** Khi ở trạng thái `RESULT` (đang hiện kết quả to đè lên), giảm tốc độ xoay và độ sáng của `SphereCanvas` xuống mức nhẹ nhất để nhường GPU cho hiệu ứng pháo hoa `canvas-confetti`.
* **Đồng bộ Phím tắt duy nhất (`Space`):** Toàn bộ diễn biến của cả 4 chế độ đều chỉ xoay quanh phím `Space` để kỹ thuật viên không bao giờ bấm nhầm, `Enter` để chốt lưu, `R` để hủy/quay bù, `/` để tìm tên.