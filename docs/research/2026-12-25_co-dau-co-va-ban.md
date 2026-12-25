# Số đo thực tế về cơ, đầu tẩy, bàn và cú phá

Ngày: 2026-12-25. Mục đích: làm mốc để chỉnh và kiểm vật lý của Bida 3D Pro (T-012).

**Nhãn:** Đo = có đo thật; Tính = nguồn tự tính; Quy tắc = kinh nghiệm người chơi; **Suy luận** = tôi suy ra, không có nguồn trực tiếp. Dấu (*) = chỉ đọc được qua trích đoạn tìm kiếm, chưa mở tài liệu gốc.

DD = https://drdavepoolinfo.com

## 1. Đầu tẩy và ngọn cơ

"Tẩy" (đầu tẩy, đầu cơ) là miếng da ở đầu ngọn cơ, không phải lơ (phấn). Nguồn: https://zcues.com/dau-tay-la-gi/

| Mục | Giá trị | Loại | Nguồn |
|---|---|---|---|
| Hệ số nảy, tẩy da | 0,71–0,75 | Đo | DD/faq/cue-tip/efficiency/ |
| Hệ số nảy, tẩy phenolic (cơ phá, cơ nhảy) | 0,81–0,87 | Đo | như trên |
| Thời gian chạm: da / phenolic | 1,2 ms / 0,8 ms | Đo | DD/technical_proofs/new/TP_B-22.pdf |
| Lệch tâm lớn nhất còn giữ được | 0,50R an toàn; 0,55R là mức cao nhất đo được | Đo | DD/bd_articles/2005/oct05.pdf |
| Độ bạt, ngọn gỗ 12,75 mm | 2,5° ở 0,453R | Đo | DD/bd_articles/2007/sept07.pdf |
| Độ bạt, ngọn ít bạt | 1,8° ở 0,453R | Đo | như trên |
| Số cú đánh lệch nhiều sau một lần bôi lơ | 8–15 cú, tùy lơ | Đo | DD/bd_articles/2015/july15.pdf |
| Tẩy mềm cho nhiều xoáy hơn | Sai: cùng điểm chạm và tốc độ thì xoáy như nhau | Đo | DD/faq/cue-tip/hardness/ |

Công thức độ bạt (TP A.31), $m_e$ là khối lượng đoạn đầu ngọn bị bi đẩy sang bên:

$$\tan\alpha = \frac{2{,}5\,a\sqrt{1-a^2-b^2}}{1 + m/m_e + 2{,}5(1-a^2)}$$

Tốc độ bi theo tốc độ cơ khi chạm lệch $r$ (đơn vị R), với hệ số nảy $e$ không đổi:

$$\frac{v_{bi}}{v_{cơ}} = \frac{1+e}{1 + m/M + 2{,}5\,r^2}$$

Ở 0,5R bi chỉ còn 68% tốc độ so với chạm giữa. TP A.30 có một dạng khác, cho 61%. Tác giả nói chưa có số đo để chọn dạng nào.

**Suy luận:** thứ tự mềm 0,71 / vừa 0,73 / cứng 0,75; khối lượng đầu ngọn tỉ lệ với tiết diện; giới hạn 0,25R khi hết lơ; giới hạn 0,52R cho tẩy phenolic; ma sát đầu tẩy giảm 0–30% khi trượt (tốc độ và hướng bi sau trượt cơ được tính từ đó, xem T-012 mục 8); mức hãm cơ 20 m/s² sau cú chạm (T-012 mục 11).

## 2. Bàn

| Mốc | Thực tế | Loại | Nguồn |
|---|---|---|---|
| Bi lag, từ băng cuối về sát băng đầu | 7 s với bàn "tốc độ thi đấu" | Đo | DD/instructional-articles/pb-review/stimpmeter/ |
| Bi lăn vuông góc vào băng | Còn 0,818 tốc độ, gần như không đổi từ 0,28 đến 3,5 m/s | Đo (snooker) (*) | DD/physics_articles/ajp_09_hsv_article.pdf |
| Xoáy ngang 1/3, 2/3, tối đa; đánh thẳng qua bàn | Bật lệch khoảng 1, 2, 3 điểm | Quy tắc | DD/faq/bank-kick/effects/ |
| Kick một băng, bi lăn, không phê | Đường 2-1 về lỗ góc tới khoảng 5 điểm; từ 6 điểm bắt đầu dài, ở 9 điểm phải bù ngắm 1/3 điểm | Quy tắc, thử trên bàn | DD/bd_articles/2010/june10.pdf, DD/bd_articles/2024/jan24.pdf |
| Bi lăn chậm vào băng ở 10 / 20 / 30 / 40 / 50 / 60 / 70 / 80° (tính từ băng), không phê | Hướng khi đã lăn lại: 3,5 / 8,4 / 16,9 / 25,2 / 35,7 / 48,7 / 64,1 / 75,5° | Đo | DD/technical_proofs/new/TP_B-11.pdf |
| Kick ba băng, phê thuận (corner-5) | Băng 3 = số cơ − số băng 1; tốc độ và lượng phê ít ảnh hưởng tới điểm này | Quy tắc, thử trên bàn | DD/bd_articles/2010/nov10.pdf, dec10.pdf, 2011/jan11.pdf |
| Bi cái lăn cắt 1/4, 1/2, 3/4 bi | Lệch 27°, 34°, 27° | Tính | DD/faq/30-90-rules/30-degree-rule/ |
| Throw lớn nhất thường gặp | Khoảng 5°, trần khoảng 7° | Đo, tính | DD/faq/throw/maximum/ |
| Lỗ góc, bi chạy sát băng (lệch khoảng 6°) | Bi chậm nhận rộng gấp 2 bi mạnh | Đo (*) | DD/bd_articles/jewett_may_2013_pocket_size_part1.pdf |
| Lỗ góc, bi vào thẳng 45° | Bi mạnh không hẹp hơn bi chậm | Đo (*) | như trên |
| Hình lỗ | Má 142° và 104°; thềm góc 25–57 mm, thềm giữa 0–10 mm | WPA | https://www.poolroom.com/tournament-table-equipment-specifications/ |

## 3. Cú phá

| Mốc | Thực tế | Loại | Nguồn |
|---|---|---|---|
| Tốc độ phá nam chuyên nghiệp | 22–26 mph, trung bình 24 (10,7 m/s) | Đo (*) | DD/resource_files/Onoda_break_speed_BD_article.pdf |
| Phá hợp lệ có bi vào lỗ | 9 bi: 34–93%; 10 bi: 41–79%; 8 bi: 37–78% | Đếm | DD/faq/break/stats/ |
| Số bi ăn mỗi cú phá 9 bi | 0,9–1,3 | Đếm (*) | forums.azbilliards.com, thống kê 2024–2026 |

## 4. Cách chơi

- Q-Skills (Hopkins): 10 lượt, tối đa 200 điểm. 10 bi đầu đánh bất kỳ, 1 điểm mỗi bi. 5 bi cuối đánh theo thứ tự số, 2 điểm mỗi bi. Trượt là hết lượt. Mức: đến 30 giải trí, 60 trung bình, 90 khá, 120 cận chuyên nghiệp, 160 bán chuyên, 180 chuyên nghiệp. Nguồn: DD/instructional-articles/pb-review/hopkins-q-skills/
- Đấu bóng ma: phá, cầm bi, dọn hết bàn. Trượt hoặc lỗi là bóng ma thắng ván. Nguồn: https://vponline.celeris.com/news/post/13
- Lời chê lặp lại nhiều nhất ở các game khác là đối thủ máy, nên tôi chọn bóng ma thay cho máy.

## 5. Không tìm được
- Xác suất trượt cơ theo độ lệch; tốc độ và hướng bi sau khi trượt cơ.
- Độ nảy của băng ở tốc độ cú phá.
- Góc bật băng tính bằng độ theo tốc độ.
- Bán kính lỗ khoét trên đá.
