# ADR-0005: Lỗ có thềm, má và thời gian rơi

| Status | Ngày | Task |
|---|---|---|
| Accepted | 2026-12-25 | T-012 |

## Context
Từ T-003 miệng lỗ đúng chuẩn WPA, nhưng lỗ chỉ là một hình tròn: tâm bi vào hình tròn là mất. Hình tròn đó chạm tới vạch miệng lỗ góc và lấn 4 cm vào trong bàn ở lỗ giữa. Không có má lỗ, nên bi mạnh và bi nhẹ vào dễ như nhau, và không bi nào lắc ra. Ngoài đời, bi mạnh sát băng chỉ có cửa bằng nửa bi nhẹ.

## Decision
- Tâm và bán kính lỗ đặt lại để có thềm WPA: góc 29 mm, giữa 3 mm. Hình vẽ và vật lý dùng chung hai hằng số này.
- Mỗi đầu băng có một má phẳng nghiêng 142° (góc) hoặc 104° (giữa), nảy như băng.
- Bi qua mép lỗ thì chìm dần theo trọng lực và chỉ mất khi chìm 12 mm. Thành sau lỗ dội lại với hệ số 0,3. Bi rất mạnh có thể qua mép rồi văng ra.

## Alternatives
| Phương án | Lý do không chọn |
|---|---|
| Giữ hình tròn, thu nhỏ bán kính khi bi nhanh | Ra số đúng nhưng đường bi không giải thích được, không có bi lắc |
| Mô phỏng bi rơi 3D với mép đá | Đắt và khó giữ dự đoán trùng cú thật; phần nhìn thấy được không khác |

## Consequences
- Cú khó hơn trước, nhất là lỗ giữa ở góc nghiêng và cú mạnh sát băng.
- Bi có thể nằm treo trên thềm lỗ.
- Mọi cú mẫu của bài học phải kiểm lại; bài nào lệch thì chỉnh lực hoặc hướng.
- 0,3 và 12 mm là giả định; mốc kiểm là tỉ lệ nhận bi mạnh/nhẹ của lỗ góc.
