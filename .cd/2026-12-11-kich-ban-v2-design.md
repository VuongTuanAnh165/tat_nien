# Kịch bản sân khấu v2: "Không tên nào tự hiện ra"

Ngày: 2026-12-11 · Nhánh: `feat/stage-cinematic` · Người duyệt: chủ dự án ("tôi oke nhé, hãy làm theo hướng bạn cho là tốt nhất")

## Vì sao

Bản cinematic v1 đẹp hơn nhưng chưa mạch lạc. Kết quả luôn *tự hiện* ở chỗ khác (ô, cột, tiêu đề) thay vì đi ra từ quả cầu:
- Quả cầu vọt nhanh gấp 5–7 lần khi bấm Dừng. Nguyên nhân: tween power4.out ép quay thêm 3–4 vòng.
- Quả cầu quay theo khung hình, không theo thời gian, và chữ chạy nhanh không có vệt mờ.
- Batch: một đốm vàng bay từ giữa màn hình.
- Two-stage: quả cầu tên người quay xong thì tên bộ phận bật lên.
- Top 5: tên tự hiện trong cột. Đèn nhảy ngẫu nhiên và có lúc không dừng ở người bị loại.
- Single: tên phóng to trên quả cầu, rồi màn vinh danh hiện lại tên ở chỗ khác.
- Âm thanh nghe như game.

## Mục tiêu

1. Mọi kết quả đi qua **động tác nhặt tên**: Sáng → Nhấc → Bay → Đáp. Chính dòng chữ trên quả cầu được mang tới đích, và trên cầu nó biến mất.
2. Quả cầu mượt:
   - Lúc hãm, vận tốc liên tục: quay trớn rồi giảm theo power3.out, bắt đầu từ đúng tốc độ đang quay.
   - Quay theo rad/giây.
   - Có vệt mờ khi quay nhanh.
   - Không đọc layout trong mỗi khung hình.
3. Two-stage: bước 1 là **quả cầu bộ phận** (tên tụ về nhãn bộ phận). Nhãn trúng được nhặt lên tiêu đề, rồi tên người của phòng đó bung ra thành quả cầu mới.
4. Top 5:
   - 5 tên được nhặt lần lượt vào 5 bệ trống.
   - **Mỗi lần bấm Space loại 1 người.** Đèn quét qua lại theo thứ tự, chậm dần và dừng đúng người bị loại.
   - Trận cuối có nhịp tim.
5. Âm thanh:
   - Có bus vang (reverb). Bỏ beat điện tử.
   - Âm tưng (Karplus-Strong), vút (noise sweep có lia trái/phải), ting (chuông, cao dần theo thứ tự). Âm vinh danh là tiếng nổ trầm kèm chuông.
   - Vẫn giữ các ô file mp3.
6. Sửa 3 lỗi từ review:
   - Chọn lượt khi đang REVEALED làm mất kết quả: chỉ cho chọn lượt khi IDLE.
   - Tiếng quay kêu mãi khi trạng thái rời SPINNING mà không qua DECELERATING.
   - Quả cầu đè cột quà ở 16:10 / 4:3: bán kính lúc IDLE bị giới hạn theo bề ngang.

## Không làm

- Không đổi sang WebGL/3D.
- Không đổi luồng trạng thái của store. Thứ tự loại từng người ở Top 5 do scene giữ.
- Không sửa trang admin.

## Cách làm (đã chọn)

Giữ canvas 2D, thêm:
- `app/utils/sphereMotion.ts`, các hàm thuần, có test:
  - `planLock` / `lockAngleAt`: kế hoạch hãm liên tục vận tốc.
  - `fitIdleRadius`.
  - `sweepPath`: đường quét qua lại, kết thúc ở người bị loại.
- `app/composables/useStagePluck.ts`, trạng thái dùng chung:
  - Scene gọi `lockOn(id)` hoặc `lockOnDept(dept)`.
  - Quả cầu khóa mục tiêu, sáng lên, rồi gọi `handleLockComplete(rect)`.
  - Promise trả về vị trí và cỡ chữ trên màn hình.
  - Sau tối đa 12 giây thì tự trả `null`, để lượt quay không bao giờ bị treo.
- `app/utils/flyLabel.ts`:
  - Tạo phần tử chữ trong `#pluck-layer` đúng tại vị trí đó, bay theo đường cong và đổi cỡ tới phần tử đích.
  - Bay xong thì xóa phần tử và trả promise.
  - Khi giảm chuyển động, hoặc không có lớp/đích: trả ngay.
- `WinnerReveal` nhận `from`: chữ đi từ vị trí trên quả cầu (FLIP) lên vị trí tiêu đề. Bỏ chớp sáng và blur.
- Scene tự điều khiển chuỗi nhặt. Âm thanh được inject từ `index.vue` (`provide('stageSound')`).

Đã cân nhắc nhưng bỏ:
- Three.js: viết lại toàn bộ, font tiếng Việt phải dùng SDF, rủi ro cao.
- Video dựng sẵn: không đổi được theo tên người.

## Nhịp kịch bản

| Chế độ | Nhịp |
|---|---|
| Một giải | Space: tăng tốc 0,6s, có vệt mờ. Space: hãm liên tục (trớn 0–2s + hãm 3,2s), tích tắc thưa dần, các tick cuối nặng như nhịp tim. Sáng 0,35s → Nhấc → chữ bay lên vị trí tiêu đề (0,9s) → vinh danh. |
| Nhiều giải | Space: hàng ô trống trượt lên, quả cầu quay, tự dừng sau 2,4s. Mỗi tên: khóa (lần đầu hãm liên tục, các lần sau inOut 0,6–1,1s) → sáng → bay vào ô (0,7s) → ô bừng sáng, ting. Đủ ô thì kèn và pháo giấy. Vắng ô n: chỉ nhặt lại ô n. |
| 2 bước | Space: tên tụ thành nhãn bộ phận (1,2s), quả cầu bộ phận quay. Space: hãm, khóa nhãn trúng → nhãn bay lên tiêu đề → DEPT_LOCKED: tên của phòng bung ra (1,4s), các phòng khác mờ. Bước 2 như Một giải. |
| Top 5 | Space: 5 bệ trống. Space dừng: hãm, nhặt lần lượt 5 tên vào 5 bệ → TOP5_READY. Mỗi lần Space: quét qua lại 9–13 bước, nhịp 90→420ms, dừng ở người bị loại → bệ chìm, "Dừng bước". Trận cuối nhịp chậm hơn, có tim đập. Còn 1 người: bệ sáng 0,9s → chữ bay ra giữa → vinh danh. |

## Ràng buộc

- Mặc định 1920×1080, nhưng mọi kích thước theo vh/vw để chiếu được trên LED lớn.
- Dữ liệu mẫu khoảng 300 người, vẫn phải mượt ở 60fps.
- Không bao giờ treo:
  - Mọi promise khóa đều có timeout.
  - Scene bị gỡ (unmount) thì gọi `release()`.
  - Reload giữa chừng thì store tự đưa về trạng thái an toàn như cũ.
