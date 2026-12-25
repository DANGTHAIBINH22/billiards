# T-008: Chơi ở góc nhìn người thật: cầu tay, tự đẩy cơ, hình và tiếng như quán bida

| Status | Quy mô | Ngày tạo | Cập nhật | Liên quan |
|---|---|---|---|---|
| Done | L | 2026-12-24 | 2026-12-24 | T-001, T-002, T-006, T-007 |

> ID truy vết: yêu cầu `T-008.R1`, business rule `T-008.BR1`, tiêu chí `T-008.AC1`.
> Nguồn: khảo sát code của session này, ba agent nghiên cứu (cầu tay; cách đánh và góc nhìn; đồ họa và âm thanh), và một bản thử cầu tay dựng ngoài repo.

## 1. Nghiệp vụ

### 1.1 Bối cảnh & mục tiêu
- **Vấn đề:** giả lập đúng về đường bi nhưng cảm giác chơi chưa thật. Cơ lơ lửng, không có tay; mắt đặt ở chỗ không ai đứng; cú đánh là kéo thanh lực rồi xem hoạt ảnh; không có tiếng.
- **Ai được lợi:** người chơi và người học. Tư thế, cầu tay và nhịp đẩy cơ là phần khó nhất của bida mà game hiện không thể hiện.
- **Thành công khi:** người chơi đi hết một ván ở góc nhìn của chính mình (đứng ngắm, cúi xuống, đặt cầu tay, nhấp cơ, đẩy cơ, nhìn bi chạy, nghe tiếng) mà không cần mở bảng điều khiển.

### 1.2 Khảo sát option hiện có
| Option | Quyết định | Lý do |
|---|---|---|
| Góc nhìn 3D, Trên | Giữ | Dùng để tính thế và cho bài học |
| Sau cơ, Đứng chơi | Gộp thành "Người chơi" | Cả hai đều không phải vị trí mắt thật; thay bằng đứng ↔ cúi |
| Ngắm má, bi cái trong suốt | Giữ, là công cụ tập | Mắt cao 10 cm, thấp hơn tư thế thật |
| Ô điểm chạm (áp phê) | Thêm bản nhỏ ở góc nhìn người chơi | Cần chỉnh nhanh khi đang cúi |
| Thanh hướng cơ, nút ± | Giữ trong bảng | Bàn phím, chỉnh chính xác |
| Thanh lực, nút Bắn | Giữ | Bài học, cú mẫu, người không kéo chuột được |
| Lực phá | Giữ | Đã đúng lúc từ T-007 |
| Gậy nhảy, độ nâng | Giữ | Cơ và cầu tay phải nâng theo |
| Nhãn góc, má bi; đường bi; thẻ phân tích | Gom vào "Mức trợ giúp" | Đang bật sẵn, bàn thật không có |
| Ngắm bi vào lỗ (tự ngắm), chip má bi | Giữ trong bảng | Công cụ tập |
| Gọi lỗ, push-out | Giữ | Luật chơi |
| Quay chậm | Giữ, thêm vào xem lại | Hữu ích nhất khi xem lại |
| Xếp bi, công cụ bi, chia sẻ, hoàn tác | Giữ trong bảng | Không thuộc lúc đang đánh |

### 1.3 Phạm vi
| In scope | Out of scope |
|---|---|
| Góc nhìn "Người chơi": đứng, cúi, đi vào cú đánh | Đối thủ máy |
| Bàn tay cầu: hở, khép, tì băng, kê cao; găng; tay thuận trái | Thân người, tay sau, nhân vật thứ hai |
| Tự đẩy cơ bằng chuột và cảm ứng; cơ theo tay, có ra ngọn | Kính VR, tay cầm |
| Mức trợ giúp: Thật / Ngắm / Đầy đủ | Bi cong khi dốc cơ, tạch cơ, lơ (vật lý mới) |
| Nỉ, băng, lỗ, bi, đèn, bóng đổ, phòng | Bloom, độ sâu trường ảnh, texture quét từ ngoài |
| Âm thanh tổng hợp bằng code | Nhạc nền, giọng nói |
| Xem lại cú vừa đánh | Lưu, xuất video |
| Ba mức chất lượng, tự chọn theo máy | Đổi framework, WebGPU |

### 1.4 Yêu cầu / User stories
| ID | Là (actor) | Tôi muốn | Để |
|---|---|---|---|
| T-008.R1 | Người chơi | nhìn bàn từ mắt mình, đứng rồi cúi xuống sát cơ | ngắm như ở bàn thật |
| T-008.R2 | Người chơi | thấy tay mình làm cầu, chọn hở hoặc khép | tập đúng tư thế và thấy cơ trượt qua tay |
| T-008.R3 | Người chơi | tự kéo và đẩy cơ, nhấp thử trước khi đánh | lực do tay mình tạo ra |
| T-008.R4 | Người chơi | tắt hết trợ giúp | chơi như thật |
| T-008.R5 | Người chơi | nghe tiếng cơ, bi, băng, lỗ | biết cú đánh mạnh nhẹ bằng tai |
| T-008.R6 | Người chơi | bàn, bi, đèn trông thật khi nhìn sát mặt nỉ | không bị "đồ họa game" kéo ra ngoài |
| T-008.R7 | Người chơi | xem lại cú vừa đánh từ góc khác, chậm lại | hiểu vì sao đạt hoặc trượt |
| T-008.R8 | Người học | bài học chạy đúng như cũ | cú mẫu và chấm điểm vẫn tin được |
| T-008.R9 | Người dùng điện thoại | game vẫn mượt | chơi được trên máy của mình |

### 1.5 Business rules
- **T-008.BR1:** Cầu tay, độ dốc cơ và camera chỉ là hình. Chúng không làm đổi kết quả cú đánh; hướng, lực, điểm chạm vẫn là ba thứ duy nhất đi vào vật lý. *(Độ dốc cơ đã vào cú đánh từ ADR-0004.)*
- **T-008.BR2:** Từ lúc nắm cơ tới lúc bi dừng, hướng cơ bị khóa.
- **T-008.BR3:** Đẩy cơ bằng tay luôn có đường thay thế không cần kéo (thanh lực + nút Bắn, phím Space).
- **T-008.BR4:** Bài học mặc định dùng thanh lực. Cú mẫu và cú bắn bằng nút dùng đúng con số lực, không qua tay.
- **T-008.BR5:** Mức "Thật" không hiện gì mà bàn thật không có: không đường ngắm, không nhãn góc, không đường dự đoán; phân tích chỉ hiện sau khi bi dừng.
- **T-008.BR6:** Tôn trọng `prefers-reduced-motion`: không có chuyển động camera tự động, thay bằng mờ dần ngắn. Không rung, không lắc đầu ở bất kỳ mức nào.
- **T-008.BR7:** Không tải gì từ origin khác lúc chạy. Thư viện thêm vào phải nằm trong `vendor/`, đúng phiên bản r160.

### 1.6 Luồng một cú đánh
```mermaid
stateDiagram-v2
    [*] --> Dung: tới lượt
    Dung: Đứng ngắm (nhìn quanh, gọi lỗ, đặt bi cái)
    Cui: Cúi (cầu tay trên nỉ, chỉnh mịn, chọn điểm chạm)
    Nam: Nắm cơ (khóa hướng, nhấp thử)
    Danh: Chạm bi, ra ngọn
    Nhin: Giữ đầu, nhìn bi chạy
    Dung --> Cui: bấm Cúi / phím C
    Cui --> Dung: Esc / phím C
    Cui --> Nam: giữ chuột hoặc vùng ngón cái
    Nam --> Cui: thả tay, Esc (hủy)
    Nam --> Danh: đẩy qua điểm chạm
    Cui --> Danh: nút Bắn / Space (lực trên thanh)
    Danh --> Nhin
    Nhin --> Dung: bi dừng
```

## 2. Acceptance criteria
| ID | Yêu cầu | Given | When | Then |
|---|---|---|---|---|
| T-008.AC1 | R1 | Góc "Người chơi", đang cúi | đo camera | mắt cao 0,18–0,26 m trên nỉ, sau bi cái 0,58–0,78 m; thấy cả bi cái, bi mục tiêu của thế "Cắt 30°" và bàn tay |
| T-008.AC2 | R1 | Vừa đánh xong | bi đang chạy | mắt đứng yên cho tới khi bi dừng hoặc người chơi đứng dậy (hiện camera chạy theo bi cái) |
| T-008.AC3 | BR2 | Cơ đang kéo về, đẩy tới hoặc bi đang chạy | bấm A/D, mũi tên, kéo thanh hướng | hướng cú đánh không đổi (hiện vẫn đổi) |
| T-008.AC4 | R2 | Bốn kiểu cầu tay, ba độ cao điểm chạm (trô, giữa, cule) | dựng bàn tay | trục cơ cách bề mặt da 0–3 mm ở chỗ tựa và không xuyên qua ngón nào quá 1 mm; đầu ngón nằm trên mặt tựa, sai không quá 2 mm |
| T-008.AC5 | R2 | Đang cúi | đổi hở ↔ khép | bàn tay đổi kiểu trong không quá 0,5 s, lựa chọn được nhớ cho lần sau |
| T-008.AC6 | R2 | 200 vị trí bi cái và hướng đánh ngẫu nhiên, có bi khác trên bàn | chọn cầu tay tự động | không cầu tay nào nằm trong băng, trong lỗ hay đè lên bi; gần băng thì chuyển sang tì băng |
| T-008.AC7 | R2 | 72 hướng quanh bàn, bi cái giữa bàn và sát băng | đặt cơ | thân cơ không cắt thành băng (hiện cơ nằm ngang, đi xuyên qua băng) |
| T-008.AC8 | R3 | Chuỗi mẫu chuyển động tay dựng sẵn | tính lực | tốc độ đẩy đều cho đúng tốc độ bi theo công thức, sai không quá 2%; không phụ thuộc tần số mẫu 60 hay 1000 Hz |
| T-008.AC9 | R3 | Nắm cơ, đẩy tới nhưng dừng trước bi; hoặc thả tay; hoặc chạm ngón thứ hai | kết thúc động tác | không có cú đánh nào |
| T-008.AC10 | R3 | Đã đánh bằng tay | xem thông báo sau cú đánh | có lực thật đã phát ra, theo cùng thang 1–100 |
| T-008.AC11 | BR3, BR4 | 10 bài học | chạy test bài học | mọi cú mẫu cho kết quả như trước, từng chữ số |
| T-008.AC12 | R4, BR5 | Mức "Thật" | ngắm một cú | không có đường ngắm, nhãn hay số dự đoán nào trên màn hình trước khi bi dừng |
| T-008.AC13 | R5 | Cú phá 9 bi | nghe và ghi lại lịch phát | mỗi va chạm phát đúng thời điểm vật lý (sai không quá 5 ms), không quá 14 tiếng cùng lúc, có nút tắt tiếng |
| T-008.AC14 | R6 | Ảnh chụp từ mắt người chơi, trước và sau | so sánh | bi phản chiếu đèn dài và mặt nỉ; lỗ có chiều sâu; băng không ăn vào bi; nỉ xanh đậm chứ không bạc |
| T-008.AC15 | R7 | Vừa đánh xong ở chế độ luyện tập hoặc ván đấu | bấm "Xem lại" | cú đánh phát lại đúng y vị trí cuối, từ góc trên băng, chậm 1/2 |
| T-008.AC16 | R9 | Ba mức chất lượng | đo trên máy này ở 1440×900 | mức cao không quá 16 ms mỗi khung (p95); mức thấp không quá 60% thời gian của mức cao |
| T-008.AC17 | R9 | Mở trang lần đầu | đo dung lượng thêm so với hiện tại | không quá 1,2 MB sau nén |
| T-008.AC18 | R8 | Repo sau thay đổi | `npm test` trên Node 20 và 22 | 0 fail |
| T-008.AC19 | R1–R9 | Trình duyệt 1440×900 và 375×812 | đi hết một cú ở góc người chơi, một bài học, một ván 9 bi tới cú phá | không lỗi console, không tràn ngang, nút chạm từ 44 px |
| T-008.AC20 | BR6 | Bật `prefers-reduced-motion` | cúi, đứng, xem lại | không có chuyển động camera liên tục |

## 3. Thiết kế

### 3.1 Impact analysis
| Khu vực | File / module | Ảnh hưởng |
|---|---|---|
| Bàn tay (mới) | `js/hand/rig.js`, `js/hand/bridge.js`, `tools/bake-hand.mjs`, `assets/hand/*.bin` | Khung xương, tư thế, chọn và đặt cầu tay; công cụ tính sẵn lưới; dữ liệu lưới |
| Người chơi (mới) | `js/player/stance.js`, `js/player/stroke.js`, `js/player/cue-pose.js` | Mắt đứng / cúi; tay đẩy → tốc độ; độ dốc cơ, kéo, ra ngọn |
| Âm thanh (mới) | `js/audio.js` | Tổng hợp tiếng, lập lịch theo thời gian vật lý |
| Xem lại (mới) | `js/replay.js` | Lưu thế đầu và cú đánh, phát lại bằng chính engine |
| Chất lượng (mới) | `js/quality.js` | Đo khung hình, chọn mức |
| Hình | `js/table.js`, `js/env.js`, `js/balls.js`, `js/cue.js` | Nỉ, băng, lỗ, đèn, phản chiếu, phòng, thân cơ |
| Vật lý | `js/physics.js` | Chỉ thêm trường tốc độ vào sự kiện băng và rơi lỗ. Không đổi chuyển động |
| Điều phối | `js/main.js`, `gia-lap/index.html`, `css/style.css` | Gắn các module; góc nhìn mới; mức trợ giúp; bảng cài đặt |
| Thư viện | `vendor/RectAreaLightUniformsLib.js` | Tải thêm 1 file (xem mục 6) |
| Deploy | `Dockerfile`, `.github/workflows/deploy_vm.yml` | Copy thêm `assets/` |
| Test | `tests/hand.test.js`, `stroke.test.js`, `stance.test.js`, `cue-pose.test.js`, `audio.test.js`, `replay.test.js` | Mới |
| Tài liệu | `docs/adr/ADR-0003-ban-tay-dung-bang-code.md` | Mới |

Không đụng: `js/contact.js`, `js/aim.js`, `js/rules.js`, `js/racks.js`, `js/lesson.js`, định dạng scenario, trang chính, trang bài.

### 3.2 Giải pháp

**Bàn tay.** Bản thử đã chứng minh hướng này: khung xương 5 ngón theo kích thước tay người, bọc bằng trường khoảng cách trơn, rồi tạo lưới. Ngón tự gập tới khi đầu ngón chạm mặt tựa. Tạo lưới mất 1–1,8 s trên máy phát triển nên phải tính sẵn: `tools/bake-hand.mjs` xuất mỗi kiểu cầu tay thành một file nhị phân, kèm trọng số xương để lúc chạy còn nâng hạ mu bàn tay theo điểm chạm. Đổi kiểu bằng cách nhấc tay, thay lưới, đặt xuống. Tay thuận trái là ảnh gương. Găng là một lớp màu và độ nhám khác trên cùng lưới.

**Bốn kiểu cầu tay.**

| Kiểu | Dáng | Khi nào |
|---|---|---|
| Hở | Ngón cái ép sát ngón trỏ thành rãnh V, cơ nằm trong rãnh; gót tay và ba ngón còn lại xòe trên nỉ | Mặc định; thấy trọn thân cơ |
| Khép | Ngón cái chạm ngón giữa, cơ nằm trên hai ngón, ngón trỏ vòng qua cơ | Phá bi, trô mạnh |
| Tì băng | Ngón áp út và út tì trên băng, ngón giữa vươn xuống nỉ | Bi cái cách băng phía sau khoảng 8–15 cm |
| Kê cao | Các đầu ngón chống đứng, rãnh V cao hơn bi cản | Có bi nằm dưới tay |

Mu bàn tay nâng cao khi cule, hạ thấp khi trô. Mặc định chọn tự động theo thế bi; giữa bàn thì theo lựa chọn hở / khép của người chơi. Khoảng cách tay tới bi cái 15–25 cm; quãng kéo cơ không được dài hơn khoảng này, nếu không đầu cơ tụt ra sau bàn tay. Thân cơ to dần (12,6 lên 25 mm) nên vòng ngón trỏ ở kiểu khép phải nới theo khi cơ trượt.

**Cơ.** Độ dốc nhỏ nhất để thân cơ vượt mặt thành băng cộng khe hở, thường 2–5°. Dốc này chỉ là hình (BR1). Khi đánh, cơ đi theo tay hoặc theo lực: quãng kéo về dài theo lực, rồi ra ngọn khoảng 14 cm qua chỗ bi cái thay vì biến mất.

**Đẩy cơ.** Giữ chuột trái (hoặc phím F; trước T-012 là phím S) để nắm cơ, hướng bị khóa, di chuyển dọc điều khiển cơ. Trên điện thoại dùng một vùng ngón cái ở mép. Lực lấy từ độ dốc của quãng đẩy trong 80 ms cuối:

$$v = v_{\max}\left(\frac{s}{s_1}\right)^{0.85},\quad v \in [0.4,\ v_{\max}]$$

với $v_{\max}$ là 7, 10,5 (phá) hoặc 5,5 m/s (gậy nhảy); $s_1$ là 3000 px/s cho chuột, 1800 px/s cho cảm ứng, nhân với độ nhạy người dùng chỉnh. Đây là giá trị khởi đầu, sẽ chỉnh khi chơi thử. Lệch ngang bị bỏ qua. `state.shot.power` vẫn là lực dự định; lực phát ra lưu riêng.

**Mắt.** Đứng: cao khoảng 0,77 m trên nỉ. Cúi: khoảng 0,21 m, sau bi cái khoảng 0,66 m. Đi vào cú đánh dài 0,7 s dọc đường ngắm. Góc nhìn dọc mặc định 38° khi cúi, 50° khi đứng, có thanh chỉnh; màn dọc tính từ góc ngang.

**Hình, theo thứ tự đáng làm.**
1. Nỉ: hiện màu nền quá tối nên ánh phản xạ trắng lấn át và mặt bàn bị bạc. Đổi vật liệu, thêm vân dệt.
2. Phản chiếu: nướng môi trường từ chính căn phòng của mình thay cho phòng mẫu.
3. Bóng của bi tính trực tiếp trong shader nỉ, theo đèn dài 2,1 m.
4. Băng: đáy đang nhô vào bàn hơn mép 14 mm nên bi sát băng bị chìm vào. Vẽ lại đúng chiều, mép tròn ở độ cao vật lý 36,3 mm.
5. Lỗ: hiện là đĩa đen dán trên nỉ. Khoét thật, có miệng da và lòng lỗ.
6. Đèn dài bằng `RectAreaLight`; bi phản chiếu vệt đèn và mặt nỉ; bi nhận bóng của cơ và tay.
7. Phòng: tường, đèn tường, bàn thứ hai ở xa để nền không đen.

**Âm thanh.** Tất cả tổng hợp bằng Web Audio, không file mẫu. Tiếng bi theo độ dài va chạm Hertz của chính engine (0,5 ms ở 0,3 m/s, 0,25 ms ở 10 m/s). Mỗi tiếng được hẹn giờ theo `e.t`, không theo khung hình, nếu không cú phá dồn thành một tiếng.

**Chia việc.** Bốn mảng độc lập giao cho bốn agent chạy song song, mỗi agent chỉ sửa file của mình: (A) bàn tay, (B) mắt, cơ, đẩy cơ, (C) hình và chất lượng, (D) âm thanh, xem lại, trường sự kiện. Tôi giữ `js/main.js`, `gia-lap/index.html`, `css/style.css` và ghép. Sau đó `qa-verifier` và `ui-verifier` kiểm độc lập.

### 3.3 Phương án đã cân nhắc
| Phương án | Ưu | Nhược | Chọn? |
|---|---|---|---|
| Bàn tay dựng bằng code, tính sẵn | Không vướng giấy phép; tạo đúng tư thế bida; đã thử và ra dáng | Da kém chi tiết hơn bản quét; phải tự chỉnh dáng | ✅ |
| Dùng mô hình tay WebXR `generic-hand` (MIT, 25 khớp, 94 KB). Agent nghiên cứu khuyên hướng này, khi chưa thấy bản thử | Khớp ngón chuẩn, có sẵn trọng số xương | Phải tải file ngoài và thêm GLTFLoader; vẫn tự tạo dáng; dễ bóp méo ở chỗ gập sâu của kiểu khép; chưa ai mở file để xem | Dự phòng nếu dáng tay không đạt AC4 hoặc bạn không ưng ảnh |
| Tạo lưới ngay lúc chạy | Không cần file dữ liệu | Chờ 1–2 s trên máy mạnh, lâu hơn trên điện thoại | |
| Bỏ hẳn thanh lực, chỉ đẩy tay | Thật hơn | Hỏng cú mẫu, không dùng được bằng bàn phím | |
| Bloom, độ sâu trường ảnh | Đẹp ảnh chụp | 2–5 ms mỗi khung trên điện thoại, thêm nhiều file | Để sau |

### 3.4 Hợp đồng giữa các module
```js
// js/player/stroke.js (thuần, không DOM)
createStroke({ top, inputTop, exponent, windowMs })   // -> { grip(t), move(t, dy), release(t), pull, state }
// move() trả { strike: true, speed } đúng một lần khi đẩy qua điểm chạm

// js/player/cue-pose.js (thuần)
cueElevation(cue, angle, table)                       // -> rad, dốc nhỏ nhất để vượt băng
// js/player/stance.js (thuần)
eyeFor(stance, cue, angle, opts)                      // -> { pos, look, fov }
// js/hand/bridge.js
chooseBridge(balls, angle, preferred)                 // -> { kind: 'open'|'closed'|'rail'|'raised', distance, height }

// Sự kiện vật lý, trường thêm
{ type: 'cushion', ..., speed }   { type: 'pocket', ..., speed }

// localStorage['bida.play.v1']
{ v: 1, assist: 'real'|'aim'|'full', bridge: 'open'|'closed', glove, hand: 'right'|'left', skin, fov, sensitivity, volume, quality: 'auto'|'low'|'medium'|'high' }
```

### 3.5 Edge cases & rủi ro
- **Dáng tay là rủi ro lớn nhất.** Mắt người rất nhạy với bàn tay sai. AC4 chỉ đo hình học; phần "trông thật" phải nhìn ảnh, và cần bạn duyệt ảnh trước khi deploy.
- **Hiệu năng điện thoại chưa đo được.** Mọi chi phí GPU trên điện thoại là ước lượng. Mức thấp phải đủ nhẹ để bằng hoặc nhẹ hơn bản hiện tại.
- **Cảm giác đẩy cơ** không kiểm được bằng test. Các hằng số là điểm khởi đầu, cần bạn chơi thử và chỉnh.
- **Đánh tay khó đạt bài học hơn:** cú mẫu chỉ chắc chắn đạt trong ±2 nấc lực. Vì vậy bài học giữ thanh lực làm mặc định.
- **Khóa con trỏ chuột** không có trên mọi trình duyệt. Phải chạy được khi không có.
- **`main.js` đã 1510 dòng.** Phần mới nằm trong module riêng; `main.js` chỉ gắn nối.
- **Cơ dốc nhưng vật lý coi là ngang.** Áp phê khi dốc cơ ngoài đời làm bi cong; engine chưa có. Không tạo cảm giác đã mô phỏng điều đó.
- **Đổi thứ tự góc nhìn:** phím 3, 4 hiện là "Sau cơ" và "Đứng chơi" sẽ thành cúi và đứng.

## 4. Thay đổi thực tế
| File | Thay đổi | Yêu cầu |
|---|---|---|
| `js/hand/rig.js`, `js/hand/bridge.js`, `js/hand/hand.js` | Khung xương, chọn chỗ đặt tay, vẽ bàn tay (găng, màu da, tay áo, đổi kiểu trong 0,42 s) | R2 |
| `tools/*.mjs`, `assets/hand/*.bin` | Công cụ tính sẵn lưới và kết quả, xem ADR-0003 | R2, R9 |
| `js/player/stance.js`, `cue-pose.js`, `stroke.js`, `settings.js` | Mắt đứng / cúi, độ dốc cơ theo đúng mặt băng, tay đẩy → tốc độ, cài đặt được nhớ | R1, R3 |
| `js/player/body.js` | Gộp mắt, tay, cơ thành người chơi; chỉ là hình (BR1) | R1, R2 |
| `js/audio.js`, `js/replay.js` | Tiếng tổng hợp theo giờ vật lý; xem lại bằng chính engine | R5, R7 |
| `js/physics.js` | Thêm `speed` vào sự kiện băng và rơi lỗ, không đổi chuyển động | R5 |
| `js/table.js`, `env.js`, `balls.js`, `cue.js`, `shading.js`, `quality.js` | Nỉ, băng, lỗ khoét thật, đèn dài, phản chiếu, phòng, ba mức chất lượng | R6, R9 |
| `js/main.js`, `gia-lap/index.html`, `css/style.css` | Góc "Người chơi", thanh chơi, mức trợ giúp, cài đặt, xem lại; sửa hai lỗi: camera chạy theo bi cái sau khi đánh, và hướng cơ vẫn đổi được trong lúc đánh | R1–R7 |
| `Dockerfile`, `nginx.conf`, `.github/workflows/deploy_vm.yml` | Đưa `assets/` lên máy chủ, nén file `.bin` | R9 |
| `tests/*.test.js` (10 file mới) | Bàn tay, mắt, cơ, cú đẩy, tiếng, xem lại, cài đặt, chất lượng, hình băng | AC4–AC18 |

**Khác với thiết kế ban đầu:**
- Không có vùng ngón cái riêng trên điện thoại: cả mặt bàn là vùng đánh. Kéo ngang là chỉnh hướng, kéo về rồi đẩy tới là đánh. Chuột và cảm ứng dùng chung một cử chỉ.
- Chuột không giữ nút thì không chỉnh hướng: làm vậy hướng sẽ lệch mỗi lần đưa chuột tới nút bấm.
- Bi cái dính băng mà chạm giữa bi thì cơ dốc khoảng 37°: hình học bắt buộc vậy, nên game giữ đúng và nhắc chạm cao hơn thay vì vẽ cơ phẳng xuyên băng.
- Có bi nằm sát ngay sau bi cái thì không vẽ tay và có lời nhắc: không tư thế nào vừa.

**Sửa sau ba lần kiểm tra độc lập:**
| Lỗi | Cách sửa |
|---|---|
| Lưới tay có vệt dài (tràn số 16 bit) | Nới hộp và chặn biên trong `tools/bake-hand.mjs` |
| Tay lún vào bi, vào băng; cầu khép không khép | Viết lại `bridge.js`: đo bằng đúng khung xương sẽ vẽ, theo hình băng thật; khuỷu tay nâng được |
| Tính dáng tay ghi đè bảng dáng gốc, khuỷu quay dần | Làm trên bản sao; có test chặn |
| Mức "Thật" lộ bi sắp chạm ở 10-ball | Bi gọi là bi mục tiêu hoặc bi người chơi chạm chọn, không lấy từ dự đoán |
| Xem lại: không bấm được sau cú thắng, phát lại cú của bàn cũ | `startReplay` nhận trạng thái hết ván; `recorder.clear()` khi xếp bàn mới |
| Ngón trỏ lấn vào bi cái ở cầu ngắn; tay kẹt ở cầu 9 cm sau một thế chật | Tính cả bi cái khi kiểm va chạm; trở về độ dài thường ngay khi đủ chỗ |
| Tay treo ngoài góc bàn; không kê được tay sau bi nằm cách 10–18 cm, hoặc trước miệng lỗ | Lòng bàn tay phải nằm trên bàn; cầu kê cao vươn tới 32 cm; được để một ngón trên miệng lỗ |
| Thẻ sau cú mẫu ghi góc cắt của hướng ngắm cũ | `shoot()` tính lại đường ngắm nếu đã cũ |
| Cú đẩy ngắn, nhanh bị đọc yếu | `stroke.js` bỏ điểm quay đầu, nhận từ hai mẫu |
| Điện thoại: thông báo, thẻ, bảng đè nhau; nút dưới 44 px | `css/style.css` |

- Kiểu tì băng hiếm khi được chọn: sát băng, cầu hở đặt ngay trên mặt băng thường vừa hơn.

## 5. Verification
| AC | Cách kiểm | Kết quả | Bằng chứng |
|---|---|---|---|
| AC1 | Agent giao diện đo trong trình duyệt | Đạt | Lần kiểm 1 |
| AC2 | Đo vị trí mắt trong lúc bi chạy | Đạt | Mắt dịch 0 m qua 236 khung hình, bi cái đi 1,34 m |
| AC3 | Bấm phím và kéo thanh hướng trong lúc nắm cơ, đánh, bi chạy | Đạt | Hướng lệch 0 |
| AC4 | Đo trên lưới đã uốn | Đạt | Khe −0,10 đến 2,25 mm; 0/1276 đầu ngón lệch quá 2 mm |
| AC5 | Đổi kiểu trong trình duyệt | Đạt | 0,43 s, được nhớ |
| AC6 | Năm bộ 300–400 bàn ngẫu nhiên | Đạt | Tay vào bi nhiều nhất 2,0 mm, vào băng 0. Số thế không kê được tay: 0,2% trên bàn 9 bi, 2,2% khi dính băng |
| AC7 | 1152 trường hợp trong trình duyệt, cộng test | Đạt | Không cắt mặt băng nào |
| AC8 | Test và mẫu chuyển động số nguyên pixel | Đạt một phần | Đẩy đều đạt 2%; đẩy rất chậm lệch tới 3,5% do làm tròn pixel; cú 30–45 px rất nhanh bị đọc yếu hơn |
| AC9 | Dừng trước bi, thả tay, ngón thứ hai, Esc | Đạt | Không có cú đánh nào |
| AC10 | Thẻ sau cú đánh | Đạt | Lần kiểm 1 |
| AC11 | So 20 cú với bản HEAD | Đạt | 20/20 giống hệt |
| AC12 | Xoay hướng một vòng ở mức "Thật", 9 và 10 bi | Đạt | Không lộ dự đoán |
| AC13 | Ghi lịch phát tiếng của cú phá | Đạt | Riêng xem lại chậm lệch 7–10 ms, chấp nhận |
| AC14 | So ảnh trước và sau | Đạt | Lần kiểm 1 |
| AC15 | Xem lại ở luyện tập, bài học, ván vừa thắng | Đạt | Vị trí cuối giống hệt |
| AC16 | 120 khung, 1440×900, DPR 2, có `readPixels` | Đạt | p95: cao 10,0 ms, vừa 9,9 ms, thấp 5,9 ms (59%) |
| AC17 | Tổng gzip so với HEAD | Đạt | Thêm 922 KB |
| AC18 | `node --test` trên Node 20 và 22 | Đạt | 211 test, 0 fail, 2 todo có từ T-007 |
| AC19 | Agent giao diện, 1440×900 và 375×812 | Đạt | Agent: lần kiểm 2 và 3. Sau lần sửa cuối, session chính chạy lại một cú, bài "Cắt 30°" và ván 9 bi tới sau cú phá |
| AC20 | Bật giảm chuyển động | Đạt | Lần kiểm 1 và 2 |

## 6. Quyết định & câu hỏi mở
- **Đã quyết (chờ duyệt cùng plan):** bàn tay dựng bằng code; không thêm vật lý mới; không bloom, không texture ngoài.
- **Cần bạn đồng ý riêng:** tải 1 file thư viện vào `vendor/`: `RectAreaLightUniformsLib.js` của Three.js r160 (giấy phép MIT, khoảng 314 KB) từ kho chính thức của Three.js trên GitHub.
- **Còn mở (đề xuất trong ngoặc, sẽ làm theo nếu không có ý kiến khác):**
  1. Mở giả lập thì vào thẳng góc "Người chơi"? (có cho luyện tập và ván đấu; bài học giữ góc của bài)
  2. Mức trợ giúp mặc định? ("Ngắm" cho luyện tập, "Thật" cho ván đấu)
  3. Cầu tay mặc định? (hở, có găng ba ngón, tay thuận phải; đổi được. Găng vừa đúng thói quen người chơi vừa che chỗ yếu nhất là da)
  4. Deploy khi nào? (sau khi bạn xem ảnh và chơi thử trên máy)

## 7. Ghi chú cho lần sau
- Bản dáng tay trong `poseAt` có thể là chính đối tượng gốc trong bảng: luôn chép trước khi sửa.
- Phần kiểm va chạm phải dùng chung kích thước với phần vẽ (`sleeveSize`, `palmRods`, `armRods`). Hai bộ số riêng thì sớm muộn cũng lệch.
- Thuộc tính tô màu trên lưới nên lưu khoảng cách tới viền, không lưu mặt nạ có/không: viền mượt dù tam giác to.
- Trình duyệt chạy ẩn chỉ vẽ 3–4 khung mỗi giây. Muốn đo thì gọi `__billiards.frame(1/60)`.
- **Còn nợ, chỉ ảnh hưởng hình:**
  - Phần tay áo cách cổ tay áo hơn 36 cm có thể xuyên bi hoặc băng, thường ở ngoài khung hình.
  - Lúc đẩy cơ qua bi, cơ lún 1,1–1,4 mm vào tay ở kiểu tì băng và kê cao; gậy nhảy tới 1,7 mm.
  - Chọn chỗ đặt tay khi cả cụm bi nằm sau bi cái: máy rảnh tối đa khoảng 8 ms, lúc máy bận agent đo có khung 50–65 ms.
  - Bi cái nằm giữa cụm bi thì khoảng 1/4 số thế không kê được tay.
  - Mặt nỉ còn đều màu; điện thoại thật chưa được thử.
