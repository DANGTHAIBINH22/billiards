# T-013: Chỉnh cầu tay và cơ cao thấp

| Status | Quy mô | Ngày tạo | Cập nhật | Liên quan |
|---|---|---|---|---|
| Done, chưa đưa lên trang thật | S | 2026-12-25 | 2026-12-25 | T-008, T-011, T-012, ADR-0004 |

## 1. Bối cảnh
Người chơi yêu cầu kiểm tra phần điều chỉnh cầu tay cao thấp.

**Cách game làm:** không có nút riêng cho độ cao cầu tay. Tay tự lên xuống theo hai thứ người chơi chọn:
- **Điểm chạm:** trô thì tay hạ còn 3,2 cm (tính tới giữa thân cơ), giữa bi 3,7 cm, cule 4,7 cm, cơ vẫn dốc 2–4°. Ngoài đời cũng làm vậy.
- **Dựng cơ:** phím E, Q hoặc thanh "Dựng cơ".

Độ dốc cơ có vào cú đánh (ADR-0004), nên T-008.BR1 ("chỉ là hình") không còn đúng với độ dốc. Cùng cú phê 0,35R, lực 35%: đi 1 m bi lệch +29 mm ở 2°, −4 mm ở 10°, −119 mm ở 30°.

## 2. Lỗi tìm thấy và cách sửa

| # | Lỗi | Trước | Nay |
|---|---|---|---|
| 1 | Bấm E lần đầu | Nhảy từ 2° lên 15°, không chọn được khoảng giữa | Mỗi lần 2°, thanh trượt bắt đầu từ 3° |
| 2 | Bi sát băng, bấm E | Điểm chạm tự rơi về giữa bi, cơ dốc từ 13° lên 37° | 13° → 15° → 17°, điểm chạm hạ dần theo độ dốc |
| 3 | Bấm Q khi cơ đã thấp hết mức | Có lúc phải bấm hơn 10 lần không thấy gì | Về ngay "tự động" |
| 4 | Có bi nằm sau bi cái 8–20 cm, dựng cơ khoảng 17–28° | Bàn tay biến mất | Tay cầm cơ trên không |
| 5 | Tay và cơ đổi độ cao | Nhảy tức thì | Lướt tới trong khoảng 0,3 giây |
| 6 | Thanh "Cao / Thấp" cạnh tay | Dễ tưởng là chỉnh cầu tay | Ghi rõ "Mắt cao / Mắt thấp" |
| 7 | Người chơi tự dựng cơ 20–29° giữa bàn | Báo "phải dốc để vượt vật cản" dù không có vật cản | Chỉ báo khi thật sự có vật cản |
| 8 | Điện thoại dọc, dựng cơ ít | Thanh mắt nhảy sang trái, che bàn tay | Chỉ đổi chỗ từ 30°, khi cơ nằm bên phải |

Điểm chạm tự chọn: `naturalTip` nhận thêm độ dốc người chơi muốn. Cơ càng dốc thì chạm được càng thấp, tới giữa bi. Người chơi đã tự chọn điểm chạm thì game không đổi.

## 3. Acceptance criteria

| ID | Then | Kết quả |
|---|---|---|
| T-013.AC1 | Mỗi lần bấm E cơ dốc thêm khoảng 2°, ở giữa bàn, gần băng, sát băng, có bi phía sau; luôn có tay | PASS, `tests/hand.test.js` |
| T-013.AC2 | Q hạ xuống y như vậy, về đúng thế ban đầu | PASS |
| T-013.AC3 | Cule thì tay cao hơn, trô thì thấp hơn, cơ vẫn thoải | PASS |
| T-013.AC4 | Đang lướt thì tay vẫn trên đường ngắm và cơ vẫn nằm trong tay | PASS |
| T-013.AC5 | Có bi ngay sau bi cái: độ dốc nào cũng có tay, không chạm bi đó và không lún nỉ | PASS |

Toàn bộ test: 416 đạt. Trong trình duyệt ở 800×500 và 390×844: 11 thế tay, đánh thử ở 2°, 5°, 12°, 24°, 45°, không lỗi console. Chưa thử trên điện thoại thật.

## 4. Còn lại
- Từ khoảng 38–40° tay rời nỉ, chuyển sang cầm cơ trên không: tay nhấc lên rồi đặt lại trong 0,4 giây.
- Trên điện thoại, thanh "Dựng cơ" khi mở che một phần ngón tay trái.
