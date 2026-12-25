# T-011: Massé, đặt bi cái bằng cách ấn giữ, vạch xếp bi và break box

| Status | Quy mô | Ngày tạo | Cập nhật | Liên quan |
|---|---|---|---|---|
| Done | L | 2026-12-24 | 2026-12-24 | T-008, T-010, ADR-0004 |

## 1. Nghiệp vụ

### 1.1 Bối cảnh & mục tiêu
- **Vấn đề:**
  - Massé: cơ thường không dựng được (chỉ gậy nhảy có thanh độ nâng, tối đa 60°). Nếu dựng 70–85°, bi cái nảy cao 8–36 cm rồi có thể bay khỏi bàn.
  - Đặt bi cái: khi tập tự do phải chọn công cụ "Di chuyển bi"; khi đang cúi thì không kéo được.
  - Vạch kẻ: nỉ chỉ có ba chấm. "Break box" trong game đang là cả vùng sau head string, sai với luật.
  - Luật phá theo bản cũ: WPA nay đặt bi 9 trên foot spot.
- **Thành công khi:** đánh được massé né bi cản với đường cong đúng lý thuyết; được cầm bi thì ấn giữ là kéo; phá 9 bi xếp cao chỉ đặt được bi cái trong break box đúng kích thước.

### 1.2 Phạm vi
| In scope | Out of scope |
|---|---|
| Dựng cơ thường tới 85°, vật lý, tay và dáng đứng massé, vạch ngắm | Rách nỉ, trượt cơ (miscue) |
| Ấn giữ bi cái để đặt ở mọi góc nhìn | Kéo bi mục tiêu không qua công cụ |
| Vạch trên nỉ theo loại ván, break box, luật phá 9 và 10 bi | Luật 14.1, đồng hồ tính giờ |

### 1.3 Yêu cầu
| ID | Tôi muốn | Để |
|---|---|---|
| T-011.R1 | Dựng cơ thường tới 85° và đánh massé | Né bi cản như ngoài đời |
| T-011.R2 | Thấy hướng cuối của bi khi ngắm massé | Tập được cách ngắm |
| T-011.R3 | Ấn giữ vào bi cái là kéo được khi được đặt bi | Không phải chọn công cụ |
| T-011.R4 | Nỉ có vạch đúng quy cách của ván đang chơi | Giống bàn thi đấu |
| T-011.R5 | Phá 9 bi xếp cao chỉ được đặt bi cái trong break box | Đúng luật giải |

### 1.4 Tài liệu gốc
| Nguồn | Nội dung dùng |
|---|---|
| WPA Rules of Play, hiệu lực 21/10/2026, 2.1 | Vạch được kẻ: head string, foot spot, head spot, long string từ foot spot tới băng cuối, khung tam giác (vẽ viền hoặc dấu canh) |
| WPA Rules 5.2, 5.3, 5.7, 6.3, 6.9 | Bi 9 trên foot spot; phá 9 hoặc 10 bi không rơi bi và dưới 4 bi chạm băng là lỗi; mọi lỗi thường: đặt bi tự do toàn bàn |
| WPA Regulations 16 | Luật ba bi: ít nhất 3 bi rơi lỗ hoặc qua head string |
| World Nineball Tour Event Rules, mục 1, 3 | Hình break box; bi 9 trên foot spot |
| Alciatore, TP A.19 và bài 11/2005, 4/2011 | Công thức massé, cách ngắm Coriolis (BAR), kỹ thuật |

WPA **không** quy định break box; hộp này của World Nineball Tour. Văn bản không ghi số đo, chỉ có hình dựng: nối viên kim cương thứ nhất và thứ ba trên băng đầu với foot spot, chỗ cắt head string là hai cạnh hộp. Nét và cách khung tam giác bao nhiêu cũng không có trong tài liệu.

### 1.5 Business rules
- **BR1 Break box:** nửa bề rộng
  $$ w = \frac{h_y}{2}\cdot\frac{2x_F}{x_F + h_x + 0{,}125} = 0{,}1986\ \text{m} $$
  với $x_F = 0{,}635$; hộp kéo từ head string tới băng đầu. Tâm bi cái phải nằm trong hộp; nằm trên head string cũng không hợp lệ.
- **BR2 Vùng đặt bi khi phá:** 9 bi xếp cao: break box. Còn lại: sau head string.
- **BR3 Luật ba bi:** áp dụng cho 9 bi xếp cao, bật sẵn, tắt được khi tạo ván. Không đạt: đối thủ chơi tiếp (không được push-out) hoặc trả lượt; bị trả lượt thì người phá được push-out. Bi 9 rơi ở cú đó được đặt lại.
- **BR4 Lỗi khi phá:** 9 và 10 bi: đối thủ đặt bi toàn bàn. 8 bi: sau head string như hiện nay.
- **BR5 Bi bị đầu cơ giữ lại:** sau khi chạm nỉ, bi chỉ nảy lên được với tốc độ
  $$ u \le v\,\frac{\cos^2\varphi - r}{\sin\varphi} $$
  vì nhanh hơn thế là chạm lại đầu cơ đang lao tới; $r \approx 0{,}445$ là tỉ số tốc độ cơ còn lại trên tốc độ bi với cơ 19 oz. Từ khoảng 48° trở lên bi không nảy. Gậy nhảy nhẹ và được giữ lại nên không áp dụng.
- **BR6 Lực massé:** tốc độ tối đa giảm dần từ mức thường ở 30° xuống 5,5 m/s (12 mph, mức cao nhất trong TP A.19) ở 60° trở lên.
- **BR7 Đặt bi:** được phép khi tập tự do, khi phá và khi đối thủ phạm lỗi. Bài học thì không.

## 2. Acceptance criteria
| ID | Yêu cầu | Then |
|---|---|---|
| AC1 | R1 | Hướng cuối lệch công thức Coriolis không quá 0,5° khi tắt squirt, ở mọi cặp (45–85°, điểm chạm, 1–5,5 m/s) |
| AC2 | R1 | Các ca vẽ trong TP A.19 (70, 75, 80, 85°; 6, 9, 12 mph): bi nảy không quá 1 cm, không rời bàn |
| AC3 | R1 | Tốc độ càng cao đường cong càng xa, hướng cuối không đổi |
| AC4 | R1 | Cú dưới 35° và gậy nhảy cho kết quả y như trước |
| AC5 | R1 | Đứng thẳng, tay kê cao, cơ không xuyên tay, bi, băng, người ở 45–85° |
| AC6 | R2 | Vạch hướng cuối trùng với hướng bi lăn trong dự đoán, sai không quá 3° |
| AC7 | R1 | Ít nhất 3 thế có bi cản: bắn thẳng bị chặn, massé chạm được bi mục tiêu |
| AC8 | R3 | Ấn giữ bi cái rồi kéo ở góc trên, xoay, đứng, đang cúi; chuột và chạm |
| AC9 | R3 | Kéo ra ngoài vùng: bi trượt theo mép vùng, không chồng lên bi khác |
| AC10 | R3 | Khi không được đặt bi, giữ vào bi cái không làm bi di chuyển; kéo cơ để đánh lúc cúi vẫn như cũ |
| AC11 | R4 | Vạch đổi theo ván: tam giác 15, thoi 9, tam giác 10; bi nằm lọt trong khung; tắt được |
| AC12 | R5 | Đặt bi cái ngoài break box khi phá 9 xếp cao bị từ chối ở mọi đường (kéo, link, mặc định) |
| AC13 | R5 | Luật ba bi và lỗi phá đúng BR3, BR4, có test cho từng nhánh |
| AC14 | R5 | Bài "Phá 9 bi xếp cao" dời bi cái vào hộp thật, cú mẫu vẫn đạt đủ biên |
| AC15 | tất cả | 1440, 375 và 667×375 không lỗi console, không chồng lấn; tốc độ không giảm |

## 3. Thiết kế

### 3.1 Impact analysis
| Khu vực | File | Ảnh hưởng |
|---|---|---|
| Vật lý | `js/physics.js` | `strike()` nhận loại cơ, giới hạn nảy BR5 |
| Tốc độ, link | `js/scenario.js` | Trần tốc độ theo độ dốc; thêm trường cho cơ thường dựng cao, link cũ giữ nguyên nghĩa |
| Tay | `tools/hand-poses.mjs`, `js/hand/bridge.js`, `assets/hand/` | Thêm dáng tay massé 45–85° |
| Người | `js/player/stance.js`, `body.js` | Dáng đứng, mắt nhìn xuống bi |
| Luật, xếp bi | `js/rules.js`, `js/racks.js` | Vùng đặt bi `box`, `kitchen`, `table`; luật ba bi |
| Bàn | `js/table.js` | Vạch kẻ |
| App | `js/main.js`, `gia-lap/index.html`, `css/style.css` | Thanh dựng cơ, ấn giữ bi, chọn luật |
| Bài học | `lessons/pha-9-cao-lo-giua.json` | Bi cái đang ở y = −0,289, ngoài hộp thật |

### 3.2 Giải pháp
- **Massé:** thanh "Dựng cơ" (Tự động đến 85°), phím Q/E. Độ dốc nhỏ nhất vẫn do băng và bi cản quyết định. Trên nỉ vẽ điểm cơ hướng tới và vạch hướng cuối.
- **Đặt bi:** góc trên, xoay và đứng: ấn vào bi là kéo. Đang cúi, cử chỉ kéo đã dùng để đánh, nên giữ yên 0,3 giây thì nhấc bi, người đứng dậy. Vùng bắt tối thiểu 44 px trên điện thoại.
- **Vạch:** nét mảnh vẽ trên nỉ, không chữ. Khung tam giác đi sát mép ngoài của bi cộng bề dày khung 1 cm (giả định vì tài liệu không ghi).

### 3.4 Thứ tự làm
1. Vật lý massé (AC1–4). 2. Luật, vùng đặt bi, bài học (AC12–14). 3. Vạch kẻ (AC11). 4. Ấn giữ bi (AC8–10). 5. Tay, dáng, vạch ngắm massé (AC5–7). 6. Kiểm trình duyệt và kiểm độc lập (AC15).

### 3.5 Edge cases & rủi ro
- Dáng tay massé là phần khó nhất; nếu tay không kê được ở một thế, game báo và giữ độ dốc gần nhất kê được.
- BR5 suy từ cơ học va chạm, tài liệu chỉ nói định tính "nảy và trượt chút ít", không có số đo để so.
- Giữa bi cái và nút trên màn hình: thao tác giữ bắt đầu trên bi mới tính.

## 4. Đã làm
| File | Thay đổi | Yêu cầu |
|---|---|---|
| `js/physics.js` | `strike()` biết loại cơ; bi dưới cơ thường không nảy cao hơn BR5; `rollVelocity()` cho vận tốc lúc hết trượt | R1 |
| `js/aim.js`, `js/replay.js` | `masseAim()`: điểm cơ hướng tới và hướng cuối; dự đoán và xem lại dùng đúng loại cơ | R1, R2 |
| `js/scenario.js`, `js/player/stroke.js` | Trường `raise` (độ dốc cơ thường, 15–85°); trần tốc độ theo độ dốc | R1 |
| `js/hand/bridge.js`, `rig.js`, `hand.js` | Tay ôm cơ trên không từ 38° trở lên | R1 |
| `js/player/stance.js`, `body.js` | Cơ dốc thì đứng sang bên cơ, xa tay cầu, nhìn xuống bi | R1 |
| `js/main.js`, `gia-lap/index.html`, `css/style.css` | "Dựng cơ" ở bảng và cạnh thanh chơi, phím Q/E, vạch tím hướng cuối; ấn giữ bi cái để đặt; hộp thoại trả lượt | R1, R2, R3, R5 |
| `js/racks.js`, `js/rules.js` | Vùng đặt bi `box`, `kitchen`, `table`; luật ba bi; phá khô 9 và 10 bi là lỗi; bi 9 trên foot spot | R5 |
| `js/table-marks.js` (mới), `js/table.js`, `js/player/settings.js` | Vạch kẻ theo loại ván, tắt được | R4 |
| `lessons/pha-9-cao-lo-giua.json`, `lessons/index.json` | Bi cái vào hộp thật, chỉnh lại cú mẫu | R5 |

**Khác với thiết kế ban đầu:**
- BR6: tốc độ bắt đầu giảm từ 35° chứ không phải 30°, để cú dưới 35° giữ nguyên như AC4.
- Không tính thêm bảng dáng tay mới. Tài liệu cho phép tay cầu không tựa lên bàn khi đánh massé, nên dùng lại dáng cầu khép và đưa lên không.
- Phá 9 bi xếp cao từ break box đúng cỡ: bi 1 vào lỗ giữa ở độ dày 0,425–0,575 bi. Trước đó, khi hộp quá rộng, là 0,55–0,675.

**Sửa thêm khi làm:** chuyển từ góc người chơi sang góc trên không còn bị cắt mép bàn.

## 5. Verification
Toàn bộ test: 307 đạt, 0 lỗi, 2 mục `todo` có từ T-004.

| AC | Kết quả | Bằng chứng |
|---|---|---|
| AC1 | PASS | 2947 cú ngẫu nhiên 45–85°, lệch lớn nhất 0,007°; `tests/masse.test.js` |
| AC2, AC3 | PASS | 348 cú theo góc và tốc độ của TP A.19: không nảy, không rời bàn |
| AC4 | PASS | 20.000 cú dưới 35°: giới hạn mới không đổi gì. Không có bản trước T-011 trong git để so trực tiếp |
| AC5 | PASS | 1500 thế ngẫu nhiên không va chạm; `tests/hand.test.js`, `tests/stance.test.js`; xem hình ở 35–85°, tay phải và tay trái |
| AC6, AC7 | PASS | `tests/masse.test.js` |
| AC8, AC9 | PASS | Trình duyệt: 5 góc nhìn, chuột và chạm; kéo quá hộp thì dừng ở góc hộp (−0,635; 0,199) |
| AC10 | PASS | Bài học và ván không cầm bi: bi đứng yên; kéo cơ vẫn đánh |
| AC11 | PASS | Trình duyệt, `tests/racks.test.js` |
| AC12 | PASS sau khi sửa | Link có bi cái ngoài hộp, hoàn tác, cú phá không chạm khung bi: đều về lại trong hộp |
| AC13 | PASS | `tests/rules.test.js`; hộp thoại chạy trong trình duyệt |
| AC14 | PASS | `tests/lesson.test.js`; cú mẫu đạt, giữ được khi lệch ±0,1° |
| AC15 | PASS phần đo được | 1440, 375×812, 667×375: không chồng lấn, nút từ 44 px, không lỗi console; tính lại đường ngắm khi massé 5,2 ms, cú thường 10,7 ms. Chưa thử trên điện thoại thật |

Dự đoán trùng cú thật: 4000 cú ngẫu nhiên và 16 cú trong trình duyệt.

`qa-verifier` tìm ra và đã sửa:
- Tập tự do có ba đường đưa bi cái ra ngoài break box khi khung bi còn nguyên. Nay vùng đặt bi suy từ khung bi trên bàn (`syncZone()` trong `js/main.js`).
- Vạch tím vẽ tràn qua băng; phím Escape ở hộp thoại chọn lượt bị tính là một lựa chọn.

`ui-verifier` không mở được trình duyệt nên không kiểm được gì. Phần giao diện do session chính tự kiểm, không phải kiểm độc lập. Lỗi đã sửa khi tự kiểm: ở 38–45° bi cái nằm sát thanh nút; nút "Dựng cơ" chạm gợi ý ba dòng trên điện thoại dọc.

## 6. Quyết định & câu hỏi mở
- **Đề xuất:** luật ba bi bật sẵn cho 9 bi xếp cao; ván 9 bi mặc định xếp cao.
- **Còn mở:** có làm thêm bài học massé hay không (chưa tính trong task này).
