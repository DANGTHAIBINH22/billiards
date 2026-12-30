# T-015: Nhìn từ trên, xem lại, đánh lại

| Status | Quy mô | Ngày tạo | Cập nhật | Liên quan |
|---|---|---|---|---|
| Done, lên trang thật 2026-12-30 13:46 | M | 2026-12-29 | 2026-12-30 | T-001, T-008, T-012, T-014 |

## 1. Bối cảnh
Người chơi yêu cầu: "thêm 1 góc nhìn từ trên xuống nữa, cho phép xem lại, đánh lại".

Trước đó cả ba đã có một phần:

| Chức năng | Đã có | Thiếu |
|---|---|---|
| Nhìn từ trên | Phím 2, nút "Trên" trong bảng điều khiển | Trên điện thoại bàn nằm ngang nên rất nhỏ, không có thanh lực và nút Bắn; ván đấu không chạm được lỗ để gọi |
| Xem lại | Nút "Xem lại", phím R, một góc máy cạnh bàn | Không xem được từ trên; điện thoại cầm ngang bị thẻ "Dựng cơ" che mất nút |
| Đánh lại | "Hoàn tác" trong bảng điều khiển, chỉ ở luyện tập | Không có phím, không có ở ván đấu, bóng ma, Q-Skills; không trả lại cơ và lực phá |

## 2. Cách dùng

| Việc | Máy tính | Điện thoại |
|---|---|---|
| Nhìn từ trên, bấm lần nữa để quay lại | Phím 2, nút "Nhìn trên" | Nút "Nhìn trên" ở góc trên bên phải |
| Phóng to, dời hình khi nhìn từ trên | Lăn chuột, kéo chuột phải | Chụm và kéo hai ngón |
| Xem lại cú vừa đánh (chậm ½) | R | Nút "Xem lại" |
| Đổi góc khi đang xem lại | Phím 2, nút "Nhìn từ trên" / "Nhìn cạnh bàn" | Nút cùng tên |
| Đánh lại cú vừa đánh | Z | Nút "Đánh lại" |

## 3. Quyết định
- Nhìn từ trên: màn hình dọc thì bàn dựng dọc, đầu bàn ở dưới. Tên lỗ và nút gọi lỗ đổi theo hình (`TURNED_NAMES`). Bài học giữ bàn nằm ngang vì đề bài nói "lỗ góc trên-phải", "băng trên".
- Đánh lại trả về đúng một cú: vị trí bi, hướng, lực, điểm chạm, độ dựng cơ, cầu tay, cây cơ, lơ, lực phá, tư thế, bi và lỗ đã gọi, push-out. Luật chơi có `save()` / `restore()`: lượt, lỗi, bi đã ăn, nhóm bi, tỉ số, thắng thua.
- Ván hai người hỏi lại một câu trước khi đánh lại, vì cú đó lấy lại lượt của người kia.
- Q-Skills có đánh lại thì vẫn chơi hết nhưng không lưu tổng điểm (`retaken`), để điểm cao nhất còn ý nghĩa.
- Bài học: Z làm như nút "Thử lại".
- Dời bi sau cú đánh không còn làm mất "Đánh lại" (trước đây "Hoàn tác" mất tác dụng).
- Trượt cơ và lệch tay là ngẫu nhiên nên đánh lại y hệt vẫn có thể ra khác khi chạm quá xa tâm.

## 4. Acceptance criteria

| ID | Then | Kết quả |
|---|---|---|
| T-015.AC1 | Nhìn từ trên thấy trọn bàn, không nút nào che bi, đánh được luôn từ đó | PASS trong trình duyệt ở 1100×680, 390×844, 844×390; ở 667×375 bảng điểm hoặc thẻ bài học che một góc bàn |
| T-015.AC2 | Xem lại từ trên và từ cạnh bàn, xoay máy giữa chừng vẫn đúng hình | PASS trong trình duyệt |
| T-015.AC3 | Đánh lại trả đủ trạng thái luật, đánh y hệt thì ra kết quả y hệt | PASS, `tests/retake.test.js` (8, 9, 10 bi, bóng ma, Q-Skills) |
| T-015.AC4 | Q-Skills có đánh lại thì không thành điểm cao nhất | PASS, `tests/retake.test.js` |
| T-015.AC5 | Điều khiển cũ giữ nguyên: W S, lăn chuột, chụm, Q E, mũi tên, Shift + mũi tên | PASS trong trình duyệt |

Toàn bộ test: 430 đạt. Đủ 13 bài học chạy trong trình duyệt, không lỗi console. Chưa thử trên điện thoại thật.
