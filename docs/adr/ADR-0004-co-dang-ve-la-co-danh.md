# ADR-0004: Cơ đang vẽ là cơ dùng để đánh

| Status | Ngày | Task |
|---|---|---|
| Accepted | 2026-12-24 | T-010 |

## Context
Ở T-008, tay và cơ chỉ là hình: cơ dốc lên để qua băng nhưng vật lý vẫn coi là cơ nằm ngang (trừ gậy nhảy). Người chơi thấy cơ dốc 13–37° mà bi đi như cơ dốc 0°. Cơ dốc kèm áp phê ngoài đời làm bi đi cong và nảy nhẹ, và đó là lý do người chơi tránh dựng cơ.

## Decision
- Độ dốc và điểm chạm của cơ đang vẽ (`body.elevation`, `body.tip`) là đầu vào của `strike()`. Dự đoán, cú thật và xem lại dùng chung hàm `shotNow()`.
- `strike()` tính xoáy bằng tích có hướng của điểm chạm và hướng cơ thật. Phần vận tốc hướng xuống đi qua cùng một hàm "bi chạm nỉ" như khi bi rơi.
- Người chơi chưa chọn điểm chạm thì `naturalTip()` nâng điểm chạm vừa đủ để cơ không dốc quá 12,5°.
- Kiểu cầu tay ưu tiên độ dài giữ cơ thấp, vì độ dốc nay có hậu quả.

## Alternatives
| Phương án | Lý do không chọn |
|---|---|
| Giữ cơ là hình, tính độ dốc riêng cho vật lý | Hai con số khác nhau, người chơi không hiểu vì sao bi cong |
| Chỉ dùng độ dốc tối thiểu, bỏ phần tay nâng thêm | Lệch với hình 1–4° |

## Consequences
- Kết quả một cú phụ thuộc nhẹ vào kiểu cầu tay: giữa bàn, cầu hở dốc 2°, cầu khép 5,6°. Ngoài đời cũng vậy.
- Sửa dáng tay hoặc hình băng là sửa vật lý: phải chạy lại `tests/lesson.test.js`, test này đánh mọi cú mẫu ở mọi độ dốc có thể gặp.
- Link chia sẻ cũ vẫn mở được, nhưng cú đánh có áp phê sẽ cong nhẹ so với lúc tạo.
