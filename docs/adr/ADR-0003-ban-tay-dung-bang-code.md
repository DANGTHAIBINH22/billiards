# ADR-0003: Bàn tay cầu dựng bằng code, tính sẵn lưới thành file

| Status | Ngày | Task |
|---|---|---|
| Accepted | 2026-12-24 | T-008 |

## Context
Góc nhìn người chơi cần một bàn tay làm cầu: bốn kiểu (hở, khép, tì băng, kê cao), cơ phải tựa đúng lên da ở mọi độ cao điểm chạm và độ dốc cơ. Trang không có bước build, thư viện nằm trong `vendor/`, không tải gì từ nơi khác lúc chạy (T-008.BR7).

## Decision
- Khung xương tay (`js/hand/rig.js`) bọc bằng trường khoảng cách trơn, tạo lưới rồi rút gọn còn 15.000 tam giác mỗi kiểu.
- Bộ giải tìm tư thế sao cho da cách thân cơ 0,4 mm, cho từng cặp (độ cao, độ dốc). Bảng tư thế này nằm trong file cùng lưới.
- Tính sẵn bằng `node tools/bake-hand.mjs`, kết quả là `assets/hand/*.bin`, commit vào repo. Lúc chạy chỉ nội suy tư thế và uốn lưới bằng skinning.

## Alternatives
| Phương án | Lý do không chọn |
|---|---|
| Mô hình tay WebXR `generic-hand` (MIT) | Phải thêm GLTFLoader và file ngoài; vẫn phải tự tạo dáng; dễ bóp méo ở chỗ gập sâu của kiểu khép |
| Tạo lưới lúc chạy | 1–2 s mỗi kiểu trên máy mạnh, lâu hơn trên điện thoại |
| Hình tay phẳng (sprite) | Không đổi được theo góc nhìn, độ dốc cơ, điểm chạm |

## Consequences
- Không vướng giấy phép; đổi dáng tay chỉ là sửa công thức trong `tools/hand-poses.mjs` rồi chạy lại công cụ (khoảng 10 s).
- Trang giả lập nặng thêm khoảng 750 KB sau nén (bốn file `.bin`). Game chơi được trong lúc tay đang tải, và cả khi tải hỏng.
- `rig.js` dùng chung cho công cụ và game: sửa kích thước xương hoặc thân cơ thì **phải** chạy lại `tools/bake-hand.mjs`. `tests/hand.test.js` đo trên lưới đã uốn nên sẽ báo lỗi nếu quên.
- Da kém chi tiết hơn bản quét người thật. Găng ba ngón che phần lớn điểm yếu này và được bật mặc định.
