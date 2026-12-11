# Nâng cấp màn sân khấu — Kế hoạch triển khai

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Làm lại lớp trình diễn màn `/` thành show sân khấu theo bản thiết kế, không đổi store/admin.

**Architecture:** Giữ SphereCanvas (Canvas 2D) + overlay Vue + GSAP. Thêm token cỡ chữ theo vh, dock điều khiển ẩn, lower-third quà, component `WinnerReveal` dùng chung cho các màn vinh danh. Quả cầu thêm quán tính, nhịp phóng to, lọc bộ phận thành cầu con, chữ nhân theo chiều cao viewport.

**Tech Stack:** Nuxt 4, Vue 3.5, Pinia, Tailwind v4, GSAP 3, canvas-confetti, Web Audio, Vitest + happy-dom.

**Spec:** `.cd/2026-12-11-nang-cap-san-khau-design.md`

## Global Constraints

- Không sửa `app/stores/*`, `app/pages/admin.vue`, `app/components/admin/*`, `server/*`, `shared/*`, `useStageChannel`, `useStageHotkeys` (chỉ dùng `isCursorHidden`).
- Cỡ chữ/khoảng cách theo `vh`/`vw`; `clamp` chỉ chặn dưới bằng px; không có max px kiểu 1080p.
- Chữ nhỏ nhất trên LED: `--fs-label` (≈2.2vh). Tên người trúng `--fs-hero` (≈11vh). Weight 900 chỉ cho tên người trúng.
- Không màu emerald/green/teal; không gradient đỏ–cam; không emoji.
- Không nút/phím tắt trên LED ngoài `StageControlDock` (ẩn khi không rê chuột, tự hiện khi có `lastError`).
- Mọi phím tắt và lệnh từ `/admin` giữ nguyên hành vi.
- Không thêm dependency.

## Review Focus

- Màn 4K / độ phân giải lạ: chữ quả cầu và overlay phải phóng theo chiều cao → test `sphereFontScale`.
- Tải lại trang giữa chừng (REVEALED, TOP5_READY, DEPT_LOCKED): cảnh hiện ngay đúng trạng thái, không kẹt chờ animation → test mount ở từng trạng thái (stageComponents).
- Vắng mặt Top 5 (quay lại TOP5_ELIMINATING với id đã loại): cột đã loại hiện đúng trạng thái đã loại.
- Bộ phận chỉ 1 người: cầu con 1 điểm vẫn khóa được → `buildFibonacciSphere` n=1 đã có test; `lerpSpherePoint` test t=0/1.
- Tên rất dài (≥30 ký tự): tối đa 2 dòng, không tràn thẻ → `text-wrap: balance` + `overflow-wrap:anywhere`, soi ảnh chụp.

---

### Task 1: Token thiết kế + CSS + pháo giấy

**Files:** Modify `app/assets/css/main.css`, `app/composables/useConfetti.ts`

- [ ] Thêm token `--fs-hero: max(56px, 11vh)`, `--fs-display: max(40px, 6.5vh)`, `--fs-title: max(28px, 4.2vh)`, `--fs-body: max(20px, 2.8vh)`, `--fs-label: max(15px, 2.2vh)`; `--gold`, `--ivory: #FFF8EC`, `--ink-2: rgba(255,255,255,.72)`.
- [ ] Thêm class: `.label-caps` (fs-label, 700, tracking .2em, uppercase, vàng nhạt), `.prize-frame` (nền ngà, viền vàng mảnh, bóng ấm), `.scene-enter/leave` transition (opacity + scale .98, vào 450ms, ra 250ms), `.stage-vignette`.
- [ ] `GALA_COLORS = ['#FFF7D1','#F5D061','#D4AF37','#B8860B','#FFFFFF']`; burst bộ phận dùng cùng bảng.

### Task 2: Helper quả cầu (TDD)

**Files:** Modify `app/utils/fibonacciSphere.ts`; Test `tests/fibonacciSphere.test.ts`

**Produces:** `lerpSpherePoint(a: SpherePoint3D, b: SpherePoint3D, t: number): SpherePoint3D` (lerp rồi chuẩn hóa về mặt cầu đơn vị, giữ `id` của a); `sphereFontScale(viewportH: number): number` = `Math.max(0.7, viewportH / 1080)`.

- [ ] Test: `lerpSpherePoint` t=0 trả a, t=1 trả b, t=0.5 có độ dài 1 (±1e-9); `sphereFontScale(1080)=1`, `(2160)=2`, `(600)=0.7`.
- [ ] Chạy `npx vitest run tests/fibonacciSphere.test.ts` → FAIL, cài đặt, chạy lại → PASS.

### Task 3: SphereCanvas

**Files:** Modify `app/components/stage/SphereCanvas.vue`

**Consumes:** Task 2. **Produces:** prop mới `centerYRatio?: number` (mặc định 0.51). Giữ nguyên các prop khác và hành vi `onLockComplete`.

- [ ] Sprite: chờ `document.fonts.load('700 20px "Be Vietnam Pro"', 'Ấă')` + `document.fonts.ready` trước khi build; build lại khi chiều cao viewport đổi >10% (debounce 300ms). Cỡ chữ cơ sở 17px × `sphereFontScale(h)`, vẽ ở `dpr*1.5` (tối đa 3). Bỏ sprite "gold box"; sprite vàng = chữ vàng có glow, không khung.
- [ ] Sprite mục tiêu riêng cỡ 72px × scale, build khi `targetParticipantId` đổi.
- [ ] Chiều sâu: `depthZ < -0.05` → vẽ hạt vàng bán kính `1.6*scale`, alpha ≤ .35; mặt trước vẽ chữ với alpha `pow(depthNorm, 2.2)`.
- [ ] Quán tính: biến `vel` (rad/frame) tween bằng GSAP: vào SPINNING/SPINNING_PERSON → 0.06 trong 0.6s; vào DECELERATING không có target (batch/two-stage/top5) → về 0.004 trong `decelerationSec*0.55` (ease power3.out) và phát tick theo góc như lock tween; idle 0.0032 (dimmed 0.0012).
- [ ] Nhịp phóng to: lock tween xong → `zoom.t` 0→1 trong 0.75s (power2.out) → mới gọi `onLockComplete`. Khi IDLE spotlight: zoom sau khóa, không callback. Target vẽ bằng sprite lớn, cỡ chữ lerp từ cỡ thường tới `6.5vh`; tên khác alpha × (1 − .75·zoom.t). Target đổi/xóa → zoom.t = 0.
- [ ] Lọc bộ phận: khi `highlightDepartment` có giá trị → tạo `subPoints` = `buildFibonacciSphere(memberIds)`; `morph.t` 0→1 trong 1.4s (power3.inOut). Thành viên: vị trí `lerpSpherePoint(orig, sub, t)`, sprite trắng to hơn 1.25×. Người ngoài: bán kính × (1 + .9t), alpha × (1 − t)². Về null → morph.t về 0 trong 0.6s. Lock-on dùng vị trí đã morph.
- [ ] Tween `centerYRatio` cùng `centerXRatio`/`radiusRatio`.

### Task 4: Âm thanh

**Files:** Modify `app/composables/useSoundEngine.ts` (giữ nguyên tên hàm export, thêm `playCardPop()`, `playEliminationDrop()`).

- [ ] Helper `playBrass(freq, dur, vol, delay)` (2 saw lệch ±6 cent → lowpass mở 700→3200Hz theo envelope, attack 30ms), `playImpact(vol, delay)` (sine 110→40Hz 0.5s + noise highpass 4500Hz decay 1.4s).
- [ ] Spin loop tổng hợp: noise loop qua bandpass 900Hz có LFO 0.45Hz ±450Hz (gió) + bước 125ms: hi-hat mỗi bước, kick mỗi 4 bước, bass pulse mỗi 8 bước; stop = ramp gain về 0 trong 0.25s rồi dừng nguồn.
- [ ] Fanfare 3 cấp dùng `playImpact` + hợp âm brass (batch ngắn, single vừa, finale 2 đợt); card lock = `playCardPop` (pop noise + chime); `playEliminationStep(true)` khi drop dùng `playEliminationDrop` (thud 90→45Hz + tone đi xuống).
- [ ] Giữ cơ chế mp3 tùy chọn.

### Task 5: Khung sân khấu: header, lower-third, dock, index

**Files:** Modify `StageHeader.vue`, `StagePrizeBanner.vue`, `app/pages/index.vue`; Create `app/components/stage/StageControlDock.vue`

**Produces:** `StageControlDock` props `{ visible: boolean }`, emits `space | confirm | reject | rejectCard(i:number) | nextRound | toggleFullSphere | toggleMute`; label nút chính theo trạng thái: IDLE "Bắt đầu quay", SPINNING* "Dừng", DEPT_LOCKED/TOP5_READY "Tiếp tục"; REVEALED: "Xác nhận", "Vắng mặt" (+ "Vắng #n" mỗi thẻ khi batch); IDLE: "Toàn cầu", "Lượt tiếp →" khi xong lượt; icon tiếng; hiển thị `store.lastError`. `StagePrizeBanner` = lower-third tuyệt đối góc dưới trái.

- [ ] Header: theo spec mục 5 (giữ text "AN CƯỜNG", `img[src="/logo.webp"]`, "{n} người"); mờ `opacity .55` khi status ≠ IDLE.
- [ ] index.vue: bỏ footer phím tắt + banner lỗi; thêm dock (`visible = !isCursorHidden || !!store.lastError`); overlay là lớp `absolute inset-0`, các cảnh bọc `<Transition name="scene">`; thêm vignette siết khi DECELERATING*.
- [ ] Bảng vị trí cầu `(x, y, r)`: IDLE `.69/.54/.36`; IDLE full `.5/.54/.43`; spotlight `.5/.5/.40`; two-stage DEPT_LOCKED/SPINNING_PERSON/DECELERATING_PERSON `.5/.62/.27`; còn lại `.5/.53/.38`. Dimmed: REVEALED, TOP5_*, batch DECELERATING.

### Task 6: Màn chờ (PrizeShowcase)

**Files:** Modify `app/components/stage/PrizeShowcase.vue` (emits giữ nguyên để không vỡ index).

- [ ] Cột trái ≤44vw, không nền mờ: `label-caps` tier → tên quà `--fs-display` gradient vàng → hàng (khung `prize-frame` 30vh + badge "×n giải") → meta "Trị giá …đ · Còn x/n giải · N ứng viên" (`--fs-body`).
- [ ] Lượt xong: "ĐÃ TRAO GIẢI" + danh sách tên (trắng) / bộ phận (mờ). Bỏ nút.
- [ ] Spotlight: ẩn cột trái, băng tên dưới giữa (tên `--fs-display`, bộ phận `--fs-body`). Full-sphere: chỉ nhãn quà trên cùng.
- [ ] Giữ cảnh báo chưa có danh sách (restyle, không emerald).

### Task 7: WinnerReveal + Giải Ba + Giải Nhì

**Files:** Create `app/components/stage/WinnerReveal.vue`; Modify `SingleSlotStage.vue`, `GrandFinaleStage.vue`

**Produces:** `WinnerReveal` props `{ label: string; name: string; department: string; grand?: boolean }`; tự chạy timeline GSAP khi mount (chớp sáng radial, tên scale .6→1 + blur 14px→0, bộ phận lên sau .3s), có nền tối radial + sunburst.

- [ ] Single: SPINNING/DECELERATING chỉ lower-third; REVEALED → `WinnerReveal label="CHÚC MỪNG TRÚNG GIẢI"`.
- [ ] Two-stage: nhãn bước dưới header ("BƯỚC 1/2 · TÌM BỘ PHẬN MAY MẮN" / "BƯỚC 2/2 · TÌM CHỦ NHÂN GIẢI THƯỞNG"); DEPT_LOCKED + bước 2: khối tên bộ phận ở 12–28vh (`label-caps` "BỘ PHẬN MAY MẮN" + tên `--fs-display` + "N người"); REVEALED → `WinnerReveal label="VINH DANH CHỦ NHÂN" grand`. Giữ timer 2200ms và emit callback như cũ; bỏ mọi nút.

### Task 8: Khuyến khích (BatchDrawStage)

**Files:** Modify `app/components/stage/BatchDrawStage.vue` (props/emits giữ nguyên).

- [ ] Bỏ decoy interval. SPINNING (không redraw): chỉ lower-third. DECELERATING/REVEALED: hàng 3–4 thẻ đặc (`#16030a` 92%, viền vàng mảnh) ở giữa; thẻ chưa chốt hiện "?" mờ.
- [ ] Mỗi thẻ chốt cách 900ms: div sao băng bay từ tâm màn tới tâm thẻ (0.4s, power2.in) → thẻ hiện tên (`max(30px,4.6vh)` cho 4 thẻ, `5.2vh` cho 3) + bộ phận, flash; gọi `onCardLocked`. Thẻ cuối +400ms → `completeDeceleration` + `onBatchComplete`.
- [ ] Redraw thẻ #n: chỉ thẻ đó về "?" rồi sao băng mới.

### Task 9: Giải Nhất (Top5FinaleStage)

**Files:** Modify `app/components/stage/Top5FinaleStage.vue` (props/emits giữ nguyên).

- [ ] 5 cột ngang (mỗi ~17vw × 50vh), tên `max(28px,4.2vh)` tối đa 2 dòng, bộ phận `--fs-body`; nón đèn từ trên. Entrance trong `watch(..., { flush: 'post' })` / `onMounted` (sửa lỗi cũ).
- [ ] Loại: cột đang được quét sáng + scale 1.03; bị loại: `translateY(5vh)`, grayscale, opacity .2, nhãn "DỪNG BƯỚC". Giữ logic hop/timer hiện có.
- [ ] REVEALED: cột thắng sáng 900ms rồi `WinnerReveal label="VINH DANH NHÀ VÔ ĐỊCH" grand`; mount thẳng ở REVEALED thì hiện reveal ngay. Nhãn TOP5_READY: "CHUNG KẾT GIẢI NHẤT · 5 ỨNG VIÊN". Bỏ emoji, bỏ nút.

### Task 10: Test + kiểm tra hình

**Files:** Modify `tests/stageComponents.test.ts`

- [ ] Đổi kỳ vọng `'BẮT ĐẦU LOẠI TRỪ'` → `'5 ỨNG VIÊN'`; các chuỗi khác giữ nếu còn đúng. Thêm test `StageControlDock` ở REVEALED batch có nút "Vắng #1".
- [ ] `npm test` → toàn bộ PASS; `npx nuxi typecheck` không lỗi mới.
- [ ] Chạy lại script chụp (1920×1080 và 3840×2160) và soi: không chồng chữ, không che, không lỗi console.
