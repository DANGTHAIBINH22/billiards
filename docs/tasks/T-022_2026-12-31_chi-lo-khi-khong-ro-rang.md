# T-022: 8 bi, 10 bi chỉ phải chỉ lỗ ở cú không rõ ràng

| Status | Quy mô | Ngày tạo | Cập nhật | Liên quan |
|---|---|---|---|---|
| Xong trên nhánh `cloud/chi-lo-khi-can`, chưa lên trang thật | S | 2026-12-31 | 2026-12-31 | T-012, T-016, T-018 |

## 1. Yêu cầu
"luật 10 bi 8 bi chỉnh lại về chỉ lỗ, chỉ những con bi không rõ ràng như cân hay đôn bi thôi."

Hiểu là: cân = cân băng (bi mục tiêu đập băng rồi vào), đôn = bi này đẩy bi kia vào.

## 2. Trước đó
- 10 bi: không chỉ lỗ thì không cho đánh, mọi cú.
- 8 bi: không chỉ thì tính là chạy đạn, bi vào thẳng cũng mất lượt; lượt nào cũng bị nhắc một lần.

## 3. Luật chính thức
[WPA Rules of Play, hiệu lực 2026-10-21](https://wpapool.com/wp-content/uploads/2026/10/WPA-Rules-2026-10-21-211.pdf), mục 1.7: bi và lỗ phải chỉ trước, trừ khi đã rõ ràng; cú dễ nhầm như cân băng, đôn bi thì nên chỉ. Ý người chơi trùng với luật, game trước đây chặt hơn luật.

## 4. Cách làm
`js/call.js`:
- `plainPot()` sau cú đánh: bi được chạm đầu tiên, bi cái không vòng qua băng, bi đó đi thẳng về phía lỗ nó rơi (lệch tâm lỗ không quá 12 cm) thì coi như đã chỉ. Cọ băng hay cọ bi khác dọc đường không sao.
- `looksPlain()` trước cú đánh: chỉ ước lượng thô (10°, đường không bị chắn), để không mách người chơi ngắm trúng hay trượt.

| Trường hợp | Xử |
|---|---|
| Cú thẳng, cắt mỏng dày, bi nằm sát băng đi dọc băng | Không cần chỉ, vào là đánh tiếp |
| Cân băng, đôn bi | Phải chỉ. Cân: chạm lỗ. Đôn: chạm lỗ rồi chạm bi sẽ vào |
| Bi cái đánh băng trước rồi chạm bi (kick), bi cái chạm bi này rồi mới đẩy bi khác | Coi là không rõ ràng, phải chỉ |
| Bi rơi vào lỗ khác lỗ đang nhắm | Không tính |
| Bi vào mà không tính | 8 bi: mất lượt, bi nằm lại dưới lỗ. 10 bi: đối thủ chọn ai đánh (6.6) |
| Bi 8 | Thẳng: thắng, không cần chỉ. Cân, đôn mà chưa chỉ: thua ván (4.8 c), nên lượt nào cũng nhắc trước |
| Bi 10 vào sớm | Như cũ: đặt lại (6.8). Đã chỉ thì đánh tiếp, chưa chỉ thì đối thủ chọn |
| Chạy đạn 8 bi | Ô "Xin chạy đạn" trong bảng Điều khiển: ăn bi vẫn nhường lượt (4.6). 10 bi không có (6.5) |
| Đã chỉ một lỗ | Lỗ đã chỉ được tính, dù cú thẳng. Chạm lại lỗ để bỏ |

- Cú không thẳng mà chưa chỉ: nhắc một lần mỗi trận rồi thôi, để chạy đạn không bị chặn hoài.
- Mức trợ giúp "Ngắm", "Đầy đủ": game vẫn tự chỉ theo đường dự đoán như trước, cả cân và đôn.
- Máy đánh cùng luật: chỉ nói khi cân băng hoặc đôn; 8 bi thì xin chạy đạn.
- Đấu bóng ma theo luật này. Q-Skills giữ chỉ mọi cú vì bài kiểm tra gốc yêu cầu vậy.

## 5. Kiểm
- Toàn bộ test: 648 đạt.
- `tests/call.test.js`: cú thẳng ở cả 6 lỗ, cân, đôn, kick, dọc băng, bi 8, chạy đạn, đều đánh trên engine thật. `tools/rival-league.mjs` báo lỗi nếu máy chỉ thừa hoặc quên chỉ.
- Trình duyệt ở 1100×680, 390×844, 844×390: hai môn, chuột và chạm, chỉ rồi bỏ, đánh lại, đấu với máy. Không lỗi console.
- Chưa thử trên iPhone thật.

## 6. Gộp với bản đang chạy (2027-01-02)
- Trang thật đã có thêm T-019 đợt hai (mắt ngang giữa cơ). Đã gộp vào nhánh này, không đụng nhau.
- Toàn bộ test: 650 đạt. Trình duyệt ở 1100×680, 390×844, 844×390: chạy lại hết phần luật ở mục 5, không lỗi console.
- Mắt lúc đứng ở 50% cây cơ, lúc cúi 47%, sau mỗi cú vẫn vậy, ở cả ba cỡ màn hình.
- Vẫn chưa thử iPhone thật.
