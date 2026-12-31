# T-014: Tiến lùi xa gần khi ngắm

| Status | Quy mô | Ngày tạo | Cập nhật | Liên quan |
|---|---|---|---|---|
| Done, lên trang thật 2026-12-25 20:25 | S | 2026-12-25 | 2026-12-25 | T-010, T-012, T-013 |

## 1. Bối cảnh
Người chơi báo: "thiếu mất chức năng lùi và tiến xa gần khi ngắm bi".

Khi đứng thì W S, lăn chuột và thanh Xa/Gần vẫn chạy. Khi cúi ngắm thì các nút đó chỉ đổi mắt cao thấp, mắt luôn cách bi cái 66 cm. T-013 không làm mất gì ở đây, chỉ đổi tên thanh thành "Mắt cao / Mắt thấp" nên chỗ thiếu lộ ra.

## 2. Cách chỉnh

| Chỉnh gì | Máy tính | Điện thoại |
|---|---|---|
| Lại gần, lùi ra (đứng và cúi) | W S, lăn chuột, chụm trên trackpad, thanh Xa/Gần | Chụm hai ngón, thanh Xa/Gần |
| Mắt cao, thấp (khi cúi) | Shift ↑ ↓, Shift + lăn chuột, nút "Mắt" | Nút "Mắt" |
| Cầu tay cao, thấp | ↑ ↓, nút "Cầu tay" | Nút "Cầu tay" |
| Dựng cơ | Q E, nút "Dựng cơ" | Nút "Dựng cơ" |

- Khi cúi, mắt cách bi cái từ 42 cm tới 1,3 m (`REACH`), mặc định vẫn 66 cm (72 cm từ T-019). Mức đã chọn được nhớ (`settings.reach`), như độ cúi.
- Lùi ra khi cơ dốc thì đầu phải lên theo cơ. Cơ dựng từ 44° thì chỉ có một chỗ đứng cạnh cơ, thanh Xa/Gần ẩn đi.
- Lại gần sát thì khung hình ưu tiên bi cái, rồi tới bi cần ngắm, rồi tới bàn tay.
- Bộ gõ tiếng Việt (EVKey trên Mac) nhả phím ngay nên giữ W không ăn: nay mỗi lần gõ W hoặc S là một bước 5 cm (đứng: 10 cm).

## 3. Acceptance criteria

| ID | Then | Kết quả |
|---|---|---|
| T-014.AC1 | Khi cúi, tiến lùi đúng trên đường ngắm, giữ độ cao mắt, vẫn thấy bi cái và bi cách 0,3 và 0,6 m, màn hình ngang và dọc | PASS, `tests/stance.test.js` |
| T-014.AC2 | 2.000 cú ngẫu nhiên, 4 độ cúi, 5 khoảng cách: mắt không chạm cơ, băng, bi, tay | PASS |
| T-014.AC3 | Cơ dốc 2–42°: tiến lùi không giật, không vào trong cơ | PASS |

Toàn bộ test: 422 đạt. Trong trình duyệt ở 1100×680, 390×844, 844×390 và 667×375: phím, lăn chuột, chụm hai ngón, thanh trượt, đủ 13 bài học, không lỗi console. Đánh cùng một cú ở 42 cm, 66 cm và 1,3 m: bi chạy y hệt nhau. Chưa thử trên điện thoại thật.
