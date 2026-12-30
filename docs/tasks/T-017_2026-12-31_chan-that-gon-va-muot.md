# T-017: Chân thật hơn, giao diện gọn, chạy mượt để bán được

| Status | Quy mô | Ngày tạo | Cập nhật | Liên quan |
|---|---|---|---|---|
| Done, lên trang thật 2026-12-31 00:57; bản vá mục 9 cùng ngày | L | 2026-12-31 | 2026-12-31 | T-008, T-012, T-015, T-016 |

## 1. Yêu cầu
"xem xét ra soát và cải tiến độ chân thật, chuẩn vật lý. kể cả giao diện nhưng cái nào thừa thấy vô lý thì bỏ nâng cấp những cái cần thiết. làm game mượt nhất để có thể bán kiếm tiền"

## 2. Những gì người chơi thấy rõ nhất, xếp theo thứ tự
1. Bi tới miệng lỗ thì biến mất. → rơi xuống, nằm lại trong lỗ.
2. Xoay ngắm nặng máy (khoảng 11 ms tính toán mỗi khung hình trên máy đo). → còn khoảng 4,5 ms.
3. Màn hình đầy bảng: hai bộ nút bắn, hai thanh lực, dòng phím dài, tám số đo. → một thanh chơi, một bảng gọn.
4. Bi chuyển động giật nhẹ ở màn hình không phải 60 Hz: hình chỉ có ở từng bước tính. → vẽ ở giữa hai bước.
5. Bi văng khỏi bàn mất ngay. → nảy trên thành bàn, rơi xuống sàn, có tiếng.
6. Mở game là màn hình đen, cú đầu khựng 36 đến 40 ms. → có màn hình chờ, dịch trước hình và làm nóng phép tính.
7. Đứng yên vẫn vẽ liên tục, nóng máy và tốn pin. → nghỉ vẽ khi không có gì đổi.
8. Mọi bi mới xếp đều quay cùng một mặt số về người chơi. → quay ngẫu nhiên.
9. Trang chính chỉ có hình vẽ sơ đồ, không biểu tượng, không cài được lên màn hình chính. → ảnh chụp trong game, biểu tượng, cài được.

## 3. Vật lý
Không đổi hằng số nào. Hai chỗ được đo lại:

**Độ nảy băng.** Thêm một nguồn chưa dùng: đo bằng bi có cảm biến DigiBall trên băng Klematch (diễn đàn AzBilliards, chủ đề "Measuring Rail Rebound without a high-speed camera").

| Số đo | Nguồn | Game |
|---|---|---|
| Tốc độ lăn sau / trước băng, đánh vuông góc | 0,517–0,548 | 0,51 |
| Quãng đường theo lực, Dr. Dave TP B.6 (chiều dài bàn) | 0,9 / 1,68 / 3 / 3,69 / 4,72 | 0,90 / 1,73 / 3,00 / 3,80 / 4,94 |

Góc bật ở 40–60° vẫn dốc hơn bảng TP B.11. Đã quét các tham số băng: chỉnh cho khớp TP B.11 thì đường băng 2 ăn 1 (kick thẳng) sai đi, và ngược lại. Hai nguồn mâu thuẫn nhau nên giữ nguyên, không chỉnh theo cảm giác.

**Số bi vào khi phá 9 bi** (xếp cao, 250 cú mỗi ô; số bi vào mỗi cú, tỷ lệ cú có bi vào). Số đếm ở giải thật khoảng 0,9–1,3 bi mỗi cú.

| Độ lệch tay | 8 m/s | 9 m/s | 10 m/s |
|---|---|---|---|
| 0,13° | 1,82 (94%) | 1,90 (89%) | 1,63 (84%) |
| 0,26° | 1,42 (84%) | 1,31 (74%) | 1,10 (68%) |
| 0,38° | 1,26 (78%) | 1,22 (69%) | 1,10 (60%) |
| 0,51° | 1,02 (68%) | 1,16 (66%) | 0,81 (53%) |

**Bi sau khi rời mặt bàn** (`js/drops.js`): phần cho mắt và tai, không chạm vào luật hay đường bi. Bi giữ tốc độ và xoáy lúc rời bàn, lăn qua mép, rơi 15 cm, nằm chồng lên nhau (góc chứa 5, giữa chứa 3, đầy thì lấy bi cũ nhất ra). Hệ số nảy trong túi da và trên sàn gỗ là ước lượng, không có số đo.

## 4. Đã bỏ hoặc giấu
| Thứ | Vì sao | Muốn lấy lại |
|---|---|---|
| Nút Bắn, thanh lực, ô điểm chạm, Đánh lại trong bảng Điều khiển | Trùng với thanh dưới màn hình | Vẫn có ở thanh dưới |
| Ô "lực phá" trong bảng | Trùng nút "Lực phá" ở thanh dưới | Thanh dưới |
| Nút "Trên" trong bảng | Trùng nút "Nhìn trên" | Nút "Nhìn trên", phím 2 |
| Nút Bắn trong thẻ bài học | Trùng | Thanh dưới, Space |
| Dòng phím tắt dài luôn hiện | Che bàn | Hiện trong 6 cú đầu; đủ ở "Cách chơi" (phím H) |
| Tám số kỹ thuật ở bảng phân tích | Chỉ cần góc cắt, má bi và có vào hay không | "Thêm số liệu", máy nhớ lựa chọn |
| Tùy chọn "bi cái trong suốt" ở Ngắm má | Tắt đi thì không ngắm được | Luôn bật |
| Thông báo đầu ván | Lặp lại bảng điểm | Bảng điểm |
| Hiệu ứng kính mờ sau các bảng | Tốn máy ở mọi khung hình | Không |
| Biểu tượng emoji | Mỗi máy hiện một kiểu | Thay bằng hình vẽ |
| Thanh xa gần, tay, mắt trên điện thoại | Che bàn | Gập vào nút "Tư thế" |
| `RoomEnvironment.js` | Không file nào dùng | Không |

Giữ nguyên mọi thứ được yêu cầu trước đây: xa gần khi ngắm, cầu tay cao thấp, nhìn trên, xem lại, đánh lại, tự nhắm bi nhỏ nhất, luật đã sửa.

## 5. Độ mượt, trước và sau
Đo trên trình duyệt chạy hình bằng phần mềm (không có card hình), cùng máy, hai bản chạy cạnh nhau.

| | Trước | Nay |
|---|---|---|
| Tính toán mỗi khung khi xoay ngắm, có đường ngắm (giữa / p95) | 8,9–11,1 / 13–22 ms | 4,5 / 8,3 ms |
| Như trên, trợ giúp "Thật" | 7,9–10,3 ms | 0,9 ms |
| Khung nặng nhất của cú phá đầu tiên | 36–40 ms | 13–16 ms |
| Khung vẽ khi đứng yên | liên tục | 0 |
| Tải lần đầu (qua nén) | 1431 KB | 1188 KB |
| Tải lần đầu (bung ra) | 3297 KB | 2522 KB |

Nguyên nhân nặng máy: `delete b.stick` đổi kiểu lưu của đối tượng bi trong V8, mọi phép đọc sau đó chậm gấp khoảng 4. Có phép thử giữ chỗ này.

Chất lượng tự động nay giảm độ nét trước (100, 85, 70%), hết mức mới bớt hiệu ứng, và nhớ mức hợp máy cho lần sau.

**Số đo này không cho biết:** tốc độ vẽ trên card hình của điện thoại thật. Phần tính toán nhẹ đi chắc chắn; phần vẽ (57 lần gọi, 44.000 tam giác) không đổi. iPhone ở chế độ tiết kiệm pin khóa 30 hình/giây.

## 6. Bản quyền và tên gọi
- Three.js r160 và bảng LTC: MIT, đã để giấy phép ở `vendor/LICENSE-three.txt`. File cũ khớp từng byte với bản gốc trên npm, nay dùng bản rút gọn chính thức cùng phiên bản.
- Tay, bàn, vân gỗ, tiếng: do code tạo. Phông chữ: của máy người dùng.
- Tên có trong game: WPA, World Nineball Tour, Q-Skills (Hopkins). Nêu nguồn luật thì được; đừng dùng trong tên hay quảng cáo như thể được họ bảo trợ. Đây không phải tư vấn pháp lý.

## 7. Còn chắn giữa game và chuyện bán
1. ~~Chưa có tên miền và https.~~ Đã có sẵn: https qua Cloudflare.
2. Chưa chạy thử trên iPhone và Android thật.
3. Chưa có đối thủ máy, chưa chơi qua mạng: một mình chỉ có luyện tập, bóng ma và Q-Skills.
4. 13 bài học.
5. Chưa có tài khoản và thu phí (`access.js` chỉ là khung hiển thị). Không làm trong đợt này vì cách bán chưa quyết.

## 8. Kiểm
- 460 phép thử đạt (trước là 444). Mới: `drops.test.js`, `page.test.js` (mọi nút code cần đều có trên trang, danh sách tải trước đủ), chất lượng hình, xem lại, bi giữ nguyên trường.
- Nhìn bằng ảnh chụp ở 1280×720, 390×844 dọc, 844×390 ngang: menu, đứng, cúi, đi quanh, ngắm má, bảng, ô điểm chạm, cách chơi, cài đặt, bài học đạt và chưa đạt, ván 8 và 9 bi sau cú phá, nhìn trên, xem lại, trang chính, trang bài học.
- Đánh lại và xem lại trả bi đã vào lỗ về đúng chỗ.
- `nginx.conf` có đổi (nén mức 6, thời hạn giữ ảnh): đã chạy nginx với đúng cấu hình này, mọi loại file trả về đúng.

## 9. Bản vá: mở trang không thấy bàn
**Hiện tượng** (01:03, Chrome trên máy tính, người đã từng vào): trang mới nhưng không có bàn, bố cục vỡ.

**Nguyên nhân.** Trang đi qua Cloudflare. Máy chủ gửi `no-cache` nhưng Cloudflare đặt lại hạn giữ file `.js`, `.css` ở trình duyệt (mặc định 4 giờ), còn HTML thì không. Người quay lại nhận HTML mới, CSS và JS cũ; JS cũ tìm nút đã bỏ nên dừng lúc khởi động. Dựng lại được y hệt bằng một máy chủ đứng giữa đặt `max-age=14400`: mở bản `feab27b` rồi `6a8a6a4`.

**Sửa.**
- `stamp.sh` chạy lúc dựng container: mọi file trang cần nằm ở `/v/<dấu vân tay nội dung>/`, ba trang HTML trỏ vào đó. Bản mới có địa chỉ mới toàn bộ nên không lẫn được. Trong JS, đường dẫn tính từ chính file (`import.meta.url`). File có phiên bản giữ một năm, file thiếu trả 404 và không được nhớ.
- Mỗi trang có đoạn canh lúc mở (`#guard`, giống nhau ở ba trang): phần trăm tải thật, file hỏng, lỗi chạy, chờ quá lâu, không có WebGL. HTML cũ còn sót thì tự lấy bản mới một lần.
- Màn hình chờ của game giữ tới khi bàn, tay và bài học đều có; menu mở sau đó. Trang bài học có khung chờ, bàn tập trong bài có chữ chờ và nút thử lại.
- Trình duyệt không có WebGL trước đây đứng mãi ở "Đang dựng bàn…"; nay nói rõ lý do.
- Bố cục: đo tự động chồng lấn, tràn, cuộn ngang ở 15 cỡ màn hình, mọi trạng thái. Sửa: thanh trượt đè lên thẻ bài học, thẻ cú đánh đè thẻ bài học khi cầm ngang, thanh chơi lọt dưới bảng ở máy tính bảng, bảng Điều khiển cao vừa nội dung.

**Thử.** Bản cũ rồi bản vá; bản vá rồi bản sau; HTML cũ trên máy chủ mới; 100 KB/s; hỏng JS, CSS, tay, bài học, danh mục, khung bàn tập; không WebGL; 6 kiểu chơi và 13 bài học mỗi thứ một cú. `tests/deploy.test.js` giữ các điều trên.
