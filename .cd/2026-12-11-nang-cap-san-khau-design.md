# Nâng cấp màn sân khấu `/` — Thiết kế

Ngày: 2026-12-11 · Phạm vi: chỉ màn sân khấu (`app/pages/index.vue` + `app/components/stage/*`, CSS, âm thanh, pháo giấy). Không đụng `/admin`, store, logic random, kênh BroadcastChannel.

## 1. Mục tiêu và lý do

Màn LED trong hội trường (~300 người, xa tới ~20 m) phải trông như một show, không như trang web. Khoảnh khắc chốt người/chốt bộ phận phải rõ, có nhịp, không bị che, không cắt cứng.

**Mục tiêu**
- Mỗi lượt có kịch bản 5 nhịp: Giới thiệu quà → Dồn → Hãm → Bùng nổ → Vinh danh.
- Mỗi nhịp đúng một điểm nhìn; không chữ chồng chữ, không khung che quả cầu.
- Chữ đọc được từ xa: không chữ nào dưới ~2,2% chiều cao màn; tên người trúng ~11% chiều cao.
- Màu kỷ luật: nền đỏ đô/đen, vàng kim chỉ cho nhân vật chính, chữ trắng. Bỏ hẳn xanh lá/xanh ngọc, bỏ gradient đỏ–cam.
- Màn LED không hiện nút/phím tắt cho khán giả.

**Không làm**: `/admin`, luồng trạng thái, thuật toán chọn, ParticipantsModal/HiddenSearchBar (giữ nguyên), WebGL.

**Thất bại dù chạy được nếu**: tên người trúng bị che hoặc nhỏ; nhịp chốt lại "bật" ra đột ngột; vận hành (Space/Enter/R/1-4, chuột, `/admin`) bị mất chức năng nào.

## 2. Ràng buộc

- Màn mặc định 16:9, 1920×1080, nhưng sẽ chiếu lên màn rất to (có thể 4K hoặc độ phân giải lạ): mọi cỡ chữ/khoảng cách tính theo `vh`/`vw`, `clamp` chỉ chặn dưới (không chặn trên cố định kiểu px của 1080p). Chữ trên quả cầu (canvas) cũng nhân theo chiều cao viewport (chuẩn 1080) và vẽ lại sprite khi đổi kích thước màn.
- Chạy offline; font Be Vietnam Pro tự host (giữ một họ font, phân cấp bằng cỡ và độ đậm).
- ~300 tên trên quả cầu, 60fps trên laptop trình chiếu thường (Canvas 2D).
- Giữ nguyên API store và các phím tắt; test hiện có phải xanh (cập nhật chuỗi text kiểm tra khi giao diện đổi chữ).

## 3. Các phương án

| | Cách làm | Được | Mất |
|---|---|---|---|
| **A (chọn)** | Giữ Canvas 2D + Vue + GSAP, làm lại lớp trình diễn | Không thêm thư viện, rủi ro thấp, đủ cho mọi hiệu ứng trong kịch bản | Chiều sâu 3D giả lập (đủ đẹp khi mặt sau thành hạt sáng) |
| B | Viết lại quả cầu bằng Three.js/WebGL | Chiều sâu, ánh sáng thật | Thêm dependency lớn, rủi ro GPU máy trình chiếu, tốn thời gian gấp đôi |
| C | Lai: WebGL cho cầu, DOM cho chữ | Đẹp nhất | Phức tạp nhất, khó đồng bộ vị trí chữ |

Chọn A vì người dùng giao toàn quyền cách làm, cần làm trọn trong một lần, và nền tảng hiện tại làm được hết kịch bản.

## 4. Hệ thống thiết kế

**Màu** (biến CSS trong `main.css`)
- Nền: giữ theme crimson/sapphire hiện có.
- Vàng kim `--stage-accent` chỉ cho: tên người trúng, lượt hiện tại, viền thẻ người trúng, nhãn nhỏ cấp 1.
- Chữ chính trắng; chữ phụ trắng 70%; nhãn phụ vàng nhạt 80%.
- Khung ảnh quà: nền ngà `#FFF8EC`, viền vàng mảnh, bóng đổ ấm.
- Pháo giấy: chỉ vàng/ngà/trắng.

**Cỡ chữ** (token CSS, đều là `clamp(min, vh, max)`)
- `--fs-hero` ≈ 11vh: tên người trúng.
- `--fs-display` ≈ 6.5vh: tên quà ở màn chờ, tên bộ phận.
- `--fs-title` ≈ 4vh: tên trên thẻ Khuyến khích/Top 5 (≈4.4–4.8vh), tên quà ở lower-third.
- `--fs-body` ≈ 2.8vh: thông tin phụ.
- `--fs-label` ≈ 2.2vh: nhãn in hoa giãn chữ (cỡ nhỏ nhất trên LED).
- Độ đậm: 900 chỉ cho tên người trúng; 800 cho tiêu đề; 600–700 cho nhãn/phụ.

**Chuyển động**: mọi đổi cảnh có fade/scale (`<Transition>`); vào chậm hơn ra; tôn trọng `prefers-reduced-motion`.

## 5. Bố cục chung

- **Header mảnh** (~9vh): logo + "AN CƯỜNG · TIỆC TẤT NIÊN"; thanh 9 lượt dạng chấm nối (đã xong = chấm vàng có ✓, hiện tại = viên vàng "Lượt n/9", sắp tới = chấm rỗng); bên phải "N người tham gia" và "Đã trao x/16". Bỏ "Xem DS (D)", bỏ huy hiệu tắt tiếng. Header mờ đi khi đang quay.
- **Lower-third quà** (góc dưới trái, mọi trạng thái ngoài màn chờ): khung ảnh ngà nhỏ + hạng giải + tên quà.
- **Bàn điều khiển ẩn** (`StageControlDock`, góc dưới phải): chỉ hiện khi rê chuột (ẩn sau 2,2s) hoặc khi có lỗi. Chứa nút theo ngữ cảnh: Bắt đầu/Dừng/Tiếp tục, Xác nhận, Vắng mặt, Vắng thẻ #n, Lượt tiếp, Toàn cầu, trạng thái tiếng. Bỏ footer phím tắt và mọi nút trên các cảnh.
- Lỗi `lastError` hiện trong dock (người vận hành thấy, khán giả không bị làm phiền khi không rê chuột… nhưng dock tự hiện khi có lỗi).

## 6. Quả cầu (SphereCanvas)

- Chờ `document.fonts` tải Be Vietnam Pro rồi mới vẽ sprite (hiện đang dính font Segoe UI).
- Sprite nét hơn (vẽ ở độ phân giải cao hơn); tên mục tiêu có sprite riêng cỡ lớn để phóng to không vỡ.
- Chiều sâu: mặt trước là chữ, mặt sau thành hạt vàng mờ → nhìn ra khối cầu, bớt "bức tường chữ".
- Tốc độ có quán tính: tăng tốc khi bắt đầu quay, hãm dần (kèm tiếng tick chậm lại) khi chốt bộ phận / chốt Top 5 / Khuyến khích — không còn rơi tốc độ tức thì.
- **Nhịp phóng to**: khóa xong người trúng → tên phóng to ở giữa ~0,75s, các tên khác mờ đi → rồi mới chuyển sang màn vinh danh (tên DOM hiện đúng chỗ đó, tạo cảm giác liền mạch).
- **Lọc bộ phận**: tên các phòng khác bay ra ngoài và tan; thành viên phòng trúng tụ lại thành quả cầu nhỏ riêng (chữ trắng, không ô viền vàng) → đọc được.
- Thêm prop `centerYRatio`; vị trí/bán kính cầu theo từng cảnh, tween mượt.
- Bỏ vòng tròn ngắm (reticle) dạng widget; thay bằng vùng tối dần quanh tâm (vignette) siết lại khi hãm.

## 7. Kịch bản từng chế độ

**Màn chờ (IDLE)**
- Cột trái (≤44vw, không có khung nền mờ): nhãn hạng giải → tên quà cỡ display → khung ảnh ngà + "×n giải" → "Trị giá … · Còn x/n giải · N ứng viên".
- Quả cầu bên phải (x≈0.69), không bị che.
- Lượt đã trao đủ: thay khung xanh "Bảng vàng" bằng danh sách "ĐÃ TRAO GIẢI" (tên trắng, bộ phận mờ).
- Soi tên (`/`): cột trái ẩn, cầu ra giữa, tên phóng to giữa cầu, băng tên + bộ phận lớn ở dưới.
- Toàn cầu (V): chỉ còn một nhãn nhỏ tên quà ở trên, cầu to giữa màn.

**Khuyến khích (batch, 3–4 người)**
- Quay: cầu giữa màn quay nhanh; tự hãm sau 2,4s (giữ).
- Hãm: cầu hãm dần và mờ; hàng 3–4 thẻ đặc (không trong suốt) hiện ở giữa với dấu "?". Mỗi 0,9s một "sao băng" bay từ tâm cầu vào thẻ → thẻ lật ra tên + bộ phận, có tiếng "bụp".
- Bỏ hiệu ứng nhảy tên kiểu máy xèng, bỏ "★ Đã chốt" xanh lá.
- Vắng mặt thẻ #n: thẻ đó trở lại "?" rồi sao băng mới bay vào.

**Giải Ba (single)**
- Quay → hãm với khóa mục tiêu 3,8s + tick → nhịp phóng to → **màn vinh danh**: nhãn "CHÚC MỪNG TRÚNG GIẢI", tên cỡ hero (trắng→vàng), bộ phận, tia sáng xoay phía sau, chớp sáng khi xuất hiện, pháo giấy hai cánh.

**Giải Nhì (two-stage)**
- Bước 1: cầu quay; nhãn "BƯỚC 1/2 · TÌM BỘ PHẬN MAY MẮN" dưới header.
- Hãm 2,2s có quán tính + tick → **chốt bộ phận**: cầu lọc thành quả cầu nhỏ của phòng trúng (đặt thấp hơn), tên bộ phận cỡ display hiện phía trên cùng số người. Không còn thẻ che cầu.
- Bước 2: quả cầu nhỏ quay (trống dồn) → khóa 4,4s → phóng to → màn vinh danh "VINH DANH CHỦ NHÂN" + pháo hoa lớn.

**Giải Nhất (top5-finale)**
- Quay → hãm 1,7s: cầu chậm và mờ; 5 cột lớn trải ngang màn bay ra lần lượt (sửa lỗi animation không chạy).
- Loại trừ: đèn quét nhảy giữa các cột; người bị loại chìm xuống, xám đi kèm tiếng "thịch"; 2 người cuối nhảy chậm lại.
- Kết: cột thắng sáng rực 0,9s rồi chuyển sang màn vinh danh "VINH DANH NHÀ VÔ ĐỊCH" + pháo hoa lớn nhất. Bỏ emoji.

## 8. Âm thanh (vẫn tạo bằng code, có thể thay bằng mp3)

- Nhạc quay: tiếng gió vù + nhịp kick/hi-hat thay cho chuỗi bíp.
- Kèn chiến thắng kiểu brass (sóng răng cưa qua bộ lọc mở dần) + tiếng nổ "impact" + tiếng crash.
- Tiếng "bụp" khi thẻ Khuyến khích mở; tiếng "thịch" khi loại Top 5; trống dồn dày hơn.
- Giữ cơ chế tự dùng `public/sounds/spin-loop.mp3`, `drumroll.mp3`, `win-fanfare.mp3` nếu có.

## 9. Kiểm tra

- `npm test` xanh (cập nhật chuỗi text kiểm tra theo giao diện mới).
- Chụp lại toàn bộ kịch bản bằng script puppeteer đã có (313 tên giả) và soi từng khung: không chữ chồng, không che, cỡ chữ đạt, không lỗi console.

## 10. Để người làm tự quyết

Thời lượng/easing chi tiết, số hạt, bán kính chính xác, thiết kế icon trong dock — miễn giữ đúng nguyên tắc ở mục 4–7.
