# T-013: Chỉnh cầu tay và cơ cao thấp

| Status | Quy mô | Ngày tạo | Cập nhật | Liên quan |
|---|---|---|---|---|
| Done | S | 2026-12-25 | 2026-12-25 | T-008, T-011, T-012, ADR-0004 |

## 1. Bối cảnh
Người chơi yêu cầu kiểm tra phần điều chỉnh cầu tay cao thấp.

**Cách game làm lúc đầu:** không có nút riêng cho độ cao cầu tay (nay đã có, mục 3). Tay tự lên xuống theo hai thứ người chơi chọn:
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

## 3. Nút nâng hạ cầu tay
> **Đã thay bằng [T-021](T-021_2026-12-31_cau-tay-giu-dau-co.md) (2026-12-31):** nâng hạ cầu tay không còn dời cả cây cơ song song nữa, mà giữ yên đầu cơ và đổi độ dốc. Phần dưới, AC6 và AC7 chỉ còn là lịch sử.

Người chơi nói rõ thêm: "cầu tay cao thấp" là khoảng cách từ điểm tựa cơ trên tay tới mặt bàn. Nâng hay hạ điểm này thì cả cơ lên xuống song song, không đổi độ dốc. Q/E là độ dốc cơ, vẫn để riêng.

- **Cách chỉnh:** phím ↑ ↓ (mỗi lần 1 mm, trước đây trùng với W S), thanh "Cầu tay cao, thấp" trong bảng điều khiển, hoặc nút "Cầu tay" cạnh thanh chơi (điện thoại). Số hiện là khoảng từ mặt dưới thân cơ tới nỉ.
- **Quan hệ với điểm chạm:** giữ nguyên độ dốc thì cơ cao thêm 1 mm là đầu cơ chạm bi cao thêm 1 mm. Nên nút này dời `shot.b` (`shiftTip`), không cần thêm biến mới trong file kịch bản hay trong vật lý.
- **Giữ độ dốc:** `state.level` nhớ độ dốc lúc bắt đầu chỉnh, tới khi đổi cú: bi cái dời chỗ, hướng ngắm xoay quá 10°, bấm Q/E, hoặc đánh xong.
- **Giới hạn:** trên và dưới là vòng trượt cơ 0,5R. Đi xuống, khi tay hoặc băng cản thì cơ dốc lên vừa đủ và game báo.
- **Thế tay mới:** cầu hở có thêm thế xòe phẳng (`flat`), hạ tâm cơ từ 32 xuống 27 mm trên nỉ.

Đo trong trình duyệt, cầu hở giữa bàn: lên 10 mm thì đầu cơ và đuôi cơ cùng lên 9,9 mm, độ dốc giữ 2,28°. Xuống 10 mm thì dốc lên 2,84°.

## 4. Acceptance criteria

| ID | Then | Kết quả |
|---|---|---|
| T-013.AC1 | Mỗi lần bấm E cơ dốc thêm khoảng 2°, ở giữa bàn, gần băng, sát băng, có bi phía sau; luôn có tay | PASS, `tests/hand.test.js` |
| T-013.AC2 | Q hạ xuống y như vậy, về đúng thế ban đầu | PASS |
| T-013.AC3 | Cule thì tay cao hơn, trô thì thấp hơn, cơ vẫn thoải | PASS |
| T-013.AC4 | Đang lướt thì tay vẫn trên đường ngắm và cơ vẫn nằm trong tay | PASS |
| T-013.AC5 | Có bi ngay sau bi cái: độ dốc nào cũng có tay, không chạm bi đó và không lún nỉ | PASS |
| T-013.AC6 | Nâng cầu tay: cơ lên song song, cầu hở và cầu khép, ở độ dốc tự động, 6°, 12°, 20° | PASS |
| T-013.AC7 | Hạ cầu tay: cơ giữ độ dốc tới khi tay cản, sau đó chỉ dốc thêm dưới 2° (cầu hở) | PASS |
| T-013.AC8 | Dừng ở mức trượt cơ, có phê ngang thì dừng sớm hơn; lên rồi xuống đủ số lần thì về đúng giữa bi | PASS |

Toàn bộ test: 419 đạt. Trong trình duyệt ở 800×500, 1100×680, 390×844 và 844×390: các thế tay, nút nâng hạ, đánh thử ở 2°, 5°, 12°, 24°, 45°, đủ 13 bài học, không lỗi console. Chưa thử trên điện thoại thật.

## 5. Còn lại
- Cầu khép không hạ thấp được như cầu hở: ngón trỏ vòng trên cơ nên thân cơ không xuống dưới khoảng 52 mm. Hạ cầu tay thì cơ dốc lên, từ 5,6° ở giữa bi tới khoảng 8–9,5° khi hạ 6 mm. Nâng thì vẫn song song.
- Từ khoảng 38–40° tay rời nỉ, chuyển sang cầm cơ trên không: tay nhấc lên rồi đặt lại trong 0,4 giây.
- Trên điện thoại, thanh "Dựng cơ" khi mở che một phần ngón tay trái.
