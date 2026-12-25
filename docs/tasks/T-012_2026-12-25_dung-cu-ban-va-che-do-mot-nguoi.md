# T-012: Cơ, đầu tẩy, mặt bàn đúng số đo và chế độ chơi một người

| Status | Quy mô | Ngày tạo | Cập nhật | Liên quan |
|---|---|---|---|---|
| Done | L | 2026-12-25 | 2026-12-25 | T-002, T-003, T-010, T-011, ADR-0005 |

Duyệt: theo `/goal` ngày 2026-12-25, người dùng yêu cầu làm liên tục, không dừng để hỏi.

## 1. Nghiệp vụ

### 1.1 Bối cảnh & mục tiêu
- **Vấn đề (đo trên game trước khi sửa):**
  - Không có loại tẩy, cỡ tẩy, loại ngọn, cơ phá; không trượt cơ; không cần lơ.
  - Đánh lệch tâm không làm bi chậm lại. Độ bạt chỉ bằng 0,4 lần số đo.
  - Bi lăn chậm dần quá nhanh, băng nuốt lực khi mạnh: bi 10 m/s chỉ chạy 4 lần chiều bàn.
  - Áp phê vào băng yếu: tối đa bật lệch khoảng 1,6 điểm, thực tế khoảng 3.
  - Lỗ không có thềm và má lỗ: bi mất ngay ở miệng lỗ góc, và trước vạch băng 4 cm ở lỗ giữa; không bao giờ lắc ra.
  - Chơi một mình chỉ có tập tự do.
- **Thành công khi:** các mốc đo trong [tài liệu nghiên cứu](../research/2026-12-25_co-dau-co-va-ban.md) đạt; chọn được dụng cụ với tác dụng đúng thực tế; có chế độ một người chấm điểm được.

### 1.2 Phạm vi
| In scope | Out of scope |
|---|---|
| Cơ đánh, cơ phá, cơ nhảy; tẩy mềm/vừa/cứng; cỡ tẩy; ngọn thường/ít bạt | Cân nặng cơ, hình cơ theo hãng |
| Lơ và trượt cơ | Bi cái nảy lên khi trượt cơ dưới thấp |
| Nỉ nhanh/vừa/chậm; băng; thềm và má lỗ | Kích thước miệng lỗ tùy chọn |
| Đẩy lệch tay làm lệch cú đánh, báo lại sau cú đánh | Đối thủ máy |
| Đấu bóng ma, bài kiểm tra Q-Skills | BU Exam (chưa có tọa độ bi gốc) |

### 1.3 Yêu cầu
| ID | Tôi muốn | Để |
|---|---|---|
| T-012.R1 | Bi, nỉ, băng, lỗ chạy đúng số đo | Tập trong game dùng được ngoài đời |
| T-012.R2 | Chọn cơ, tẩy, ngọn với tác dụng thật | Hiểu dụng cụ ảnh hưởng gì |
| T-012.R3 | Phải bôi lơ và có thể trượt cơ | Biết giá của việc đánh quá lệch |
| T-012.R4 | Biết tay mình đẩy lệch bao nhiêu | Sửa được cách ra cơ |
| T-012.R5 | Chơi một mình có thắng thua và điểm | Đo được tiến bộ |
| T-012.R6 | Dựng cơ thì mắt ở đúng bên như người chơi thật | Nhìn được bi, không ngược tay |
| T-012.R7 | Đứng ngắm được lùi ra và tiến lại gần bi cái | Đo má theo khoảng cách hai bi |
| T-012.R8 | Đường bi nhiều băng khớp các hệ đếm điểm người chơi dùng | Áp phê, kick, điều bi |
| T-012.R9 | Phím bấm làm đúng một việc rõ ràng ở mọi tư thế, không bị bộ gõ hay phím tắt của máy làm sai | Phím Q W E R A S D F V |
| T-012.R10 | Bi mục tiêu lệch đúng như bàn thật khi cắt, khi áp phê và khi hai bi dính nhau, và người chơi thấy được độ lệch đó | Áp phê, cú cắt |
| T-012.R11 | Bi cái rẽ đúng như bàn thật khi trô và khi áp phê, và người chơi biết trước nó rẽ bao nhiêu | Trô, áp phê |

### 1.4 Business rules
- **BR1** Tẩy mềm hay cứng chỉ đổi nhẹ tốc độ bi và tiếng chạm, không đổi lượng xoáy.
- **BR2** Tẩy to hơn thì ngọn nặng đầu hơn, bạt nhiều hơn. Ngọn ít bạt giảm khoảng 1/5–1/4 độ bạt.
- **BR3** Cơ phá: tẩy phenolic, bi nhanh hơn khoảng 7%, bạt nhiều hơn, bám kém hơn. Bật "Lực phá" thì tự cầm cơ phá, đánh xong trả lại cơ đánh.
- **BR4** Trượt cơ khi điểm chạm vượt giới hạn bám. Giới hạn 0,54R lúc đủ lơ, tụt xuống 0,5R sau 8 cú đánh lệch nhiều; từ khoảng cú thứ 7 đã có thể trượt. Mặc định game tự bôi lơ.
- **BR5** Bài học luôn dùng cơ chuẩn, nỉ vừa, không trượt cơ, để cú mẫu đúng với mọi người.
- **BR6** Đẩy lệch tay chỉ làm lệch cú đánh ở mức trợ giúp "Thật". Mức nào cũng báo sau cú đánh.
- **BR7** Bóng ma: luật 8, 9, 10 bi như ván thường. Phá xong luôn được cầm bi. Trượt, lỗi hoặc rơi bi cái là bóng ma thắng ván. Chạm 3, 5 hoặc 7. Phá lỗi hoặc phá không có bi vào lỗ không mất ván.
- **BR8** Q-Skills: như mục 4 tài liệu nghiên cứu. Phá lỗi trừ 1 điểm. Lưu điểm cao nhất trên máy.

## 2. Acceptance criteria
| ID | Yêu cầu | Then |
|---|---|---|
| AC1 | R1 | Nỉ vừa: bi lag về trong 7 s ± 0,3; chậm khoảng 6 s, nhanh khoảng 7,8 s |
| AC2 | R1 | Bi lăn vuông góc vào băng còn 0,80–0,84 tốc độ từ 0,5 đến 3,5 m/s |
| AC3 | R1 | Xoáy 1/3, 2/3, tối đa bật lệch 0,6–1,2 / 1,4–2,2 / 2,2–3,2 điểm |
| AC4 | R1 | Bi cái lăn lệch 27° / 34° / 27° ± 2 ở 1/4, 1/2, 3/4 bi |
| AC5 | R1 | Lỗ góc, lệch băng 5°: bi chậm nhận rộng ít nhất 1,7 lần bi mạnh; ở 45° không khác quá 15% |
| AC6 | R1 | Có bi lắc ra khỏi lỗ; không bi nào kẹt sau băng |
| AC7 | R1 | Số bi ăn trung bình khi phá mạnh: 9 bi 0,7–1,7; 8 và 10 bi 0,7–2,0 |
| AC8 | R2 | Độ bạt ở 0,453R: 2,5° ± 0,2 với gỗ, 1,9° ± 0,2 với ít bạt; chạm 0,5R bi còn 68% ± 2 tốc độ |
| AC9 | R2 | Đổi tẩy không đổi tỉ số xoáy trên tốc độ |
| AC10 | R3 | Chạm 0,5R lúc đủ lơ không bao giờ trượt; 0,58R luôn trượt; 8 cú 0,5R không bôi lơ thì bắt đầu có thể trượt |
| AC11 | R2, R3 | Dự đoán đường bi khớp cú đánh thật với mọi loại cơ; xem lại đúng cả cú trượt cơ |
| AC12 | R4 | Đẩy chéo cho điểm chạm lệch đúng phía; đẩy thẳng thì không lệch |
| AC13 | R5 | Bóng ma và Q-Skills đúng luật ở BR7, BR8, có test từng trường hợp |
| AC15 | R6 | Tay phải: mắt ở bên trái đường ngắm, cơ nằm bên phải; tay trái ngược lại. Ở 45–85° tay và cơ không che bi cái |
| AC16 | R7 | Lùi, tiến 0,4–2,6 m, mắt luôn trên đường ngắm và thấy cả hai bi; hướng ngắm không đổi |
| AC17 | R8 | Một băng, bi lăn, không phê: đường 2-1 (2 đến 5 điểm) về đúng lỗ góc, lệch không quá 0,1 điểm ở 1–2 m/s; đánh mạnh thì ngắn lại |
| AC18 | R8 | Ba băng, phê thuận: hệ corner-5 đúng trong 0,35 điểm; tốc độ gần như không đổi điểm tới ở băng 3 |
| AC19 | R8 | Hai băng từ băng ngắn, phê thuận: hệ Plus đúng trong 0,5 điểm; đánh mạnh thì dài, thêm phê thì ngắn. Cú bank đánh mạnh thì ngắn lại |
| AC20 | R9 | Phím bấm: giữ phím không bật tắt liên tục, tổ hợp Cmd/Ctrl/Alt không lọt vào game, bộ gõ Telex không làm lệch phím |
| AC21 | R8 | Bài kick chỉ đạt khi bi cái qua đúng băng, đúng thứ tự, trước khi chạm bi |
| AC22 | R10 | Độ lệch do ma sát giữa hai bi (throw) khớp số của Billiards Digest và hiện cho người chơi thấy |
| AC23 | R10 | Có bài học dạy bù độ lệch do ma sát: cú khởi đầu không đạt, cú mẫu đạt và không nằm sát mép |
| AC24 | R11 | Hướng bi cái khi trô và khi áp phê khớp quy tắc chia ba và các bài về bạt, cong; người chơi thấy hướng cuối của bi cái |
| AC25 | R11 | Xoáy truyền sang bi mục tiêu khớp mức tối đa của nguồn, và làm cú bank đổi hướng đúng chiều |
| AC26 | R8 | Bi lăn vào băng ở góc xiên bật ra gần góc đo được (lệch không quá 1,5° tới 30°, 5,5° ở 40–60°); đường kick từ 6 điểm trở đi dài dần, đường 9 tới 4,5 dài khoảng 2/3 điểm |
| AC14 | tất cả | 10 bài học vẫn giải được bằng cú mẫu; toàn bộ test đạt; không lỗi console ở 1440 và 375 |

## 3. Thiết kế
- `js/gear.js` (mới): thông số cơ, hiệu suất, lơ, trượt cơ. Thuần số, có test.
- `js/physics.js`: `strike` nhận `endMass`; thềm, má lỗ, rơi lỗ theo thời gian; `CLOTH_SPEEDS`.
- `js/solo.js` (mới): bóng ma bọc quanh `createGame`; Q-Skills.
- Cú trượt cơ được tính thành một cú đánh thường khác trước khi ghi vào recorder, nên xem lại không cần biết tới nó.
- Quyết định đổi mô hình lỗ: ADR-0005.

## 4. Đã làm

| File | Thay đổi | Yêu cầu |
|---|---|---|
| `js/physics.js` | Thềm, má lỗ, rơi theo thời gian; băng, nỉ, độ bạt theo số đo; `setClothSpeed()` | R1 |
| `js/table.js`, `js/shading.js`, `js/aim.js` | Hình lỗ và cách ngắm lỗ theo mô hình mới | R1 |
| `js/gear.js` (mới) | Thông số cơ, tẩy, ngọn; lơ; trượt cơ | R2, R3 |
| `js/cue.js`, `js/player/body.js`, `js/audio.js` | Mẫu cơ phá, cỡ tẩy, ngọn sẫm màu; tiếng chạm theo tẩy, tiếng trượt cơ | R2, R3 |
| `js/player/stroke.js` | Đo độ lệch ngang của tay lúc chạm bi | R4 |
| `js/solo.js` (mới), `js/rules.js` | Bóng ma, Q-Skills; sửa luật bi văng khỏi bàn và luật 10 bi theo WPA 2026 | R5 |
| `js/main.js`, `gia-lap/index.html`, `css/style.css`, `js/player/settings.js` | Chọn cơ, cài đặt cơ và nỉ, nút lơ (phím X), thẻ sau cú đánh, menu chế độ một người | R2–R5 |
| `lessons/*.json` (5 bài) | Chỉnh lực, hướng, vùng đích theo vật lý mới | R1 |
| `js/keys.js` (mới), `js/main.js` | Đọc phím bấm, bảng phím mới | R9 |
| `lessons/kick-mot-bang-2-1.json`, `lessons/kick-ba-bang-goc-5.json` (mới), `lessons/index.json` | Nhóm bài "Kick: đánh băng trước" | R8 |
| `js/hand/bridge.js` | Tay cầu trên không từ 28° khi băng cản, trượt dần lên cán cơ | R6 |

**Q-Skills khác luật gốc ở một điểm:** sau cú phá, luật gốc có ba cách đặt lại bi cái với giá 1 điểm. Game chỉ có một cách: đặt sau vạch đầu bàn rồi đánh bi bất kỳ.

**Test cũ phải đổi mốc** vì lỗ và băng đã khác:

| Test | Trước | Nay |
|---|---|---|
| Góc nhận của lỗ góc từ vị trí bi cánh | 5,5–6,5° | 4,9–6,5° |
| Góc nhận của lỗ giữa | 9,5–10,6° | 7,4–9° |
| 9 bi xếp cao, bi 1 vào lỗ giữa: độ dày chạm bi 1 | 0,425–0,575 | 0,45–0,55 |
| 9 bi xếp thấp, bi 1 một băng về góc đầu bàn: độ dày | 0,575–0,6 | 0,64–0,68 (mục 25; nguồn: khoảng 2/3 bi) |
| 9 bi xếp thấp, bi 1 vào lỗ giữa: độ dày | 0,9 | 0,85–0,875 |
| Phá thẳng, bi cái đứng giữa bàn | phá từ sát băng, điểm chạm +0,12R | phá từ giữa, +0,2R, đúng ở 7–10 m/s |
| Massé: hụt so với hướng Coriolis do bạt | dưới 4° | dưới 7° |

**Luật sửa thêm** theo [WPA Rules of Play, hiệu lực 2026-10-21](https://wpapool.com/wp-content/uploads/2026/10/WPA-Rules-2026-10-21-211.pdf):
- Mục 4.7, 5.6, 6.8: bi văng khỏi bàn thì loại, chỉ bi 8, 9 hoặc 10 của môn đó được đặt lại. Trước đây ván 9 bi bị kẹt vì game vẫn đòi chạm bi đã mất.
- Mục 6.4: 10 bi cũng được push-out sau cú phá.
- Mục 6.6: vào bi không đúng như đã gọi thì bi nằm lại dưới lỗ, đối thủ chọn ai đánh tiếp.
- Mục 4.4, 4.6: 8 bi gọi bi và lỗ ở mọi cú sau phá. Bi đã gọi quyết định nhóm. Không gọi thì tính là đánh thủ, bi vào vẫn mất lượt. Bảng điểm hiện cú đang gọi.
- Mục 4.3: khi phá 8 bi không hợp lệ, phạm lỗi hoặc bi 8 vào lỗ, người chơi được chọn đánh tiếp, cầm bi sau vạch hay phá lại.
- Mục 4.4: bàn còn mở mà một nhóm đã hết bi thì được nhận nhóm đó và đánh bi 8.
- Mục 3.11: cầm bi sau vạch đầu thì không được chạm thẳng bi cũng nằm sau vạch.
- Mục 6.7: bi 10 chỉ thắng khi là bi cuối cùng và đúng lỗ đã gọi.

## 5. Verification
Toàn bộ test: 411 đạt, 0 lỗi, không còn mục `todo`.

| AC | Kết quả | Bằng chứng |
|---|---|---|
| AC1 | PASS | 6,01 / 6,99 / 7,81 s |
| AC2 | PASS | 0,80–0,81 (số đo 0,818) |
| AC3 | PASS, sát mép dưới | 0,68–0,80 / 1,7 / 2,6 điểm ở 2–3 m/s. Bi chậm 1,5 m/s chỉ được 0,45 điểm với 1/3 áp phê |
| AC4 | PASS | 26,4–28,5° và 32,7–34,1° |
| AC5 | PASS | Lệch băng 5°, từ 0,5 m: 70 mm bi chậm, 19 mm ở 5 m/s. Từ 0,3 m ở 3 m/s thì tỉ lệ chỉ còn 1,2 |
| AC6 | PASS | 12.000 cú ngẫu nhiên: không kẹt, không tăng năng lượng; có bi lắc ra |
| AC7 | PASS | 9 bi thấp, 10 bi và 15 bi: 0,84–1,26. 9 bi cao: ngắm nửa bi có lệch tay 1,49; trúng trọn bi 0,77; đúng nửa bi mọi cú 1,95 |
| AC8, AC9 | PASS | Gỗ 2,40°, ít bạt 1,94°, 67,8% |
| AC10 | PASS sau khi sửa | Cơ phá và cơ nhảy trước đó trượt 50% ở 0,5R |
| AC11 | PASS | 1500 cú với mọi loại cơ, gồm cú trượt cơ: 0 lệch |
| AC12 | PASS | `tests/gear.test.js`; kéo chuột trong trình duyệt: đẩy chéo 12% báo lệch 3,6 mm đúng phía |
| AC13 | PASS | `tests/solo.test.js`; chạy thử cả hai chế độ trong trình duyệt |
| AC15 | PASS | `tests/stance.test.js` ở 45–85°, hai tay; ảnh trình duyệt ở 60°, 82°, đứng 50°, tay trái 65° |
| AC16 | PASS | `tests/stance.test.js`; trong trình duyệt: phím W S, lăn chuột, thanh Xa/Gần, giữ chỗ khi cúi rồi đứng |
| AC25 | PASS | `tests/reality.test.js` |
| AC26 | PASS | `tests/reality.test.js`; 13 bài học chơi trong trình duyệt |
| AC24 | PASS | `tests/reality.test.js`, `tests/aim.test.js`; xem trong trình duyệt ở 1440×900 |
| AC23 | PASS | `tests/lesson.test.js` (bài `lech-do-ma-sat`); đánh thử trong trình duyệt ở 1440×900, xem ở 375×812 |
| AC22 | PASS | `tests/reality.test.js`, `tests/aim.test.js`; xem trong trình duyệt ở 1440×900 |
| AC21 | PASS | `tests/lesson.test.js`, `tests/scenario.test.js`; thử trong trình duyệt |
| AC20 | PASS | `tests/keys.test.js`; thử 9 phím × 6 tư thế trong trình duyệt. Chưa thử với EVKey thật |
| AC17, AC18, AC19 | PASS | `tests/reality.test.js`, mục 16. Trả ma sát băng về 0,3 thì test AC17 hỏng |
| AC14 | PASS | 10 cú mẫu đạt trong trình duyệt dù cài nỉ chậm, ngọn ít bạt; 1440, 375×812, 667×375 không lỗi console |

### Kiểm độc lập

**`qa-verifier`, lượt 1**, đã sửa: game không khởi động khi trình duyệt chặn lưu trữ; ván 9 bi kẹt khi bi văng khỏi bàn; cơ phá và cơ nhảy trượt ở 0,5R; đổi nỉ khi bi đang lăn; hoàn tác không trả lại lơ.

**`qa-verifier`, lượt 2**: 336 ván ngẫu nhiên (7.762 cú) không kẹt; 5.600 cú ngẫu nhiên không tăng năng lượng, không chồng bi; 800 cú dự đoán và xem lại không lệch. Lỗi tìm thêm, đã sửa: bi 10 ăn cùng bi 9 vẫn tính thắng; lỗi phá 8 bi cho cầm bi khắp bàn; đổi nỉ khi đang xem lại thì không áp dụng; chưa cho nhận nhóm đã hết bi.

**`qa-verifier`, lượt 3**: 784 ván ngẫu nhiên (17.856 cú) và 60.000 ván giả lập với mọi lựa chọn, không ván nào kẹt. Lỗi tìm thêm, đã sửa: khi nhóm trơn đã hết bi trên bàn mở, game ép gọi bi 8 nên không nhận được nhóm sọc (do bản sửa của lượt 2 gây ra); bi cái văng khỏi bàn khi phá vẫn được chọn đánh từ thế cũ; nút xem lại còn hiện khi đổi nỉ trong lúc xem lại.

**`ui-verifier`**: không vỡ bố cục, không lỗi console ở 1440×900, 375×812, 667×375. Lỗi tìm ra, đã sửa: không cảnh báo trượt cơ khi đóng bảng; nút chọn bi nhỏ hơn 44 px; dòng gọi bi còn sót khi hết ván; mất focus và phím Space bắn nhầm; thẻ kết quả bị bóp hẹp; chữ mờ.

**`ui-verifier`, lượt 2**: cả 7 lỗi trên đã hết. Bốn lỗi nhỏ tìm thêm cũng đã sửa: hộp chọn khi phá bi không nêu lý do; nhãn trượt cơ che điểm chạm; số bi 6 khó đọc; thông báo cũ còn sót khi hết ván. Bốn sửa cuối này do session chính tự kiểm.

**`qa-verifier`, lượt 4 (chạm hai lần)**: không đạt ở lần kiểm. Đã sửa: cú chạm thứ hai sinh thêm năng lượng cho bi đang xoáy (có thế tăng từ 3,5 lên 14,4 J); test luật tạo ván sai nên không kiểm được môn nào; phá bi Q-Skills không phạt chạm hai lần. Sau khi sửa, chạy lại 300 cú ngẫu nhiên: 193 cú có chạm lại, không cú nào tăng năng lượng, không NaN, không chồng bi. Còn một cú ở đúng ngưỡng (0,51 m/s) cho kết quả khác khi chia bước thời gian nhỏ hơn; game luôn dùng một bước cố định nên dự đoán, đánh thật và xem lại vẫn giống nhau.

**`ui-verifier`, lượt 3 (dựng cơ, lùi tiến)**: phần lùi tiến đạt, phần dựng cơ không đạt. Đã sửa cả năm lỗi, session chính tự kiểm lại bằng ảnh ở 1440×900, 375×812, 812×375 và 667×375:
- Điện thoại dọc: thanh Xa/Gần đè lên tay cầu. Nay khi dựng cơ nó sang cạnh thanh Dựng cơ.
- Điện thoại ngang: dòng hướng dẫn che bi cái. Nay nằm phía trên, và không nhắc phím khi không có bàn phím.
- Bi cái sát băng, dựng cơ 30°: game đổi sang tay kia. Nay từ 28° thì giữ tay đang dùng, cầm cơ trên không.
- Từ 38° sang 39° tay nhảy 15 cm lên cán. Nay 8 cm, sau đó giãn dần theo độ dốc.
- Đúng 30° thì báo nhầm là vướng vật cản (sai số làm tròn).

Chưa kiểm: điện thoại thật (máy phát triển chưa cài Xcode nên không có iPhone Simulator), trình đọc màn hình, và nghe thử tiếng trượt cơ.

## 6. Còn khác thực tế
- Kick một băng ở góc rất rộng: đã sửa, xem mục 25. Góc bật ngay lúc rời băng vẫn đứng hơn số đo 5–9° khi vào băng ở 20–60°.
- Chạm hai lần: mức hãm cơ là giả định (mục 11).
- Một video nói phá 9 bi xếp thấp phải chạm 2/3 bi thì bi cánh mới vào. Engine cho vào khi chạm gần trọn bi, đúng như Billiards Digest 1/2021 ("square hit"). Nguồn đăng báo được chọn; hai mục `todo` cũ đã thay bằng test theo nguồn này.
- Khi mọi bi hợp lệ đều nằm sau vạch đầu, WPA 1.6 cho xin đặt lại một bi; game chưa có.
- Khe hở giữa các bi trong khuôn kéo bi cánh lên cao hay xuống thấp: hai nguồn nói ngược nhau. Khuôn trong game luôn khít.
- Các số giả định nằm ở mục 1 và 5 của tài liệu nghiên cứu, gồm hậu quả của trượt cơ.

## 7. Đối chiếu cú phá với nguồn thứ hai

| Quy luật | Nguồn | Trong game |
|---|---|---|
| 9 bi xếp thấp, bi cái sát băng dài, trúng thẳng: bi cánh gần vào lỗ góc | [Billiards Digest 1/2021](https://drdavepoolinfo.com/bd_articles/2021/jan21.pdf) | Vào ở 5, 7, 9 m/s |
| Trúng thẳng từ giữa bàn hoặc từ break box: bi cánh đi cao hơn lỗ góc | như trên | Đúng |
| Từ box, nhắm cùng bi ma như khi phá sát băng: bi cánh vào lại | như trên | Vào ở 7, 8, 9 m/s |
| 9 bi xếp cao, trúng thẳng: bi cánh đi cao hơn hẳn | như trên | Chạm băng xa lỗ hơn trên 8 cm |
| Phá nhẹ 10 bi: trô đưa hàng hai vào lỗ giữa, cule đẩy xuống thấp hơn | Video P8; diễn đàn có ý kiến trái ngược | Trô ăn từ 12/18 bi; cule chạm băng dưới tâm lỗ 4–13 cm |

Test cũ về trô và cule đo hướng ngay sau va chạm, lúc đó hai bên như nhau. Khác biệt chỉ hiện ra trên đường bi lăn.

Phá sát băng, chạm trên tâm 0,05–0,08R (khoảng 1,5–2 mm): bi cái bật lại rồi dừng ở nửa giữa bàn trong ít nhất 5/6 chỗ đặt bi ở 6–9 m/s. Đúng câu "slight topspin" của Billiards Digest. Lượt đo đầu quét cách nhau 0,1R nên bỏ sót vùng này.

## 8. Trượt cơ tính từ cơ học
Không tìm được số đo, nên tốc độ và hướng bi được suy ra thay cho mức 55% đặt sẵn. Khi đầu tẩy trượt, lực nằm trên mép nón ma sát quanh đường nối điểm chạm với tâm bi:

$$\delta = \theta - \varphi, \qquad \frac{v}{V} \propto \frac{\cos\theta}{\cos\varphi + \frac{m}{M}\cos\delta\cos\theta + \frac{m}{m_e}\sin\delta\sin\theta}$$

Trong đó $\theta$ là góc của điểm chạm, $\varphi$ là góc ma sát, $m$, $M$, $m_e$ là khối lượng bi, cơ và đầu ngọn. $\varphi$ lấy từ giới hạn bám, nên ngay tại giới hạn, cú trượt trùng với cú đánh sạch. Điều duy nhất còn giả định: khi trượt, ma sát giảm từ 0 đến 30%. Cơ đánh đủ lơ, chạm 0,56–0,60R: bi lệch 4–15°, còn 42–89% tốc độ. Chưa tính cổ ngọn cơ đập thêm vào bi.

## 9. Số bi ăn khi phá 9 bi xếp cao
Ngắm nửa bi 1 từ mép break box, 250 cú mỗi ô, độ lệch tay ngẫu nhiên theo phân bố chuẩn. Trận thật đếm được 0,9–1,3 bi mỗi cú.

| Độ lệch tay | 8 m/s | 9 m/s | 10 m/s |
|---|---|---|---|
| 0,13° | 1,59 | 1,40 | 1,29 |
| 0,26° | 1,32 | 1,17 | 1,07 |
| 0,38° | 0,96 | 0,83 | 0,80 |
| 0,51° | 0,85 | 0,84 | 0,78 |

Đo lại sau khi đổi ma sát băng (mục 16). Ở lực phá nhà nghề (khoảng 10 m/s), độ lệch đến 0,26° nằm trong khoảng đếm được; lệch nhiều hơn thì thấp hơn một chút. Độ lệch tay thật của người chơi thì chưa có số đo.

## 10. Áp phê vào băng và cú nhảy
**Áp phê.** Quy tắc 1/2/3 điểm cho 1/3, 2/3 và hết phê là ước chừng: nguồn nói nó đổi theo cú đánh và mặt bàn, và không nêu tốc độ. Nếu xoáy ngang không hao trên nỉ, game cho 1,01 / 1,98 / 2,91 điểm ở 1,5 m/s. Mức hao 10 rad/s² trong game là số đo từ thử nghiệm quay bi ([TP B.2](https://drdavepoolinfo.com//technical_proofs/new/TP_B-2.pdf)), nên còn 0,45 / 1,5 / 2,5. Giữ số đo, không chỉnh theo quy tắc. Đánh mạnh hơn thì xoáy hao ít hơn trên đường tới băng.

**Cú nhảy**, đối chiếu [Billiards Digest 10/2023](https://drdavepoolinfo.com/bd_articles/2023/oct23.pdf). Bài này không có số đo độ cao hay quãng bay, chỉ mô tả xu hướng.

| Dựng cơ, lực | Đỉnh | Rơi ở | Qua được bi chắn cách |
|---|---|---|---|
| 35°, 75 | 7,5 cm | 121 cm | 12,5–43,5 cm |
| 45°, 75 | 11,4 cm | 122 cm | 5,5–48 cm |
| 60°, 75 | 17,1 cm | 106 cm | 2–42,5 cm |
| 45°, 50 | 5,5 cm | 59 cm | không qua |

## 11. Chạm hai lần (double hit)
Trước đây bi cái sát bi mục tiêu vẫn đánh thẳng và kéo về được. Ngoài đời đầu cơ theo đà chạm bi cái lần nữa: lỗi theo WPA 3.7.

**Cơ học.** Cơ khối lượng $M$, hệ số nảy $e$, chạm lệch $r$ (đơn vị R); sau cú chạm cơ còn tốc độ

$$\frac{v_{cơ}}{v_{bi}} = \frac{1 + m/M + 2{,}5r^2}{1+e} - \frac{m}{M}$$

tức 0,445 khi chạm giữa và khoảng 0,8 khi chạm ở 0,5R. Đầu cơ đi tiếp theo trục cơ và bị hãm 20 m/s² (dừng trong 14 cm). Cơ dốc xuống thì phải dừng trước khi chạm nỉ, nên dựng cơ làm quãng theo cơ ngắn lại. Bi cái bị chặn lại mà đầu cơ đuổi kịp thì nhận thêm một xung, có ma sát 0,6. Xung tính theo tốc độ tương đối tại đúng điểm chạm, gồm cả xoáy của bi, nên tổng năng lượng không bao giờ tăng.

```mermaid
flowchart LR
  A[Đánh] --> B[Bi cái rời cơ, đầu cơ đi tiếp và hãm]
  B --> C{Bi cái chạm bi hoặc băng?}
  C -- chưa --> D[Cơ dừng, không ảnh hưởng]
  C -- rồi --> E{Đầu cơ đuổi kịp?}
  E -- không --> D
  E -- có --> F[Xung thứ hai]
  F --> G{Chỉ chạm bi đã dính sẵn?}
  G -- đúng --> H[Hợp lệ]
  G -- sai --> I[Lỗi: chạm hai lần]
```

Tốc độ bi cái (m/s) bắt đầu bị chạm hai lần:

| Khe hở | Thẳng, chạm giữa | Thẳng, kéo 0,4R | Cắt 20° | Cắt 40° | Cơ nhảy |
|---|---|---|---|---|---|
| 1 mm | 0,50 | 0,35 | 0,65 | không | 1,10 |
| 5 mm | 1,10 | 0,70 | 1,45 | không | 2,30 |
| 22 mm (một viên lơ) | 2,25 | 1,40 | 4,45 | không | 4,70 |
| 80 mm | 4,20 | 2,70 | không | không | không |

**Đối chiếu** ([BD 9/2009](https://drdavepoolinfo.com/bd_articles/2009/sept09.pdf), [BD 7/2022](https://drdavepoolinfo.com/bd_articles/2022/july22.pdf)):

| Nguồn nói | Game |
|---|---|
| Kéo qua khe nhỏ: bi cái vọt lên trước rồi mới kéo ngược về | Đạt |
| Đánh chéo góc là cách chắc nhất | Đạt |
| Phê phía trong dễ tránh hơn phía ngoài | Đạt |
| Cơ nhảy nhẹ dễ tránh hơn | Đạt |
| Khe rất nhỏ thì cơ phải gần đứng; dựng cao chưa chắc đã thoát | Đạt |
| Khe không quá nhỏ thì dựng cơ là dễ tránh | Đạt: khe 4 cm, kéo 0,4R thì cơ nằm bị từ 1,9 m/s, dựng 20° trở lên không bị (thử tới 6 m/s) |
| Bi dính sẵn thì đánh thẳng vào được | Đạt |

**Giả định:** mức hãm 20 m/s² không có nguồn. Nó quyết định khe hở nào còn an toàn, không quyết định hướng của các kết luận trên. Game coi người chơi luôn hãm cơ hết sức khi cần.

Màn hình: bật trợ giúp thì báo trước "Chạm 2 lần"; tắt trợ giúp chỉ báo sau cú đánh. Bi cái dính bi thì có dòng nhắc.

## 12. Quãng bi chạy
| Mốc | Nguồn | Game |
|---|---|---|
| Bi lăn chạm đầy: bi mục tiêu đi xa gấp mấy bi cái | 6–8 ([BD 3/2009](https://drdavepoolinfo.com/bd_articles/2009/march09.pdf)) | khoảng 7 |
| Bi lăn: hai bi đi xa bằng nhau | cắt hơn 30° một chút | 30–36° |
| Bi trượt (stun): bằng nhau | 45° | 40–50° |
| 1,5 / 3 / 7 mph đi được mấy chiều bàn | 0,90 / 1,68 / 3,0 ([TP B.6](https://drdavepoolinfo.com/technical_proofs/new/TP_B-6.pdf)) | 0,92 / 1,77 / 3,07 |
| 12 / 20 mph | 3,69 / 4,72 (tính với băng nảy 0,7) | 3,89 / 5,06 |

## 13. Bảng tỉ số
Theo góp ý: bảng ở giữa phía trên che tầm nhìn. Nay nằm góc trên trái, rộng 232 px (điện thoại 208 px), hai người xếp dọc, câu chữ ngắn hơn. Bảng phân tích nằm ngay dưới nó.


## 14. Mắt và tay khi dựng cơ
Theo góp ý: người thuận tay phải bị đặt mắt ở bên phải đường ngắm, ngay phía cán cơ. Đúng ra tay phải cầm cán cơ ở bên phải, nên thân và mắt ở bên trái.

- Từ 30° đến 44° mắt chuyển dần sang bên tay kê; từ 44° trở lên đứng hẳn bên đó. Tay trái đối xứng.
- Đổi bên thì cẳng tay kê cũng phải đổi hướng, nếu không nó vươn vào từ phía ngược lại. Bàn tay nay xoay 50° quanh cơ (trước là 90°).
- Cơ càng đứng thì người càng rướn tới: mắt cách bi 0,4 m ở 45°, còn 0,25 m ở 85°. Đứng xa hơn thì bàn tay che bi.
- Vị trí mắt và tay chọn bằng cách dò các thế không che bi, không phải đo từ người thật.

## 15. Lùi ra, tiến lại khi ngắm
- Khi đứng: phím W, S, lăn chuột hoặc thanh Xa/Gần. Khoảng cách 0,4–2,6 m, mặc định 1,25 m. Mắt luôn ở trên đường ngắm nên hướng cơ giữ nguyên.
- Lùi xa thì nhìn dọc đường ngắm thoải hơn (góc nhìn xuống bi cái còn dưới 17°). Từ 1,4 m người chơi cầm cơ theo nên cơ và tay không hiện trên bàn.
- Cơ dựng trên 30° thì không bước vào gần hơn được, game báo lý do. Lùi ra vẫn được.
- Cúi xuống rồi đứng dậy vẫn giữ chỗ đứng; sau mỗi cú đánh thì về mặc định.
- Đi quanh bàn chuyển từ phím W sang phím V.

## 16. Đường bi nhiều băng
Trước đây chưa từng so với nguồn. Đối chiếu với các hệ đếm điểm của Billiards Digest: [2-1, tháng 6/2010](https://drdavepoolinfo.com/bd_articles/2010/june10.pdf), [2-1, tháng 1/2024](https://drdavepoolinfo.com/bd_articles/2024/jan24.pdf), corner-5 [tháng 11/2010](https://drdavepoolinfo.com/bd_articles/2010/nov10.pdf), [12/2010](https://drdavepoolinfo.com/bd_articles/2010/dec10.pdf), [1/2011](https://drdavepoolinfo.com/bd_articles/2011/jan11.pdf).

**Lỗi tìm được:** bi lăn không phê đi ngắn hơn thực tế, càng rộng góc càng ngắn. Ma sát giữa bi và băng đặt 0,3, bi trượt trên cao su thay vì bám. Nâng lên 0,45.

| Đường 2-1 ở 1,5 m/s, lệch so với lỗ góc (điểm, âm là ngắn) | 2 | 3 | 4 | 5 | 6 |
|---|---|---|---|---|---|
| Ma sát 0,3 | −0,04 | −0,06 | −0,09 | −0,12 | −0,16 |
| Ma sát 0,45 | 0,00 | 0,00 | +0,02 | +0,02 | +0,02 |

Ở 3 m/s các đường này ngắn lại 0,14–0,26 điểm, đúng chiều nguồn nói.

**Corner-5** (băng 3 = số cơ − số băng 1), phê thuận, 2,5 m/s, sai số cho phép 0,35 điểm:

| Đường | Hệ nói | Game (phê 80%) | Game (phê 50%) |
|---|---|---|---|
| 5 − 3 | 2 | 2,3 | 2,1 |
| 5 − 2 | 3 | 3,0 | 2,7 |
| 4,5 − 1,5 | 3 | 3,0 | 2,7 |
| 4 − 1 | 3 | 3,0 | 2,7 |
| 6 − 3 | 3 | 3,1 | 2,8 |

- Tốc độ 1,5–3,5 m/s chỉ đổi điểm tới ở băng 3 khoảng 0,1 điểm. Nguồn cũng nói vậy.
- Phê 50%: đường 5 − 3 hụt lỗ góc khoảng nửa điểm (nguồn: gần một điểm). Đường 5 − 2 về gần lỗ góc, đúng như nguồn nói về bàn bida lỗ.
- Hai bài học đổi cú mẫu theo đường băng mới: `quy-tac-45-do` (lực 37), `pha-9-cao-lo-giua` (hướng 6,84°, chạm −0,18R).

**Hệ Plus** ([BD 8/2010](https://drdavepoolinfo.com/bd_articles/2010/aug10.pdf)): đếm băng ngắn từ lỗ góc xa là 1, mỗi nửa điểm thêm 1; bi cái về băng dài ở số cơ + số đó. Phép kiểm này làm sau khi đã chốt ma sát băng, không chỉnh gì thêm.

| Đường (2 m/s) | Hệ nói | Phê 60% | Phê 80% |
|---|---|---|---|
| 3 + 5 (đường chuẩn) | 8 | 8,4 | 7,8 |
| 4 + 3 | 7 | 7,4 | 7,0 |
| 2 + 5 | 7 | 6,9 | 6,6 |
| 3 + 3 | 6 | 6,5 | 6,2 |
| 2 + 3 | 5 | 5,4 | 5,2 |
| 1 + 3 | 4 | 4,3 | 4,1 |

**Cú bank** (bi mục tiêu vào băng 25°, lăn không phê): đánh mạnh thì ngắn lại, đúng chiều nguồn nói. Tỉ số tan góc ra trên tan góc vào là 1,24 ở 1,5 m/s, 1,08 ở 2,5 m/s, 0,83 ở 4 m/s, 0,76 ở 6 m/s.

**Hai bài học mới** dạy đường 2-1 và hệ góc 5. Cú mẫu đạt ở mọi độ dốc cơ có thể gặp, kể cả khi lệch hướng 0,3° hoặc lệch lực 6%. Bài hệ góc 5 mà quên phê thì trượt.

## 17. Phím bấm

Người chơi báo lỗi ở các phím Q W E R A S D F V. Lỗi tìm ra và đã sửa:

| Lỗi | Trước | Sau |
|---|---|---|
| Giữ V hoặc R | Bật tắt liên tục | Mỗi lần nhấn chỉ tính một lần |
| Giữ Space | Bi dừng là bắn tiếp | Phải nhả ra rồi nhấn lại |
| Cmd+A, Cmd+D | Cơ quay mãi, vì macOS không báo nhả phím | Tổ hợp phím không vào game |
| Bộ gõ Telex: W thành "ư" | Tính thành A, cơ quay trái | Đọc lại đúng phím, báo người chơi chuyển sang tiếng Anh |
| S khi đang cúi | Nắm cơ, nhích chuột là có thể đánh | S nâng đầu lên; nắm cơ chuyển sang F |
| Vừa chọn trong danh sách | Mọi phím chữ mất tác dụng | Phím chữ vẫn vào game |
| Góc 3D, Trên | A D W S không làm gì | A D chỉnh hướng, W S lại gần, lùi ra |

| Phím | Đứng | Cúi | Đi quanh | 3D, Trên, Ngắm má |
|---|---|---|---|---|
| A D | Xoay hướng ngắm | Xoay chậm | Bước ngang | Xoay hướng ngắm |
| W S | Lại gần, lùi ra | Hạ, nâng đầu | Tiến, lùi | Phóng to, thu nhỏ |
| Q E | Hạ, dựng cơ (cả cơ nhảy, 10–60°) | Hạ, dựng cơ | Báo phải quay lại trước | Hạ, dựng cơ |
| F | Cúi xuống | Giữ để nắm cơ, chuột đẩy cơ | Cúi xuống | Không dùng |
| V | Đi quanh | Đi quanh | Về chỗ đứng | Vào góc người chơi và đi quanh |
| R | Xem lại cú vừa đánh | như bên trái | như bên trái | như bên trái |

## 18. Kiểm độc lập phần băng, tay cầu, bài kick

`qa-verifier` tự viết phép đo riêng, không dùng lại hàm của bộ test. AC17, AC18, AC19 đạt. 36.000 cú đánh ngẫu nhiên trên ba tốc độ nỉ: không tăng năng lượng, không NaN, không kẹt bi, dự đoán trùng với cú đánh thật.

| Lỗi tìm ra | Xử lý |
|---|---|
| Bài kick đếm cả băng chạm sau khi trúng bi, nên đi vòng băng khác vẫn đạt | Thêm mục tiêu `railsFirst`: các băng phải chạm trước bi đầu tiên, theo thứ tự |
| Cơ nhảy từ 42° trở lên không có tay cầm | Tay cầm trên không, ngón mở rộng hơn cho thân cơ nhảy |
| Tay cầm trên không lún vào bi bên cạnh, sâu nhất 15 mm, 8 trên 494 thế | Tay trượt lên cán cơ tới chỗ trống; đo lại 0 trên 494 |

| Gần 28°, ở thế nhiều bi, xoay ngắm làm tay đổi kiểu rồi đổi lại ngay: 2 lần trong 30.000 bước 0,1° | Tay trên không chỉ hạ xuống bàn khi chỗ đó còn vừa lúc ngắm lệch 1° mỗi bên; đo lại 0 lần |

Còn để lại, vì rất hiếm và không ảnh hưởng cú đánh: hai bi kẹt sát băng có thể rung rất nhẹ trong 0,1 giây.

Hai điểm cần đọc đúng về phép đo:
- "Đánh mạnh thì dài" của hệ Plus chỉ thấy rõ ở đường 3 + 5 và 2 + 5; các đường ngắn gần như không đổi.
- Test của AC18 và AC19 vẫn đạt khi đổi ma sát băng từ 0,2 đến 1,0. Chỉ AC17 và AC2 giữ con số 0,45.

## 19. Soát cho iPhone

Máy phát triển không có Xcode nên chưa chạy được trên iPhone giả lập. Phần này soát code theo cách Safari hoạt động, thử ở cỡ 375×812 và giả lập mất bộ nhớ đồ họa.

| Vấn đề | Xử lý |
|---|---|
| Ô chọn và ô gõ chữ 13–14 px: iPhone tự phóng to trang khi chạm vào | Đặt 16 px trên màn hình cảm ứng |
| Chạm nhanh hai lần vào nút có thể bị hiểu là phóng to | `touch-action: manipulation` cho mọi nút và ô chọn |
| Chuyển sang ứng dụng khác, máy thu lại bộ nhớ đồ họa: quay lại thì mất ánh phản chiếu của phòng | Dựng lại ảnh phản chiếu khi được trả bộ nhớ. Lệch lớn nhất so với trước khi mất: 2,65 trên 255 nếu không sửa, 0,02 khi đã sửa |

Vẫn cần thử trên điện thoại thật: âm thanh, tốc độ khung hình, vuốt từ mép màn hình.

## 20. Bi lệch do ma sát (throw)

Hai bi cọ vào nhau lúc chạm nên bi mục tiêu không đi đúng đường nối tâm. Phần này đo để đối chiếu, **không chỉnh hằng số nào**. Nguồn không ghi tốc độ theo m/s; ở đây lấy nhẹ = 1 mph, vừa = 3 mph, mạnh = 7 mph.

| Cú đánh | Nguồn | Game |
|---|---|---|
| Cắt 10°, đứng bi, mọi lực | Khoảng 1,5° | 1,41–1,47° |
| Cắt 35°, đứng bi, nhẹ | Gần 6° | 5,8° |
| Cắt 30°, đứng bi, vừa | 4,1° | 4,6° |
| Cắt 30°, cule hoặc trô, vừa | 0,9° | 0,95° |
| Bi thẳng, phê 35% | 3,8° | 3,7° |
| Bi thẳng, phê 15%, nửa cule | 1,2° | 1,3° |
| Bi thẳng, phê 75%, đủ cule | Khoảng 1° | 1,0° |
| Lượng phê làm bi lệch nhiều nhất, nhẹ | 50% | 55% |
| Lượng phê để nửa bi không lệch | 40% | 38% |
| Hai bi dính nhau, 30° (số đo thật) | 5,16° | 5,3° |
| Cùng góc, đứng bi, không dính (số đo thật) | 4,95° | 4,75° |

**Chỗ còn khác:**
- Bảng trên lấy "vừa" = 3 mph (1,34 m/s) là đoán. Ở tốc độ đó cú cắt mỏng 60–75° lệch ít hơn biểu đồ 0,7–0,9°. Thử nhiều tốc độ thì 1,1 m/s khớp nhất với cả hai đường cong đứng bi và cule (bài tháng 10/2006): 11 điểm lệch không quá 0,65°, riêng cú cắt mỏng 0,05–0,4°. Điểm lệch nhiều nhất là cắt 30° đứng bi, game cao hơn 0,64°.
- Bài tháng 12/2006 cho phê 25% lệch 1,8°, còn game cho 2,6°. Bài tháng 11/2006 cùng tác giả (phê 35% lệch 3,8°) và quy tắc 40% lại khớp với game, nên không chỉnh theo số tháng 12.

**Hiện cho người chơi:** bảng "Phân tích cú đánh" có thêm dòng "Lệch do ma sát", ví dụ "3.4° (dày hơn)". Dòng này ẩn khi bi mục tiêu chạm thêm bi khác ngay lúc đó, vì khi ấy không tách được phần nào do ma sát, phần nào do bi bên cạnh.

Dòng tóm tắt sau cú đánh cũng ghi độ lệch khi từ 1° trở lên, vì điện thoại ẩn bảng phân tích.

**Bài học mới:** `lech-do-ma-sat`, "Cắt bi khi đứng bi: ngắm mỏng hơn", nhóm Đứng bi, trô, cule. Ngắm đúng má 1/2 thì trượt lỗ, chỉnh hướng cơ 0,4° sang phải thì vào. Khoảng hướng cơ đưa được bi vào lỗ rộng khoảng 0,4°, gần như nhau khi cơ dốc 3°, 5° và 8°. Đánh giữa bi thì bi 1 dễ vào nhưng bi cái dừng cách vòng tròn hơn nửa mét, nên không lách được.

Nguồn: Billiards Digest [9/2006](https://drdavepoolinfo.com/bd_articles/2006/sept06.pdf), [10/2006](https://drdavepoolinfo.com/bd_articles/2006/oct06.pdf), [11/2006](https://drdavepoolinfo.com/bd_articles/2006/nov06.pdf), [12/2006](https://drdavepoolinfo.com/bd_articles/2006/dec06.pdf), [1/2007](https://drdavepoolinfo.com/bd_articles/2007/jan07.pdf); [bi dính nhau](https://drdavepoolinfo.com/faq/throw/frozen/).

## 21. Bi cái đi đâu khi trô và khi áp phê

Đo để đối chiếu, **không chỉnh hằng số nào**.

**Quy tắc chia ba khi trô.** Gọi góc cắt là $A$. Nguồn định nghĩa lượng trô "chuẩn" là lượng làm bi cái rẽ 90° ở cú nửa bi ($A = 30^\circ$). Với lượng trô đó, đường bi cái rẽ góc $180^\circ - 3A$.

| Góc cắt | Quy tắc | Game |
|---|---|---|
| 10° | 150° | 142° |
| 15° | 135° | 126° |
| 20° | 120° | 112° |
| 25° | 105° | 100° |
| 30° | 90° | 90° (mốc) |
| 35° | 75° | 81° |
| 40° | 60° | 72° |

Kết quả gần như nhau với lực 2–4 m/s và khoảng cách 0,3–1 m. Đây là quy tắc ước lượng, nguồn không cho sai số.

**Bạt và cong khi áp phê.** Các bài báo mô tả bằng lời, chỉ có một cặp số đo.

| Nhận định của nguồn | Game (phê 0,35R, cơ dốc 5°) |
|---|---|
| Cú ngắn, mạnh: bạt là chính; trô giữ độ lệch nhiều hơn cule (đo được 2,4° và 1,9°) | Trô 1,9°, cule 1,4° |
| Trô cong muộn hơn nhưng nhiều hơn cule | Hướng cuối: trô −0,3°, cule +0,7° |
| Cú dài, chậm: trô có thể vượt qua đường ngắm, cule thì không | Trô −0,1°, cule +0,7° tại 2 m |

Dấu dương là cùng phía bạt. Nguồn không ghi lượng phê và độ dốc cơ của cặp số đo, nên chỉ so được chênh lệch (đều 0,5°).

**Hiện cho người chơi:** bảng "Phân tích cú đánh" có thêm dòng "Bi cái đổi hướng". Dòng cũ chỉ báo hướng ngay lúc rời bi, giống nhau dù cule hay trô. Dòng mới báo góc rẽ khi bi đã lăn: cùng má 1/2, cule 33°, đánh giữa 42°, trô mạnh 89°.

Nguồn: Billiards Digest [3/2006](https://drdavepoolinfo.com/bd_articles/2006/march06.pdf), [10/2007](https://drdavepoolinfo.com/bd_articles/2007/oct07.pdf), [3/2008](https://drdavepoolinfo.com/bd_articles/2008/march08.pdf); [quy tắc chia ba](https://drdavepoolinfo.com/faq/draw/trisect/).

## 22. Bảng phân tích trên màn hình nhỏ

Trên điện thoại, thẻ "Phân tích cú đánh" chỉ còn hai số khi tập tự do, và ẩn hẳn trong bài học, ván đấu và góc nhìn Người chơi. Vì vậy các dòng "Lệch do ma sát" và "Bi cái đổi hướng" ở mục 20 và 21 không xem được trên điện thoại.

- Bảng "Điều khiển" trên màn hình nhỏ (rộng tới 760 px hoặc cao tới 640 px) có đủ các số này, ngay dưới chỗ chỉnh điểm chạm. Chọn đường bi "tắt" thì phần này cũng ẩn.
- Sửa lỗi có sẵn: điện thoại nằm ngang mà mở bảng thì thanh nút dưới bị cắt bên trái và đè lên bảng. Giờ thanh này ẩn khi mở bảng, giống màn hình dọc.

Đã xem trong trình duyệt ở 375×812, 812×375 và 1440×900, không có lỗi console mới. Chưa xem trên điện thoại thật.

## 23. Soát trước khi đưa lên

- Đọc lại toàn bộ thay đổi từ sau `27f6d50`. Sửa một chỗ: độ lệch do bi dính bên cạnh gây ra từng bị ghi là "do ma sát".
- Chơi cả 13 bài học trong trình duyệt: cú khởi đầu chưa đạt, cú mẫu đạt, nút "Thử lại" trả đúng cú khởi đầu, không có lỗi console mới.

## 24. Tốc độ tính đường bi

Mỗi lần đổi hướng ngắm, game chạy thử cả cú đánh để vẽ đường bi. Một khung hình ở 60 fps chỉ có 16 ms, nên phần này quyết định ngắm có mượt trên điện thoại hay không.

| Thời gian một lần tính, 15 bi rải trên bàn (trung vị, trên máy phát triển) | Trước | Sau |
|---|---|---|
| Trong trình duyệt (Chrome 156) | khoảng 11,8 ms | 4,2 ms |
| Trong Node | 14,9 ms | 1,9 ms |

Cả khung hình khi đang ngắm (chưa tính phần vẽ của card đồ họa) còn khoảng 5,5–7,5 ms trong trình duyệt.

Nguyên nhân: mỗi bước đều kiểm miệng lỗ, va chạm và ma sát cho cả những bi ở giữa bàn hoặc đang đứng yên. Giờ `js/physics.js` bỏ qua các phép kiểm chắc chắn không cho kết quả gì. Vật lý không đổi: 4.000 cú ngẫu nhiên và các cú phá mọi loại khuôn cho kết quả trùng khít bản cũ từng con số. Chưa đo trên điện thoại thật.

## 25. Xoáy truyền sang bi mục tiêu

Đo để đối chiếu, **không chỉnh hằng số nào**.

| Mốc | Nguồn | Game |
|---|---|---|
| Phần xoáy ngang truyền sang, tối đa | $5/14 = 35{,}7\%$ (tính) | 35,3% |
| Bi mục tiêu nhận nhiều xoáy nhất | Đánh nhẹ, khoảng 50% phê | 1 m/s, 40–60% phê |
| Đánh thẳng vào bi với phê trái, bank ngang bàn | Bi về lệch phải, đánh nhẹ tới vừa | Lệch phải 0,45–0,7 điểm ở 2 m/s, 25–50% phê (nguồn không cho số) |

Khi bi cái đã lăn, phần truyền chỉ còn 2–9%. Vậy muốn bẻ góc bank bằng phê thì bi cái phải còn trượt lúc chạm.

Nguồn: Billiards Digest [3/2007](https://drdavepoolinfo.com/bd_articles/2007/march07.pdf), [TP A.27](https://drdavepoolinfo.com/technical_proofs/new/TP_A-27.pdf), [truyền xoáy](https://drdavepoolinfo.com/faq/throw/spin-transfer/).

## 25. Bi vào băng ở góc xiên

Mục 6 từng ghi chỗ lệch của kick góc rộng chỉ có một số từ một bàn, nên chưa sửa. Lần này tìm thêm được một bảng số đo thật: Alciatore và Jewett, tháng 3/2009, quay chậm bi lăn không phê ([TP B.11](https://drdavepoolinfo.com/technical_proofs/new/TP_B-11.pdf)). Góc tính từ băng; "sau khi cong" là hướng bi khi đã lăn lại.

| Góc vào | Đo được | Game trước | Game nay |
|---|---|---|---|
| 10° | 3,5° | 5,9° | 2,9° |
| 20° | 8,4° | 15,9° | 8,4° |
| 30° | 16,9° | 25,2° | 17,6° |
| 40° | 25,2° | 33,4° | 28,2° |
| 50° | 35,7° | 42,5° | 40,5° |
| 60° | 48,7° | 52,7° | 52,3° |
| 70° | 64,1° | 64,2° | 64,2° |
| 80° | 75,5° | 76,9° | 76,9° |

**Nguyên nhân:** game cho băng một độ nảy như nhau ở mọi góc. Số đo cho thấy bi càng chạy dọc băng thì bật ra càng yếu.

**Sửa:** độ nảy giảm dần theo phần tốc độ dọc băng, tối đa 36%, đủ mức này khi góc vào nhỏ hơn khoảng 32°. Vào thẳng góc thì không đổi. Đây là đường cong khớp theo số đo, không phải suy ra từ cơ học.
- Phê thuận làm bi lăn theo băng nên chỉ tính một nửa phần giảm đó. Nếu không, hệ corner-5 lệch tới 0,7–1,1 điểm.
- Không áp dụng cho má lỗ: áp vào thì lỗ góc nhận bi mạnh rộng gần bằng bi chậm, trái số đo ở AC5.

| Đường kick 2-1, bi lăn 1,5 m/s, lệch so với lỗ góc (điểm, dương là dài) | 5 | 6 | 8 | 9 |
|---|---|---|---|---|
| Trước | +0,02 | +0,02 | +0,01 | −0,03 |
| Nay | +0,06 | +0,12 | +0,37 | +0,59 |
| Nguồn | về đúng góc | hơi dài | | dài khoảng 2/3 |

**Kiểm chéo, không chỉnh thêm:**
- Kick bi nằm cách băng một viên ([BD 7/2010](https://drdavepoolinfo.com/bd_articles/2010/july10.pdf)): nguồn ăn được ở 5–35°. Ở 1 m/s, góc 25–35°: game trước chạm quá mỏng 31–41°, nay lệch 3–12°. Ở góc dưới 20° game nay chạm quá dày.
- Corner-5 vẫn trong 0,35 điểm. Phê 50% gần hệ hơn trước: đường 5 − 2 ra 2,9 (trước 2,7).
- Phá 9 bi xếp thấp, bi 1 một băng về góc đầu bàn: nay vào khi chạm 0,64–0,68 bi, đúng "khoảng 2/3 bi" của nguồn. Trước phải 0,70–0,72.
- 89.000 cú ngẫu nhiên trên ba loại nỉ: không tăng năng lượng, không kẹt bi.

**Còn chưa chắc:**
- Các nguồn không khớp nhau ở góc rất nhỏ. Jewett nói cú kick gần song song giữ khoảng 70% độ dốc, bảng đo cho 35–41%.
- Số đo chỉ có với bi chậm. Cú mạnh dùng chung đường cong này.
- Bảng số bi ăn ở mục 9 chưa đo lại sau thay đổi này; khoảng cho phép ở AC7 vẫn đạt.

**Bài học đổi theo:** `kick-ba-bang-goc-5` (bi 1 dời 6 cm về phía trái để quên phê thì vẫn trượt), `quy-tac-45-do` (cú mẫu lực 38).
