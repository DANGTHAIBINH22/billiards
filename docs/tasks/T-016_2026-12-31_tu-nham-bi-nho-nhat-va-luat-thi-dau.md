# T-016: Tự nhắm bi nhỏ nhất, soát lại luật thi đấu

| Status | Quy mô | Ngày tạo | Cập nhật | Liên quan |
|---|---|---|---|---|
| Xong trên nhánh `cloud/luat-thi-dau`, chưa lên trang thật | M | 2026-12-31 | 2026-12-31 | T-011, T-012, T-015 |

## 1. Yêu cầu
"trong các thể thức 9 10 bi thì tự động focus vào bi số đánh nhỏ nhất trong mỗi lượt cơ, xem xét rà soát và chỉnh sửa lại các luật trong thi đấu đúng nhất".

## 2. Nguồn
| Viết tắt | Tài liệu |
|---|---|
| R | [WPA Rules of Play, hiệu lực 2026-10-21](https://wpapool.com/wp-content/uploads/2026/10/WPA-Rules-2026-10-21-211.pdf) |
| Reg | [WPA Playing Regulations, hiệu lực 2026-10-21](https://wpapool.com/wp-content/uploads/2026/10/WPA-Regs-2026-10-21-211.pdf) |
| WNT | [World Nineball Tour Event Rules 2026](https://worldnineballtour.com/wp-content/uploads/FINAL-2026-WNT-Event-Rules.pdf) |
| Q | [Hopkins Q-Skills, Dr. Dave](https://drdavepoolinfo.com/instructional-articles/pb-review/hopkins-q-skills/) |

Hai tệp WPA đọc qua công cụ trích nội dung, không đọc được nguyên văn từng chữ.

## 3. Tự nhắm bi nhỏ nhất
- 9 bi và 10 bi, ván hai người và đấu bóng ma: `rotationBall()` cho biết bi phải chạm trước, `faceTarget()` quay cơ về tâm bi đó.
- Chạy khi bi đứng yên sau mỗi cú, sau khi trả lời hộp thoại (push-out, luật ba bi, vào sai lỗ) và khi thả bi cái vừa đặt. Sau đó người chơi xoay đi đâu cũng được.
- Đứng, cúi, ngắm má: mắt quay theo. Đi quanh bàn: đầu quay về bi (`roam.face`). Nhìn trên và 3D: hình giữ nguyên vì đã thấy cả bàn, chỉ cơ quay. Vòng vàng quanh bi ở mọi góc trừ "Ngắm má".
- Đánh lại (Z) trả về đúng hướng ngắm cũ, không nhắm lại.
- Trước đây chỉ góc người chơi có tự quay, và đặt bi cái xong thì không quay lại.

## 4. Luật đã sửa
| Luật | Trước | Nay |
|---|---|---|
| R 5.7, 6.9: phá 9, 10 bi cũng phải chạm bi 1 trước | Không kiểm | Lỗi, đối thủ cầm bi |
| R 3.10, 2.13: tâm bi nằm trên vạch đầu là chưa ở sau vạch | Được đặt đúng trên vạch, chỗ đặt sẵn cũng ở đó | Phải ở sau vạch (1 mm); luyện tập và link cũ giữ nguyên |
| R 2.7: bi dính băng ép lại băng đó không tính chạm băng | Tính là chạm | Không tính, trừ khi rời băng rồi chạm lại; có dòng nhắc khi bi mục tiêu dính băng |
| R 3.2: hai bi chạm gần như cùng lúc thì coi như chạm bi hợp lệ trước | Lấy bi đầu tiên theo máy tính | Trong 1 ms thì lợi cho người đánh. Luật không cho số, 1 ms là giả định |
| R 1.5: đặt lại bi sát bi cản, nhưng không chạm bi cái | Hở tới 4 mm | Chạm khít bi cản, cách bi cái 1 mm |
| R 4.2: 8 bi xếp ngẫu nhiên trừ bi 8 và hai góc | Bi 1 luôn đứng đầu | Ngẫu nhiên |
| R 6.2: 10 bi xếp ngẫu nhiên trừ bi 1 và bi 10 | Bi 2, 3 luôn ở góc | Ngẫu nhiên |
| R 4.3 d: phá 8 bi quá nhẹ | Kèm lỗi thì mất quyền đòi phá lại; không chạm bi nào không tính lỗi | Vẫn được chọn xếp lại; không chạm bi là lỗi |
| R 1.6: cầm bi sau vạch mà mọi bi đánh được cũng ở sau vạch | Chưa có | Hỏi có muốn đặt bi gần vạch nhất lên chấm |
| R 3.13, Reg 8: nhắc người đang có 2 lỗi khi vào bàn | Chỉ nhắc lúc phạm | Nhắc cả hai lúc |
| R 1.3: thay phiên phá | Mỗi trận một ván, người 1 luôn phá | Chạm 1, 3, 5, 7, 9 (mặc định 5), thay phiên phá, chọn người phá ván đầu |
| R 1.13, 4.11, 5.9, 6.11: bế tắc | Chưa có | Nút "Ván bế tắc: xếp lại", người phá ván đó phá lại |
| Reg 16 (5): bi 9 vào khi phá chưa đủ luật ba bi thì đặt lại | Đấu bóng ma tính là thắng | Đặt lại như ván đấu |

Chữ trong game: xếp thấp ghi là kiểu cũ; break box ghi là của World Nineball Tour (cả ở bài học); hết ván có ghi lý do thắng thua.

## 5. Đã đúng, giữ nguyên
- 9 bi: 4 bi chạm băng hoặc có bi vào (5.3), luật ba bi và quyền trả lượt (Reg 16), push-out (5.4), bi 9 vào hợp lệ là thắng (5.5), chỉ bi 9 được đặt lại (5.6), 3 lỗi liên tiếp thua ván (5.8).
- 10 bi: gọi bi và lỗ mọi cú sau phá, không có gọi thủ (6.5), vào sai thì đối thủ chọn (6.6), bi 10 chỉ thắng khi là bi cuối (6.7), chỉ bi 10 được đặt lại (6.8).
- 8 bi: bàn mở, nhóm theo bi đã gọi, gọi thủ, thua khi bi 8 vào sai (4.4–4.8), không có luật 3 lỗi (4.9).
- Chung: bi cái rơi, bi văng, không chạm băng, chạm hai lần, bi dính (3.1–3.7), chạm bi sau vạch (3.11).

## 6. Chỗ các nguồn khác nhau hoặc tùy giải
- **Break box:** WPA cho đặt ở đâu cũng được sau vạch (5.3 a), WNT dùng break box. Bật sẵn như trước vì giải 9 bi lớn dùng; nay tắt được trong menu.
- **Luật ba bi:** WPA bắt buộc ở giải 9 bi có tính điểm nên bật sẵn; tắt được.
- **Cảnh cáo phá nhẹ** (WNT): do trọng tài xét, không làm.
- **Đồng hồ 30–35 giây** (Reg 18, WNT): giám đốc giải quyết định, chưa làm.
- **Thi lag** (1.2): thay bằng chọn người phá hoặc bốc thăm.
- **Q-Skills** không phải luật thi đấu. Vẫn khác luật gốc: chỉ có một trong ba cách đặt lại bi cái.

## 7. Kiểm
- Toàn bộ test: 444 đạt. Test mới ở `tests/rules.test.js`, `tests/racks.test.js`, `tests/roam.test.js`.
- Trình duyệt ở 1100×680, 390×844, 844×390: tự nhắm ở 4 góc nhìn, kéo đặt bi cái, push-out hai cách trả lời, đi quanh bàn, đánh lại, hết ván, bế tắc, 8 bi phá nhẹ, xin đặt bi, menu. Không lỗi console.
- 191 cú liên tiếp ở 9 bi, 10 bi và bóng ma: trước cú nào cơ cũng đúng hướng bi nhỏ nhất.
- Chưa thử trên iPhone thật; không mở được trang thật từ đây.
