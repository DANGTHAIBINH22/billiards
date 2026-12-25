# T-010: Cúi người theo thế tay, giữ Space để lấy lực, rà lại vật lý

| Status | Quy mô | Ngày tạo | Cập nhật | Liên quan |
|---|---|---|---|---|
| Done | L | 2026-12-24 | 2026-12-24 | T-002, T-008, T-009, ADR-0001 |

## 1. Nghiệp vụ
### 1.1 Bối cảnh & mục tiêu
- **Vấn đề:** cúi xuống chỉ có một độ cao cố định, vẫn nhìn bi cái từ trên xuống 15°, chưa thấy rõ má bi. Lực chỉ đặt trước hoặc đẩy bằng chuột. Vật lý bỏ qua độ dốc của cơ dù hình vẽ cơ dốc.
- **Thành công khi:** thế thoải mái thì hạ mắt được gần sát cơ; thế khó thì game chặn đúng chỗ người thật bị chặn; vật lý khớp công thức và số liệu công bố trong sai số ghi ở mục 2.

### 1.2 Hiện trạng đã đo
**Góc nhìn khi cúi**

| Thế bi | Cơ dốc | Mắt cao | Nhìn xuống bi cái |
|---|---|---|---|
| Giữa bàn, cách băng 25 cm trở lên | 2–6° | 21 cm | 15° |
| Cách băng 8 cm | 15° | 31 cm | 23° |
| Dính băng | 37° | 63 cm | 43° |
| Có bi nằm sát sau bi cái | 36° | 61 cm | 42° |

**Đối chiếu thế dính băng với người chơi thật** (bạn nêu nghi ngờ, và đúng)

| Nguồn | Nội dung | Số đo |
|---|---|---|
| [Karl Boyes](https://www.youtube.com/watch?v=ZPNEWVZqpbA), giây 270, ảnh chụp ngang người | Bi cái sát băng, tay tì băng | Cơ dốc khoảng 10°; mắt trên cơ khoảng 10 cm, lùi khoảng 75 cm; nhìn xuống bi khoảng 18° |
| [Sharivari](https://www.youtube.com/watch?v=bYyGOyTEp2E), giây 18–62 | Vào cơ quá dốc là lỗi hay gặp ở người mới; đúng là chỉ nâng một chút. Hình minh họa điểm chạm nằm gần đỉnh bi | Cơ dốc khoảng 7–12°, ước lượng từ hình nhìn chéo |
| [Bar Guy Billiards](https://www.youtube.com/watch?v=oLWbDoo5ows), giây 62–127 | Người mới hay dựng cơ lên và đánh trượt | Không đo được |

Game ra 37° và 43° vì bắt cơ chạm đúng tâm bi. Khi dính băng, mũi băng che nửa dưới bi, nên người thật chạm phần trên. Cho chạm cao 0,5 bán kính, chính công thức của game ra cơ dốc 12° và góc nhìn 19°, khớp với ảnh Karl Boyes. Số đo từ ảnh sai khoảng ±2°.

**Vật lý** (nguồn khoảng công bố: [Dr. Dave, pool physics property constants](https://drdavepoolinfo.com/?p=2349))

| Phép đo | Game | Chuẩn | Kết luận |
|---|---|---|---|
| Trượt thành lăn: vận tốc, quãng đường | 1,429 m/s; 0,499 m | 1,429; 0,499 | Đúng |
| Quãng lăn tới khi dừng | 1,665 m | 1,665 m | Đúng |
| Bi cái lăn cắt 30° lệch đi | 33,4° | 33,7° khi va chạm lý tưởng | Đúng |
| 60 thế 8 bi: năng lượng, đối xứng gương, bi chồng nhau, bi lọt bàn | 0 lỗi | 0 | Đúng |
| Ma sát trượt; độ nảy bi–bi | 0,2; 0,95 | 0,15–0,4; 0,92–0,98 | Trong khoảng |
| Ma sát lăn; xoáy ngang tắt dần | 0,015; 15 rad/s² | 0,005–0,015; 5–15 | Ở mép trên của khoảng |
| Độ nảy băng, bi lăn thẳng vào | 0,84 → 0,67 (1 → 4 m/s) | 0,6–0,9 | Trong khoảng |
| **Cơ dốc kèm áp phê** | Bi đi thẳng ở mọi độ dốc 0–40° | Bi phải đi cong về phía áp phê | **Sai** |
| **Cơ dốc vì băng hoặc vì bi cản** | Tính như cơ nằm ngang | Phải tính độ dốc thật | **Sai** |
| **Bi rơi xuống nỉ** | Tốc độ ngang và xoáy giữ nguyên | Nỉ phải hãm và đổi xoáy | **Sai** |
| **Độ nảy bi trên mặt bàn** | 0,35 | 0,5–0,7 | **Lệch** |
| **Bi đang bay chạm bi khác** | Không có ma sát | Phải có, như va chạm trên nỉ | **Thiếu** |
| **Độ mịn bước tính** | Cú nhiều va chạm lệch tới 1–2,5 cm so với bước mịn hơn 4 lần | Nhỏ hơn nhiều | **Cần siết** |

### 1.3 Phạm vi
| In scope | Out of scope |
|---|---|
| Cúi người có giới hạn theo thế, chỉnh được độ cúi; giữ Space lấy lực; đi quanh bàn; sửa sáu điểm vật lý trên | Kính thực tế ảo (WebXR); thân người, đối thủ; chơi qua mạng; đổi cỡ lỗ; bi rung trong hàm lỗ |

### 1.4 Yêu cầu
| ID | Yêu cầu |
|---|---|
| T-010.R1 | Thế thoải mái: hạ mắt tới gần song song mặt bàn để nhìn má bi |
| T-010.R2 | Tì cơ lên băng hoặc kê tay cao qua bi: mức cúi thấp nhất bị giới hạn theo độ dốc cơ và chỗ đặt tay |
| T-010.R7 | Bi cái sát băng: điểm chạm tự nâng lên phần trên bi để cơ thoải như người chơi thật |
| T-010.R3 | Người chơi tự chỉnh độ cúi, game nhớ mức ưa thích |
| T-010.R4 | Chọn được Space là "lực cài sẵn" hay "giữ để lấy lực" |
| T-010.R5 | Sửa các điểm vật lý sai ở mục 1.2, có test đối chiếu cho từng điểm |
| T-010.R6 | Cảm giác có mặt tại bàn: đi quanh bàn, nhìn quanh, cúi xuống bằng chuyển động liền mạch |

### 1.5 Business rules
- **T-010.BR1:** mắt không bao giờ thấp hơn cơ, không chui vào băng, bi hay tay.
- **T-010.BR2:** thế khó chỉ chặn tạm. Sang thế thoải mái, mắt trở lại mức người chơi đã chọn.
- **T-010.BR6:** điểm chạm chỉ tự nâng khi người chơi chưa tự đặt điểm chạm cho cú đó. Muốn chạm thấp hơn vẫn được, nhưng cơ phải dựng lên và game báo độ dốc. Trong bài học, điểm chạm của đề giữ nguyên.
- **T-010.BR3:** độ dốc cơ dùng để tính vật lý chính là độ dốc đang vẽ. Điều này thay quy tắc "cơ và tay chỉ là hình" của T-008, sẽ ghi ở ADR-0004.
- **T-010.BR4:** đường dự đoán, cú thật và xem lại dùng cùng một phép tính.
- **T-010.BR5:** 10 bài học vẫn phải giải được bằng cú mẫu.

### 1.6 Luồng giữ Space
```mermaid
flowchart TD
    A[Nhấn giữ Space] --> B[Lực tăng 0 → 100% trong 1,5 giây, cơ kéo về theo]
    B --> C{Thả tay?}
    C -- Có --> D[Đánh với lực đang hiện]
    C -- Chưa, đã đầy --> E[Lực giảm 100 → 0% trong 1,5 giây]
    E --> C2{Thả tay?}
    C2 -- Có --> D
    C2 -- Chưa, về 0 --> B
    B -. Esc hoặc rời cửa sổ .-> F[Hủy, cơ về chỗ cũ]
    E -. Esc hoặc rời cửa sổ .-> F
```

## 2. Acceptance criteria và test case
Loại: **U** = `npm test`; **T** = trình duyệt.

| ID | Yêu cầu | Trường hợp | Kết quả mong đợi | Loại |
|---|---|---|---|---|
| T-010.AC1 | R1 | Bi cái giữa bàn, hạ thấp hết mức | Nhìn xuống bi cái không quá 8°; thấy trọn bi mục tiêu cách 0,7–2 m, từ 70% ở 0,5 m (ngắm thẳng, bi cái che một phần như ngoài đời) | U, T |
| T-010.AC2 | R2 | Bi cái cách băng 40, 25, 15, 8, 0 cm; bi cản sau 6,5 và 12 cm; kê tay cao | Giới hạn tăng dần theo độ khó, luôn cao hơn độ dốc cơ ít nhất 4° | U |
| T-010.AC18 | R7, BR6 | Cách băng 0, 1, 2, 4, 8 cm, chưa đặt điểm chạm | Chạm cao khoảng 0,5 / 0,43 / 0,35 / 0,21 / 0 bán kính; cơ cần dốc không quá 12,5°, tính cả tay kê không quá 13,6°; nhìn xuống bi 17–21,5° | U, T |
| T-010.AC19 | BR6 | Dính băng, tự kéo điểm chạm về tâm | Cơ dựng lên khoảng 37°, có báo; điểm chạm không bị ghi đè | U, T |
| T-010.AC3 | BR1 | 2.000 thế ngẫu nhiên × mọi mức cúi | Mắt cách cơ, băng, bi, tay đủ khoảng quy định | U |
| T-010.AC4 | R3, BR2 | Chỉnh thấp, sang thế dính băng, rồi về giữa bàn; tải lại trang | Bị chặn ở thế khó, tự về mức đã chọn; mức được nhớ | U, T |
| T-010.AC5 | R3 | Phím ↑ ↓, lăn chuột, thanh trượt cảm ứng | Cùng một kết quả; hướng ngắm không đổi; có báo lý do khi bị chặn | T |
| T-010.AC6 | R4 | Giữ 0,3 / 0,75 / 1,5 / 2,25 / 3 giây | Lực 20 / 50 / 100 / 50 / 0%, sai không quá 2% ở 30, 60 và 144 khung/giây | U |
| T-010.AC7 | R4 | Phím tự lặp, Esc, chuyển cửa sổ, thả ngay, mở cài đặt lúc đang giữ | Không đánh nhầm, không kẹt lực; thả khi lực dưới 3% là hủy, không phải cú đánh nhẹ | U, T |
| T-010.AC8 | R4 | Chế độ "lực cài sẵn" | Giống hệt hiện nay | U |
| T-010.AC9 | R5 | Cơ dốc 0–60° × áp phê trái, phải, không | Cong đúng phía, càng dốc càng cong, áp phê 0 thì thẳng; khớp công thức vector xoáy trong 1% | U |
| T-010.AC10 | R5 | Bi rơi xuống nỉ với nhiều kiểu xoáy | Khớp công thức xung lực; năng lượng không tăng; độ nảy trong 0,5–0,7 | U |
| T-010.AC11 | R5 | Bi bay chạm bi | Có ma sát; giữ động lượng; năng lượng không tăng | U |
| T-010.AC12 | R5 | Một va chạm hoặc một lần chạm băng, bước 1/480 so với 1/7680 giây | Lệch không quá 1 mm sau 3 giây | U |
| T-010.AC13 | R5 | Mọi phép đo đang "Đúng" ở mục 1.2 | Thành test cố định, vẫn đúng | U |
| T-010.AC14 | BR4 | 200 cú ngẫu nhiên | Dự đoán, cú thật và xem lại trùng nhau từng chữ số | U |
| T-010.AC15 | BR5 | Cú mẫu của 10 bài học | Đạt mục tiêu; bài nào lệch thì chỉnh số và liệt kê | U |
| T-010.AC16 | R6 | Đi hết một vòng bàn, cúi, đứng ở cả bốn phía | Không xuyên bàn, không giật; tôn trọng tùy chọn giảm chuyển động | U, T |
| T-010.AC17 | tất cả | 1440×900 và 375×812, đủ góc nhìn | Không lỗi console, nút cao từ 44 px, tốc độ không kém trước quá 1 ms | T |

## 3. Thiết kế
### 3.1 Impact analysis
| Khu vực | File | Ảnh hưởng |
|---|---|---|
| Tư thế | `js/player/stance.js`, `body.js`, `cue-pose.js` | Độ cúi thay đổi được, giới hạn theo thế, tự nâng điểm chạm khi sát băng, đi quanh bàn |
| Lấy lực | `js/player/charge.js` (mới) | Đồng hồ lực, thuần logic |
| Vật lý | `js/physics.js`, `js/contact.js`, `js/aim.js`, `js/replay.js` | Sáu điểm ở mục 1.2; cú đánh nhận độ dốc thật |
| Giao diện | `js/main.js`, `js/player/settings.js`, `gia-lap/index.html`, `css/style.css` | Phím, thanh cúi, thanh lực, mục cài đặt |
| Bài học | `lessons/*.json` | Chỉ chỉnh bài nào lệch vì vật lý mới |
| Test | `tests/` | Các AC loại U |

### 3.2 Giải pháp
**Độ cúi.** Một số từ 0 (thấp nhất thế này cho phép) tới 1 (gần đứng). Mức thấp nhất:

$$z_{min} = R + d\tan(\epsilon) + h, \qquad h = \begin{cases} 6\text{ cm} & \text{thế thoải mái} \\ 9\text{ cm} & \text{tì băng} \\ 12\text{ cm} & \text{kê tay cao} \end{cases}$$

với $d$ là khoảng từ mắt tới bi cái, $\epsilon$ là độ dốc cơ. Dự kiến:

| Thế | Bây giờ | Thấp nhất sau khi sửa |
|---|---|---|
| Thoải mái | 15° | khoảng 7° |
| Dính băng tới cách băng 8 cm | 23–43° | khoảng 19° |
| Có bi sát sau bi cái, chạm cao | 42° | khoảng 30° |
| Dính băng nhưng cố chạm tâm | 43° | khoảng 41° |

Mức 9 cm khi tì băng lấy từ ảnh Karl Boyes (khoảng 10 cm). Mức 6 cm ở thế thoải mái là nghiêng đầu sát cơ, thấp hơn cằm chạm cơ thông thường, để có góc nhìn má bi bạn muốn.

**Điều khiển.** Lăn chuột hoặc phím ↑ ↓; điện thoại có thanh trượt dọc ở mép màn hình. Kéo chuột dọc vẫn là đẩy cơ như hiện nay.

**Giữ Space.** Cơ kéo về theo lực, thả là đẩy tới ngay. Nút "Bắn" trên điện thoại giữ được như Space. Lực đặt ở thanh trượt không bị ghi đè.

**Vật lý.** Cú đánh tính xoáy bằng vector theo hướng cơ thật, nên bi tự đi cong nhờ ma sát nỉ sẵn có. Bi chạm nỉ dùng xung lực có ma sát. Thời điểm va chạm tính theo quỹ đạo cong thay vì coi là đường thẳng.

### 3.3 Phương án đã cân nhắc
| Phương án | Ưu | Nhược | Chọn |
|---|---|---|---|
| Sửa đúng chỗ sai trong engine hiện có | Giữ phần đã đúng, có test cũ canh | Phải kiểm lại bài học | ✅ |
| Thay bằng thư viện vật lý tổng quát | Có sẵn | Không có mô hình nỉ, băng, áp phê; nặng | |
| Đổi luôn ma sát lăn về mức điển hình 0,01 | Gần nỉ thi đấu nhanh | 0,015 vẫn hợp lệ; đổi thì mọi bài điều bi phải làm lại | |

### 3.4 Dữ liệu lưu
| Khóa mới trong `bida.play.v1` | Giá trị | Mặc định |
|---|---|---|
| `space` | `preset`, `hold` | `preset` |
| `crouch` | 0–1 | 0,25 |

Dữ liệu cũ thiếu khóa thì lấy mặc định, lựa chọn khác giữ nguyên.

### 3.5 Edge cases & rủi ro
| Rủi ro | Cách xử lý |
|---|---|
| Cú phá và 2 bài phá 9 bi đổi kết quả vì cơ dốc 3–4° làm bi cái nảy nhẹ | Test phá bi hiện có làm chuẩn; nảy dưới ngưỡng thì coi như nằm trên nỉ |
| Mắt thấp: bi cái che bi mục tiêu | Bi cái trong suốt đã có ở góc "Ngắm má"; thêm tùy chọn đó cho góc người chơi khi trợ giúp bật |
| Mắt thấp: tay và cơ choán màn hình | Kiểm bằng ảnh ở cả hai cỡ màn hình |
| Tăng độ chính xác làm chậm lúc ngắm | Đo trước và sau, giới hạn ở AC17 |
| Hai cú chỉ hơi khác nhau, sau nhiều va chạm sẽ rẽ hẳn | Bản chất của bi-a, không sửa được; AC12 chỉ áp cho chuỗi ngắn |

### 3.6 Thứ tự làm
| Bước | Nội dung |
|---|---|
| 1 | Đưa phép đo mục 1.2 thành test, để thấy đúng các điểm sai đang trượt |
| 2 | Sửa vật lý, viết ADR-0004, kiểm bài học |
| 3 | Độ cúi và giới hạn theo thế |
| 4 | Giữ Space |
| 5 | Đi quanh bàn |
| 6 | Kiểm trình duyệt, rồi kiểm độc lập bằng `qa-verifier` và `ui-verifier` |

## 4. Đã làm
| File | Thay đổi | Yêu cầu |
|---|---|---|
| `js/physics.js` | Cú đánh theo vector cơ thật; bi chạm nỉ bằng xung lực có ma sát; độ nảy 0,5; tính đúng thời điểm chạm bi, băng, đầu hàm | R5 |
| `js/contact.js` | Va chạm 3 chiều, bi bay cũng có ma sát | R5 |
| `js/player/stance.js`, `body.js` | Độ cúi, mức thấp nhất theo độ dốc cơ | R1, R2, R3 |
| `js/player/cue-pose.js` | `naturalTip()`; cơ kéo sẵn rồi đẩy ngay | R7, R4 |
| `js/player/charge.js` (mới) | Đồng hồ lực | R4 |
| `js/player/roam.js` (mới) | Đi quanh bàn | R6 |
| `js/hand/bridge.js`, `tools/hand-poses.mjs`, `assets/hand/open.bin`, `closed.bin` | Tay kê được thấp hơn, chọn độ dài cầu giữ cơ thoải | R1, R7 |
| `js/main.js`, `js/player/settings.js`, `gia-lap/index.html`, `css/style.css` | Phím, thanh cúi, thanh lực, nút đi, cài đặt | R3, R4, R6 |
| `lessons/ap-phe-bat-bang.json`, `tro-ve.json` | Dời cú mẫu và vùng đích cho đủ biên an toàn | BR5 |
| `docs/adr/ADR-0004-co-dang-ve-la-co-danh.md` | Quyết định đưa góc cơ vào vật lý | BR3 |

**Phát hiện thêm khi làm:** cầu khép luôn đẩy cơ lên 8,4° và cầu trên băng thêm 2–3°, vì bảng dáng tay quá thưa. Đã tính lại bảng: còn 5,6° và 0–1°.

## 5. Verification
| AC | Kết quả | Bằng chứng |
|---|---|---|
| AC1–AC4, AC18, AC19 | PASS | `tests/stance.test.js`; trình duyệt: giữa bàn nhìn xuống 7,2–7,5°, dính băng dốc 12,9° nhìn 20,3° |
| AC5 | PASS | Chuột, phím, thanh trượt; mức đã chọn không mất khi cơ chặn |
| AC6–AC8 | PASS | `tests/charge.test.js`; trình duyệt: Esc, mất focus, mở cài đặt, đổi góc nhìn đều hủy |
| AC9–AC14 | PASS sau khi sửa | `tests/accuracy.test.js`; trình duyệt: 40/40 cú dự đoán trùng cú thật |
| AC15 | PASS | `tests/lesson.test.js` ở mọi độ dốc thật |
| AC16 | PASS | `tests/roam.test.js`, trình duyệt |
| AC17 | PASS phần đo được | Dự đoán 8,5 ms (trước 8,4 ms); 1440, 375, 812×375, 667×375 không lỗi console. Chưa đo khung hình trên điện thoại thật |

Kiểm độc lập (`qa-verifier`, `ui-verifier`) tìm ra và đã sửa:
- **Nặng:** bi vừa va chạm có thể kẹt ở trạng thái đang rơi khi đã nằm trên nỉ, cú đánh không bao giờ kết thúc (29/7116 cú thẳng). Có test hơn 600 cú.
- Bố cục điện thoại xoay ngang, thanh cúi, nút đi quanh.

Phát hiện khi đối chiếu tài liệu massé, đã sửa: **squirt ngược dấu từ commit đầu tiên** (đánh phê phải, bi lệch sang phải thay vì trái). Bài "Áp phê đổi hướng bật băng" được chỉnh lại cú mẫu và vùng đích.

## 6. Quyết định & câu hỏi mở
- **"Chính xác tuyệt đối":** không game nào đạt được, vì nỉ, băng và bi thật mỗi bàn một khác. Cam kết ở đây là khớp công thức và nằm trong khoảng đo công bố, theo sai số ở mục 2.
- **Đề xuất, sẽ làm theo nếu bạn duyệt:**
  1. "Thực tế ảo" là chơi trên màn hình thường nhưng có cảm giác đứng tại bàn. Kính VR là một dự án riêng.
  2. Mặc định Space vẫn là lực cài sẵn, giữ để lấy lực là tùy chọn.
  3. Giữ quá lúc đầy thì lực giảm về 0 rồi tăng lại, lặp tới khi thả.
  4. Độ nhanh của nỉ giữ nguyên.
- **Còn mở:** mặt gỗ băng trong game cao hơn mũi băng 14 mm. Một tài liệu của nhà sản xuất cho thấy bàn thật có thể gần như phẳng, nhưng tôi mới thấy qua kết quả tìm kiếm, chưa đọc được bản gốc. Góc cơ hiện đã khớp ảnh thật nên giữ nguyên, chỉ sửa khi có số đo chắc.
- **Còn treo từ T-004:** hai test về cú phá (bi cánh 9 bi, trô và cule ở cú phá 10 bi nhẹ). Đo lại sau bước 2, không hứa sẽ đạt.
