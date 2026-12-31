# T-021: Chỉnh cầu tay thì đầu cơ đứng yên

| Status | Quy mô | Ngày tạo | Cập nhật | Liên quan |
|---|---|---|---|---|
| Xong trên nhánh `cloud/cau-tay-giu-dau-co`, chưa lên trang thật | S | 2026-12-31 | 2026-12-31 | T-013 (thay mục 3), T-019, ADR-0004 |

## 1. Bối cảnh
Người chơi: "điều chỉnh lại phần cầu tay hiện tại đang bị dịch điểm cầu cơ đi theo. tôi muốn điểm đầu cơ đứng yên khi chỉnh cầu tay. nó tương tự như đốc cơ thôi. trường hợp điểm cơ k đứng yên được mới chỉnh theo cầu tay".

Từ T-013, nâng cầu tay 1 mm là dời cả cây cơ lên song song 1 mm, nên điểm chạm trên bi cũng lên 1 mm.

## 2. Cách làm
Đầu cơ là một đầu, tay đỡ cơ ở phía sau khoảng 20 cm. Đầu cơ đứng yên thì tay cao hơn **chính là** cơ dốc hơn. Vậy cầu tay và "Dựng cơ" giờ chỉnh cùng một giá trị (`state.raise`), không còn biến riêng nào để hai nút giành nhau: ↑ ↓ đi bước nhỏ (1 mm ở tay, khoảng 0,3°), Q E đi bước 2°.

- **"Đứng yên" là gì:** điểm chạm `shot.a`, `shot.b` không đổi một chữ số nào. Đó là điểm vẽ trên hình bi, điểm vẽ đầu cơ và điểm đưa vào vật lý, vẫn là một. Độ xoáy vì vậy giữ nguyên. Cơ quay quanh tâm bi, y như Q E, nên trong không gian đầu cơ trườn theo mặt bi 0,5 mm cho mỗi độ dốc.
- **Lên (`moveBridge`, `js/player/lift.js`):** dốc thêm tới khi tay đặt trên bàn không cao thêm được nữa. Hết mức thì dừng và báo; dốc nữa là việc của "Dựng cơ" (từ khoảng 38° tay rời bàn).
- **Xuống:** cơ thoải dần tới mức thấp nhất mà tay, băng, bi cho phép. Chỉ khi đã tới mức đó đầu cơ mới hạ theo, mỗi lần nhiều nhất 1 mm, và chỉ khi tay thật sự thấp xuống. Tay không xuống được nữa thì đầu cơ cũng không bị kéo đi.
- **Lên lại:** đầu cơ về đúng chỗ cũ trước (`state.tipHome`), rồi cơ mới dốc lên. Cùng một độ cao cầu tay luôn cho cùng một thế cơ, không phụ thuộc đường đi: tay được chọn lại từ đầu mỗi lần chỉnh (`body.lie`, `body.regrip`).
- **Bi sát băng:** game tự đặt điểm chạm cao cho cơ thoải, và hạ nó dần khi cơ dốc lên. Lúc chỉnh cầu tay điểm này được giữ yên, rồi trả lại cho game khi cơ về mức thấp nhất, khi đổi thế bi, khi xoay ngắm quá 10° hoặc sau cú đánh.
- **Cơ nhảy:** cùng cách, trong khoảng 10–60° của "Độ nâng gậy".
- **Thanh trượt** nay là độ cao thật của cầu tay, 20–110 mm. Nút "Mắt" mờ đi thay vì biến mất khi cơ dốc, vì nó biến mất thì thanh trượt nhảy 48 px dưới ngón tay.
- Độ dốc trong link chia sẻ giữ tới 0,1° (trước làm tròn 1°, ít nhất 3°).

## 3. Khi nào đầu cơ vẫn đi theo
Đo ở điểm chạm game tự chọn, tay thuận phải:

| Thế | Lúc đầu | Lên hết mức, đầu cơ đứng yên | Xuống hết mức | Đầu cơ hạ theo |
|---|---|---|---|---|
| Giữa bàn, đánh dọc, cầu hở | 2,9 cm, 2,0° | 10,2 cm, 26,6° | 2,0 cm, 2,2° | 9 mm |
| Giữa bàn, đánh ngang, cầu hở | 3,3 cm, 3,1° | 10,2 cm, 26,6° | 2,3 cm, 4,3° | 14 mm, tới mức trượt cơ |
| Giữa bàn, cầu khép | 4,5 cm, 5,6° | 10,2 cm, 26,7° | không xuống được | 0 |
| Cách băng một gang | 6,9 cm, 8,1° | 12,8 cm, 19,7° | không xuống được | 0 |
| Sát băng | 7,4 cm, 12,5° | 15,0 cm, 32,0° | không xuống được | 0 |
| Có bi ngay sau | 8,3 cm, 12,5° | 10,2 cm, 17,8° | không xuống được | 0 |

Ở giữa bàn cơ vốn đã nằm thấp hết mức (2°), nên bấm ↓ ngay từ đầu là đầu cơ hạ theo luôn. Game báo một dòng lúc bắt đầu.

Chỗ tay đổi kiểu (cầu hở sang cầu cao) độ dốc nhảy 1–3° trong một lần bấm, vì hai kiểu tay không với tới cùng một độ cao. Nhảy nhiều nhất: chọn cầu khép, cách băng một gang, 6,7° (tay đổi từ hở sang khép trên băng). Đầu cơ không nhúc nhích ở các chỗ này.

## 4. Kiểm tra
- `tests/lift.test.js`: 6 thế bi × 2 kiểu cầu × 2 tay thuận. Lên hết rồi xuống hết, từng bước: điểm chạm bằng đúng giá trị đầu, tay và cơ cùng lên, về đúng thế cũ, chỉ dời đầu cơ khi cơ đã thấp nhất. Thêm phê ngang, trô, cơ nhảy, thanh trượt, link.
- Trình duyệt ở 1100×680, 390×844, 844×390, phím, chuột và chạm: thanh trượt nằm yên, đầu cơ trên bi không đổi, không lỗi console.
- Cú đánh nhận đúng độ dốc đang hiện; đánh lại trả về đúng thế; cùng thế cho cùng kết quả. Bài học, chạy đạn, máy đối thủ không đi qua đường này và các test của chúng vẫn đạt.
- Bỏ test T-013.AC6 và AC7 vì chúng giữ hành vi cũ.

## 5. Còn lại
- Chưa thử trên iPhone thật.
- Lúc tập, độ dốc do nâng cầu tay được giữ sang cú sau, như Q E. Trong trận nó về mức tự động sau mỗi cú.
