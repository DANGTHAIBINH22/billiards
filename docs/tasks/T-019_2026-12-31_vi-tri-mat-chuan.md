# T-019: Vị trí mắt chuẩn khi ngắm

| Status | Quy mô | Ngày tạo | Cập nhật | Liên quan |
|---|---|---|---|---|
| Đợt một lên trang thật 2026-12-31 12:47; đợt hai (mục 7) lên trang thật 2027-01-01 19:30 | S | 2026-12-31 | 2027-01-01 | T-008, T-010, T-014 |

## 1. Bối cảnh
Người chơi báo: "hiện tại vị trí hiện tại mặc định tôi thấy ngắm má chưa chuẩn so với thực tế tôi chơi tôi thấy bị mỏng", và muốn một vị trí mặc định chuẩn dựa trên tài liệu, dữ liệu.

## 2. Tìm nguyên nhân

**Vật lý: không phải.** Đo bằng engine ở 10–60°, 1–7 m/s, bi cách 0,4–1,2 m: góc chạm lệch 0,00° so với hình học. Ma sát bi với bi đẩy bi mục tiêu về phía dày 0–3,5° (chỉ mỏng hơn tới 0,35° khi đánh rất mạnh và mỏng), đúng chiều như bàn thật. Cỡ bi vẽ bằng cỡ bi tính. Mắt nằm đúng trên đường cơ.

**Hình nhìn từ mắt: đúng chỗ này.** Bi cái ở gần mắt hơn nên trông to hơn, che bi mục tiêu nhiều hơn phần nó sẽ chạm. Với mắt cách bi cái $b$, hai bi cách nhau $D$, góc cắt $c$:

$$\text{phần thấy bị che} \approx (1 - \sin c) + \frac{D}{2b}$$

Mắt càng gần thì phần thừa $D/2b$ càng lớn. Người chơi quen mắt ở bàn thật, sang game thấy che nhiều hơn thì sẽ chỉnh mỏng đi cho giống. Góc nhìn rộng hẹp (fov) không đổi tỉ lệ này; cao thấp cũng gần như không, chỉ đổi khoảng hở giữa hai bi theo chiều dọc.

Trước đó game có hai vị trí khác nhau: cúi là 66 cm, "Ngắm má" là 85 cm.

## 3. Số đo người thật

| Ai | Mắt sau bi cái | Mắt trên cơ | Nguồn, cách đo |
|---|---|---|---|
| Dr. Dave Alciatore, tư thế "sách giáo khoa" | 66–70 cm (lấy 68) | 16 cm | Ảnh 1, [Billiards Digest 12/2019](https://drdavepoolinfo.com/bd_articles/2019/dec19.pdf), chụp ngang; tỉ lệ theo cỡ bi và theo cơ dài 147 cm |
| Dave (blog) | 71 cm (28 inch) | cúi ít: mắt trên bi 41 cm | [Tự đo](https://www.barenada.com/poolblog/2000/01/stepping_into_the_shot_pretty.shtml) |
| Joe Davis | 72–75 cm (lấy 73) | 10 cm, cằm chạm cơ | [Ảnh chụp ngang, Griffiths Guide](https://snooker.org/msc/old/tg/tg02.shtml); tỉ lệ như trên, bi snooker 52,5 mm |
| Karl Boyes | 75 cm | 10 cm | Đo ở T-010 |

Trung bình **72 cm**. Đo từ ảnh sai khoảng ±3 cm. Không tìm được nghiên cứu nào đo sẵn khoảng này trên nhiều người.

Vị trí ngang: tâm nhìn nằm ngay trên đường ngắm ([vision center](https://www.engr.colostate.edu/~dga/pool/eyes/vision-center/), [Billiards Digest 7/2011](https://drdavepoolinfo.com/bd_articles/2011/july11.pdf)). Màn hình chỉ có một "mắt" nên để giữa, không lệch theo mắt thuận.
Cao thấp: đầu càng thấp càng dễ ngắm, cằm gần hoặc chạm cơ ([low stance](https://drdavepoolinfo.com/FAQ/stance/low/)).

[Virtual Pool](https://vponline.celeris.com/blog/view/id/2) ghi rằng góc nhìn của game hẹp hơn góc mắt nhìn màn hình thì người chơi cắt mỏng, rộng hơn thì cắt dày. Góc 38° (ngang khoảng 60°) rộng hơn góc nhìn một màn laptop, nên không phải nguyên nhân làm mỏng; để nguyên.

## 4. Đã đổi

| | Trước | Sau |
|---|---|---|
| Cúi: sau bi cái | 66 cm | **72 cm** |
| Cúi: trên cơ (trên nỉ) | 14,5 cm (19,8) | **13 cm (18,3)** |
| Ngắm má: sau bi cái | 85 cm | **72 cm**, cùng một chỗ với khi cúi |
| Ngắm má: trên nỉ | 10 cm | **15 cm** (cằm chạm cơ) |

Tư thế đứng giữ nguyên (cao 77 cm, lùi 1,25 m).

- `js/player/stance.js`: `REACH.usual`, `DEFAULT_CROUCH`, `CHEEK_EYE`.
- "Ngắm má" nhìn vào khoảng giữa hai bi, không thì bi mục tiêu ở xa sẽ đẩy bi cái xuống sau thanh chơi.
- **Người chơi cũ:** mọi cài đặt được lưu cùng nhau, nên máy họ còn giữ 66 cm. Lần mở đầu tiên của bản này đưa mắt về chuẩn một lần và báo một dòng khi cúi; các cài đặt khác giữ nguyên. Sau đó chọn gì nhớ nấy (`eye: 2` trong `bida.play.v1`).
- **Về chuẩn:** nút "Mắt chuẩn" cạnh nút "Mắt" (chỉ hiện khi đã chỉnh khác), phím 0, và nút trong Cài đặt. Mọi cách chỉnh cũ giữ nguyên.

## 5. Trước và sau
Người có mắt cách bi 72 cm ở bàn thật, chỉnh trong game cho tới khi hình trông y như ở bàn. Góc cắt thật sự ra:

| Muốn cắt | Bi cách nhau | Trước, khi cúi | Trước, ở Ngắm má | Sau |
|---|---|---|---|---|
| 15° | 1 m | 18,8° | 8,8° | 15,0° |
| 30° | 0,5 m | 32,1° | 26,5° | 30,0° |
| 30° | 1 m | 34,3° (má 44% thay vì 50%) | 23,2° | 30,0° |
| 30° | 1,5 m | 36,5° | 19,9° | 30,0° |
| 45° | 1 m | 50,4° | 36,9° | 45,0° |

Người có mắt ở 68 cm: 30° ở 1 m trước ra 31,5°, nay 27,3°. Ở 75 cm: trước 36,2°, nay 31,9°. Người tay ngắn nên kéo lại gần vài cm, người cao lùi ra vài cm.

Đây là phép tính cho người ngắm bằng phần bi che nhau; ai ngắm bằng điểm chạm hay bi ảo thì lệch ít hơn. Đo lại từ camera thật trong trình duyệt (cắt 30°, bi cách 65 cm): phần thấy bị che 99% trước, 95% sau; Ngắm má 88% trước, 95% sau. Một mắt ở 72 cm phải thấy 95%.

## 6. Acceptance criteria

| ID | Then | Kết quả |
|---|---|---|
| T-019.AC1 | Mắt mặc định đúng trung bình người thật ±1 cm, trên cơ 10–16 cm, đúng giữa đường cơ | PASS, `tests/stance.test.js` |
| T-019.AC2 | 5 góc cắt × 4 khoảng cách, cả khi cúi và Ngắm má: phần che nằm trong khoảng bốn người thật thấy | PASS |
| T-019.AC3 | Người chơi cũ nhận chuẩn mới đúng một lần, giữ mọi cài đặt khác | PASS, `tests/settings.test.js` |
| T-019.AC4 | 1280×800, 390×844, 844×390, 667×375: cúi, chỉnh xa, về chuẩn, tải lại, Ngắm má | PASS, không lỗi console |
| T-019.AC5 | 13 bài học, xem lại, nhìn từ trên, đánh lại, ván với máy | PASS |

Toàn bộ test: 501 đạt.

**Chưa kiểm được:** iPhone thật; mắt của chính người chơi báo lỗi ở bàn thật cách bi bao nhiêu.

## 7. Đợt hai (2027-01-01): mắt lúc đứng ngắm
Người chơi báo: "khoảng cách mắt mặc định ở giữa cây gậy là bình thường tôi thấy vừa, nhưng trong game phải tận 2/3 cây gậy".

Đo mắt nằm ngang chỗ nào của cơ (0% là đầu cơ, 100% là đuôi, cơ dài 145 cm), như nhau ở mọi cỡ màn hình:

| Tư thế | Trước | Sau |
|---|---|---|
| Đứng ngắm (mở game và sau mỗi cú) | **83%**: 125 cm sau bi cái, cao 77 cm | **50%**: 76,5 cm sau bi cái, cao 65 cm |
| Cúi | 47%: 72 cm, cao 18 cm | không đổi |

Nguyên nhân: đợt đầu chỉ chỉnh tư thế cúi. Tư thế đứng, là hình thấy trước tiên ở mỗi cú, vẫn để mắt gần đuôi cơ. Nay người hơi rướn tới trên giữa cơ, đầu thấp xuống; lùi ra xa thì đứng thẳng dần, tới 125 cm là đúng như cũ.

**Có làm mỏng lại không:** không. Lúc cúi không đổi nên bảng ở mục 5 giữ nguyên. Lúc đứng, phần bi mục tiêu thấy bị che gần với lúc cúi hơn: cắt 30°, bi cách 1 m là 81% trước, 95% sau, còn lúc cúi 117%. Hình ít đổi khi cúi xuống, nên ít bị kéo về phía mỏng hơn trước.

- `js/player/stance.js`: `STEP.usual` 0,765 m (`STEP.upright` 1,25 m cho cơ dốc và khi lùi ra). Màn hình dọc nhìn gần hơn một chút để bi cái nằm trên thanh chơi.
- "Mắt chuẩn" và phím 0 nay dùng được cả lúc đứng. Mắt lúc cúi đã lưu được đưa về chuẩn thêm một lần (`eye: 3`).
- Kiểm: 639 test đạt; 390×664, 844×340, 1490×804; 13 bài học, xem lại, nhìn từ trên, ván với máy. Chưa thử iPhone thật.
- Còn biết: điện thoại nằm ngang, bi mục tiêu cách khoảng 2 m nằm sau dòng hướng dẫn (dòng này chỉ hiện trong 6 cú đầu).
