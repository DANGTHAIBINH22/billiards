# T-009: Mẫu bàn hiện đại, chân vát, viền nhôm

| Status | Quy mô | Ngày tạo | Cập nhật | Liên quan |
|---|---|---|---|---|
| Done | M | 2026-12-24 | 2026-12-24 | T-008 |

> Mẫu tham khảo: Rasson Acurra bản 9 ft. Chỉ học kiểu dáng; không dùng logo, tên hãng hay ảnh của hãng.

## 1. Nghiệp vụ
### 1.1 Bối cảnh & mục tiêu
- **Vấn đề:** bàn trong game là kiểu gỗ cổ điển, chân tròn, nỉ xanh lá. Bạn muốn kiểu bàn thi đấu hiện đại đang phổ biến.
- **Thành công khi:** nhìn vào nhận ra kiểu bàn đó, không thấy logo nào, và mọi cú đánh chạy y như trước.

### 1.2 Đặc điểm lấy từ ảnh và thông số
| Bộ phận | Bàn thật | Trong game |
|---|---|---|
| Kích thước ngoài | 114,96 × 64,96 inch (2,92 × 1,65 m) | Đã đúng sẵn: mặt chơi 2,54 × 1,27 m, mặt băng 19 cm |
| Mặt băng | Gỗ đen hoặc xám vân ngang, nút ngắm tròn bằng thép | Làm mới lớp phủ, nút ngắm thép |
| Viền ngoài mặt băng | Nẹp nhôm chạy quanh bàn | Thêm mới |
| Góc và lỗ giữa | Ốp nhôm bo tròn, lòng lỗ đen | Thay ốp đen và da nâu |
| Thành bàn | Cao khoảng 18 cm, hơi thu vào ở đáy, góc bo tròn | Làm mới |
| Dầm dưới | Thụt vào, có nẹp nhôm ở mép dưới | Làm mới |
| Chân | Bốn chân dẹt vát, choãi ra ngoài, đế nhôm | Thay chân tròn |
| Nỉ | Ảnh có xanh dương (bàn đen) và xám (bàn xám) | Xanh dương, xanh lá, xám |
| Logo | Hai chỗ trên thành bàn | **Không làm** |

Số đo thành bàn, dầm và chân ước lượng từ ảnh, vì trang bán hàng không ghi.

### 1.3 Phạm vi
| In scope | Out of scope |
|---|---|
| Mẫu bàn mới hai màu (đen, xám); ba màu nỉ; chọn trong cài đặt; giữ mẫu cũ để chọn; bàn thứ hai trong phòng đổi màu nỉ theo | Đổi vật lý, cỡ lỗ, độ nảy băng; hộc trả bi; bàn 7 và 8 ft; đổi phòng |

### 1.4 Yêu cầu
| ID | Yêu cầu |
|---|---|
| T-009.R1 | Có mẫu bàn "Hiện đại" màu đen và màu xám, đủ các bộ phận ở mục 1.2 |
| T-009.R2 | Chọn được mẫu bàn và màu nỉ trong cài đặt, đổi ngay, được nhớ |
| T-009.R3 | Không có logo, tên hãng hay chữ nào trên bàn và trong giao diện |
| T-009.R4 | Vật lý, bài học, chỗ đặt tay giữ nguyên |
| T-009.R5 | Giữ được tốc độ và dung lượng đã đạt ở T-008 |

### 1.5 Business rules
- **T-009.BR1:** mẫu bàn chỉ là hình. Mép băng, miệng lỗ, chiều cao mặt băng dùng chung một bộ số với vật lý và bàn tay.
- **T-009.BR2:** đổi bàn hoặc nỉ không làm mất ván, vị trí bi hay hướng ngắm.

## 2. Acceptance criteria và test case
Loại: **U** = test tự động trong `npm test`; **T** = trình duyệt.

| ID | Yêu cầu | Trường hợp | Kết quả mong đợi | Loại |
|---|---|---|---|---|
| T-009.AC1 | R1 | Dựng từng mẫu: cổ điển, đen, xám | Đủ 6 lỗ, 18 nút ngắm, 6 đoạn băng, 4 chân, 3 chấm bàn | U |
| T-009.AC2 | R1 | Đo khối bàn hiện đại | Ngoài 2,92 × 1,65 m, sai không quá 1 cm; chân chạm sàn, không xuyên sàn | U |
| T-009.AC3 | R1 | Bốn chân | Đối xứng qua hai trục, choãi ra ngoài, không vượt mép bàn | U |
| T-009.AC4 | R1 | Nẹp nhôm và ốp góc | Có quanh cả bàn; không cao hơn mặt băng quá 1 mm; không lấn vào miệng lỗ | U |
| T-009.AC5 | R1 | Đáy lòng lỗ | Không bộ phận nào của thành bàn che qua lỗ khi nhìn từ trên | U |
| T-009.AC6 | R3 | Quét code, giao diện, và mọi lệnh vẽ chữ khi dựng bàn | Không có tên hãng; không chữ nào được vẽ lên bàn | U |
| T-009.AC7 | R2 | Cài đặt: từng giá trị đúng, giá trị sai, dữ liệu cũ chưa có mục này | Giá trị đúng được giữ, sai về mặc định, lựa chọn cũ không mất | U |
| T-009.AC8 | R2 | Đổi qua đủ 9 tổ hợp (3 mẫu × 3 màu nỉ), rồi đổi 20 lần liên tiếp | Màu nỉ và phản chiếu trên bi đổi theo; bộ nhớ đồ họa không tăng dần | U, T |
| T-009.AC9 | R2, BR2 | Đổi khi đang ngắm, đang cúi, bi đang chạy, đang xem lại, giữa ván 9 bi | Vị trí bi, lượt chơi và hướng ngắm không đổi; không lỗi console | T |
| T-009.AC10 | R4 | 20 cú đối chiếu của 10 bài học | Giống hệt trước, từng chữ số | U |
| T-009.AC11 | R4 | Chọn chỗ đặt tay ở cả ba mẫu, có thế sát băng, góc bàn, lỗ giữa | Tay tựa lên mặt băng, không lún quá mức cho phép của T-008 | U, T |
| T-009.AC12 | R5 | Ba mức chất lượng × ba mẫu | Mức cao không quá 16 ms (p95); tổng thêm so với bản trên web không quá 1,2 MB | T |
| T-009.AC13 | R1, R2 | 1440×900 và 375×812, năm góc nhìn | Không hở khe, không nhấp nháy mặt chồng nhau; đường ngắm và nhãn vẫn đọc rõ trên cả ba màu nỉ; mục chọn cao từ 44 px | T |

## 3. Thiết kế
### 3.1 Impact analysis
| File | Thay đổi |
|---|---|
| `js/table-style.js` (mới) | Bảng số liệu của từng mẫu và màu nỉ |
| `js/table.js` | Tách phần dùng chung (nỉ, băng, lỗ) khỏi phần theo mẫu (ốp, nẹp, thành, chân) |
| `js/shading.js`, `js/env.js` | Màu nỉ đổi được lúc chạy, kể cả phản chiếu trên bi và bàn thứ hai |
| `js/player/settings.js`, `js/main.js`, `gia-lap/index.html` | Hai mục chọn mới |
| `tests/table-style.test.js` (mới), `tests/settings.test.js` | Test case mục 2 |

Không đụng: `js/physics.js`, `js/hand/`, `lessons/`.

### 3.2 Giải pháp
- Dựng bằng code như bàn hiện tại, không tải mô hình hay ảnh ngoài.
- Đổi mẫu: mỗi mẫu dựng một lần khi được chọn lần đầu rồi giữ lại, đổi qua lại chỉ thay nhóm đang hiện. Đổi nỉ: chỉ đổi màu.
- Test chạy trên Node với canvas giả, nhờ vậy đo được đúng khối hình sẽ vẽ và ghi lại được mọi lệnh vẽ chữ.

### 3.5 Edge cases & rủi ro
| Rủi ro | Cách xử lý |
|---|---|
| Nẹp nhôm chói dưới đèn, làm rối mắt lúc ngắm | Nhôm mờ, kiểm bằng ảnh ở góc người chơi |
| Đường ngắm trắng hoặc bi xanh dương chìm trên nỉ xanh dương | Kiểm từng màu bi trên từng màu nỉ, chỉnh sắc độ nỉ |
| Bo góc ngoài khác số mà bàn tay dùng | Giữ bo 5 cm như hiện tại, có test |

## 4. Thay đổi thực tế
| File | Thay đổi | Yêu cầu |
|---|---|---|
| `js/table-style.js` (mới) | Ba mẫu bàn, ba màu nỉ, giá trị mặc định | R1, R2 |
| `js/table-modern.js` (mới) | Dựng nẹp nhôm, thành bàn, dầm, bốn chân choãi, đế nhôm | R1 |
| `js/table.js` | Tách phần dùng chung khỏi phần theo mẫu; `setStyle`, `setCloth`; sửa pháp tuyến ở mép vải quanh lỗ (lỗi có từ T-008, test tìm ra) | R1, R2, R4 |
| `js/shading.js`, `js/env.js` | Màu nỉ đổi lúc chạy trên bi và bàn thứ hai; mặt ngoài bàn không còn phản chiếu màu nỉ | R1, R2 |
| `js/player/settings.js`, `js/main.js`, `gia-lap/index.html`, `css/style.css` | Mục "Bàn" trong cài đặt, áp dụng ngay và được nhớ | R2 |
| `tests/table-style.test.js`, `tests/fake-canvas.js` (mới) | 41 test cho AC1–AC8 và AC11 | R1–R4 |

**Khác với thiết kế:** mẫu cũ được giữ trong bộ nhớ thay vì giải phóng, để đổi qua lại không phải dựng lại. Test cài đặt nằm chung trong `tests/table-style.test.js`, không sửa `tests/settings.test.js`.

## 5. Kết quả kiểm tra
Toàn bộ `npm test`: 252 test, 250 đạt, 0 lỗi, 2 todo có từ trước (Node 22 và Node 20). Phần trình duyệt do chính người làm kiểm, không có lượt kiểm độc lập.

| AC | Kết quả | Bằng chứng |
|---|---|---|
| AC1–AC7 | Đạt | `tests/table-style.test.js` |
| AC8 | Đạt | Test 9 tổ hợp và 20 lần đổi; trên trình duyệt số khối hình (308) và ảnh phủ (46) không đổi sau 20 lần |
| AC9 | Đạt | Đứng, cúi, đẩy cơ, bi chạy, xem lại, trước / giữa / sau cú phá 9 bi: trạng thái không đổi; cùng một cú phá, có đổi bàn và không đổi bàn, bi dừng ở đúng một chỗ; không lỗi console |
| AC10 | Đạt | 20/20 cú giống hệt bản trên web |
| AC11 | Đạt | Test dò mặt băng dưới lòng bàn tay ở cả ba mẫu; trình duyệt: đổi mẫu không làm tay hay mắt xê dịch. Chưa soi bằng mắt từng thế góc bàn, lỗ giữa trên từng mẫu |
| AC12 | **Chưa kết luận phần tốc độ** | Dung lượng thêm 928.119 byte (gzip), đạt. Tốc độ: xem dưới |
| AC13 | Đạt | 1440×900: đứng, cúi, xoay tự do, từ trên, ngắm má; 15 bi trên ba màu nỉ. 375×812: đang cúi và bảng cài đặt; ô chọn cao 44 px, không tràn ngang. Khoảng cách giữa hai ô chọn chỉnh sau ảnh này, chưa chụp lại |

**Tốc độ:** lúc đo có ứng dụng khác dùng nhiều GPU, nên cùng một cảnh lệch gấp đôi giữa hai lần. Đo xen kẽ ba mẫu, 1440×900, DPR 2, ms mỗi khung (nhanh / giữa / p95):

| Mức | Hiện đại đen | Hiện đại xám | Cổ điển |
|---|---|---|---|
| Cao | 8,8 / 18,8 / 67 | 9,7 / 18,9 / 54 | 8,2 / 15,6 / 90 |
| Vừa | 8,0 / 13,6 / 42 | 9,1 / 13,9 / 49 | 7,9 / 13,8 / 57 |
| Thấp | 4,1 / 6,8 / 14 | 4,9 / 7,7 / 15 | 4,2 / 6,7 / 15 |

Lần đo ít nhiễu nhất ở mức cao: p95 là 12,9 (đen), 18,2 (xám), 17,9 (cổ điển). Cột "nhanh" cho thấy bàn mới nặng hơn bàn cổ điển khoảng 0–1,5 ms. Cần đo lại khi máy rảnh để kết luận mốc 16 ms.

## 6. Quyết định & câu hỏi mở
- **Đề xuất, sẽ làm theo nếu bạn duyệt:**
  1. Mặc định là bàn đen, nỉ xanh dương. Bàn cổ điển vẫn chọn được.
  2. Trong game gọi là "Hiện đại đen" và "Hiện đại xám", không nhắc tên hãng.
  3. Làm tiếp trên nhánh `feat/first-person`, vì T-008 chưa commit.
- **Đã chốt:** duyệt cả ba đề xuất ngày 2026-12-24.

## 7. Giới hạn đã biết
- Thành bàn, dầm và chân đo theo ảnh, có thể lệch vài cm so với bàn thật.
- Thân bàn được làm sáng hơn thực tế, nếu không bàn đen mất khối trong phòng tối.
- Bàn thứ hai trong phòng chỉ đổi màu nỉ, vẫn giữ kiểu gỗ cũ.
