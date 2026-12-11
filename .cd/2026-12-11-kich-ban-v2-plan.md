# Kịch bản v2: kế hoạch triển khai

> Thực thi inline (superpowers:executing-plans). Spec: `.cd/2026-12-11-kich-ban-v2-design.md`.

**Ràng buộc chung**
- Không sửa store, trang admin hay server. Tiếng Việt phải có dấu.
- Kích thước theo vh/vw, `max(px, vh)` chỉ để đặt mức sàn.
- Chạy test bằng PowerShell trong `d:\ca_nhan\tat_nien`: `npx vitest run`.
- Không promise nào được chờ mãi.

**Trọng tâm review**
1. Reload giữa lúc đang nhặt tên.
2. Gỡ scene khi promise khóa đang chờ.
3. Bộ phận chỉ có 1 người.
4. Batch quay bù một ô.
5. Top 5 khôi phục khi nhà vô địch vắng mặt.

### Task 1: `app/utils/sphereMotion.ts` + `tests/sphereMotion.test.ts`
- `planLock(startY, baseTargetY, v0, decelSec, slowSec)` trả về `LockPlan { startY, totalDelta, cruiseSec, decelSec, kind: 'coast' | 'ease' }`.
  - `coast` (khi v0 ≥ 0.8 rad/s): quay đều với v0 trong `cruiseSec`, sau đó hãm power3.out trong `decelSec`. Quãng hãm = v0·decelSec/3. Điểm dừng ≡ baseTargetY (mod 2π), và `0 ≤ cruiseSec < 2π/v0`.
  - `ease`: đi đường ngắn nhất về phía trước, `totalDelta ∈ [0, 2π)`, ease power2.inOut trong `slowSec`.
- `lockAngleAt(plan, tSec)` trả về `{ y, done }`.
- `fitIdleRadius(w, h)`: lấy min(0.36, 0.21·w / (1.04·min(w,h))). Kết quả là 0.36 ở 16:9 và nhỏ hơn ở 4:3.
- `sweepPath(count, startIdx, endIdx, minHops)`: các chỉ số đi qua lại kiểu ping-pong, mỗi bước cách nhau đúng 1, có ít nhất `minHops` bước, phần tử cuối là `endIdx`. Khi count = 2 thì hai chỉ số luân phiên nhau.
- Test viết trước:
  - Vận tốc khi t→0 ≈ v0 (sai lệch dưới 3%).
  - Lúc `done`, y ≡ đích (mod 2π).
  - `cruiseSec` nằm trong khoảng cho phép.
  - Trường hợp `ease` đi đường ngắn nhất.
  - `fitIdleRadius` cho 1920×1080 ≈ 0.36 và 1600×1200 < 0.3.
  - `sweepPath` đúng các tính chất trên.

### Task 2: `useStagePluck` + `flyLabel`
- `useStagePluck()` là singleton, trả về:
  - `state` (reactive): `{ targetId, targetDept, durationSec }`
  - `lastRect`
  - `lockOn(id, durationSec?)` và `lockOnDept(dept)`, kiểu `Promise<PluckRect | null>`
  - `handleLockComplete(rect)`
  - `release()`
- Mỗi lần khóa có timeout 12 giây. Gọi `release()` hoặc khóa mục tiêu mới thì promise đang chờ được trả `null`.
- `flyLabel({ text, from, to, toFontPx, variant })` trả về `Promise<void>`.
- Test với fake timers:
  - Promise được trả khi có `handleLockComplete`.
  - Hết timeout thì trả `null`.
  - `release` trả `null` và xóa mục tiêu.

### Task 3: SphereCanvas
- Thời gian thực (dt, chặn tối đa 50ms). Tốc độ theo rad/giây: quay 3.0, chờ 0.19, chờ khi bị mờ 0.07.
- Vệt mờ khi quay nhanh hơn 1.2 rad/giây.
- Kích thước lấy từ window, không gọi `getBoundingClientRect` ở mỗi khung hình.
- Khóa mục tiêu bằng `planLock` ngay trong vòng vẽ.
  - Khi khóa xong: sáng 0.35s, ghi tên vào danh sách đã nhặt, rồi gọi `onLockComplete(rect)`.
  - Spotlight lúc IDLE vẫn phóng to như cũ và không gọi callback.
- Prop mới:
  - `targetDepartment`, `departmentView`: chế độ tụ tên và nhãn bộ phận.
  - `lockDurationSec`.
- Khi tên bung ra, điểm xuất phát là vị trí nhãn bộ phận.
- Danh sách đã nhặt được xóa khi về IDLE.

### Task 4: Scene + index + sửa lỗi review
- Single và GrandFinale: dùng `lockOn` / `lockOnDept`, nhãn bộ phận bay lên tiêu đề, và `WinnerReveal :from`.
- Batch: ô hiện sẵn từ lúc SPINNING, nhặt từng tên, chữ bay vào ô.
- Top 5:
  - Bệ trống từ lúc SPINNING, nhặt 5 tên.
  - Prop `eliminateSignal`: mỗi lần tăng thì loại 1 người theo `sweepPath`.
  - Khi chuyển trạng thái vào TOP5_ELIMINATING thì tự loại người đầu tiên.
- index:
  - `provide('stageSound')`; nối `useStagePluck` vào SphereCanvas; thêm `#pluck-layer`.
  - Space khi đang TOP5_ELIMINATING thì tăng `eliminateSignal`.
  - Chỉ cho chọn hoặc đổi lượt khi IDLE.
  - Watcher dừng tiếng quay và trống dồn khi trạng thái không còn ở chỗ cần.
  - `fitIdleRadius` cập nhật theo resize.
- Header: các chấm lượt bị vô hiệu khi không IDLE. Dock: ở TOP5_ELIMINATING hiện nút "Loại tiếp".
- Test:
  - Header: chấm bị vô hiệu ở REVEALED.
  - GrandFinale mount ở DEPT_LOCKED hiện tên bộ phận.
  - Batch mount ở REVEALED hiện đủ tên.
  - Top 5: loại từng bước theo tín hiệu, và khôi phục khi nhà vô địch vắng mặt (fake timers).

### Task 5: Âm thanh
- Bus vang (ConvolverNode, IR tạo sẵn 2.4s).
- Tiếng quay: gió và drone, không có beat.
- `playPluck(i)` (Karplus-Strong), `playWhoosh(sec, panFrom, panTo)`, `playLand(i)` (chuông).
- Fanfare: tiếng nổ trầm, hợp âm chuông, lấp lánh.
- Tick cuối nặng hơn. `playHeartbeat`.
- Giữ nguyên tên các API đang dùng và các ô mp3.

### Task 6: Kiểm chứng
- vitest và `nuxi typecheck`.
- Chụp màn hình ở 1080p, 4K và 4:3.
- Không có lỗi console.
