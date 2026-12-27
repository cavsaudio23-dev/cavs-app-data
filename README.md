# Kho nội dung app CAVS

Các app CAVS Connect, CAVS Tool đọc các file trong kho này mỗi lần mở (khi có mạng).
Sửa file ở đây → khách mở lại app là thấy nội dung mới, **không cần cài lại app**.

| File | Nội dung |
|---|---|
| `info.json` | Bảo hành (thời hạn, link tra cứu), hotline, email, địa chỉ, mạng xã hội |
| `dealers.json` | Danh sách đại lý theo khu vực |
| `faq.json` | Lỗi thường gặp (tab Hỗ trợ) |
| `overrides.json` | `new`: danh sách Sản phẩm mới (mã sản phẩm trên web, đúng thứ tự) · `hide`: sản phẩm ẩn khỏi app |
| `software.json` | Phần mềm vang số cho máy tính |
| `series.json` | Series video kỹ thuật "Hiểu âm thanh" |
| `video_links.json` | **Ghép video YouTube với sản phẩm** (video 3D hướng dẫn, giới thiệu). Mỗi dòng trong `links`: `{"ids": [11093], "yt": "<mã video 11 ký tự>", "kind": "guide", "code": "HD01", "drive": "<mã file gốc trên Drive>"}`; `drive` bắt buộc để khách tải được video; loại nào chưa đủ 20 video thì chờ, đủ mới lên cả loại; `kind`: `intro`, `guide` hoặc `other`. Đẩy file lên là máy tự cập nhật `videos.json` sau 1–2 phút. Tên video trên YouTube phải có đúng model, sai máy thì bị bỏ. **Mã tập kiểu mới (từ 26/12/2026):** `"code": "HD13-T01"`, mỗi video một dòng, không ghi part, parts, topic: số phần và nội dung tự lấy từ `video_episodes.json`. Tập bị chia đôi tệp thì thêm `"file": 1, "files": 2`. Mã không có trong `video_episodes.json` bị bỏ. Kiểu cũ (`"code": "HD01"`, bài chia phần thêm `"part": 1, "parts": 3, "topic": "Đấu nối"`) vẫn dùng được |
| `video_episodes.json` | Danh sách tập hướng dẫn theo kịch bản V3.2 (mỗi máy 3 tập, mỗi tập một tệp): mã `HDxx-Tyy`, sản phẩm, nội dung, số tệp dự kiến |
| `video_tai.json` | **File gốc để khách tải video về máy**, cho video nhúng sẵn trong bài web (video trong `video_links.json` thì ghi ô `drive`): `"<mã YouTube 11 ký tự>": "<mã file Drive>"`. File Drive phải để "Bất kỳ ai có đường liên kết" xem được. Mọi video trong Connect và trên web đều phải có dòng ở đây; thiếu thì video vẫn xem được nhưng không có nút tải, log của workflow ghi "CHƯA TẢI ĐƯỢC" |
| `videos.json` | Tự tạo lại mỗi ngày từ `video_links.json` và video nhúng trong bài sản phẩm cavsaudio.vn, **không sửa tay** |
| `server.json` | **Máy chủ CAVS** (dùng chung Nhật Hoàng Work): `{"api": "https://<mã-dự-án>.supabase.co/functions/v1/api/v1"}`. Có file này thì app và bản web bật: đại lý đăng nhập trên máy chủ, trạng thái đơn, máy gửi bảo hành, khách cần hỗ trợ, thông báo; người dùng gửi hỗ trợ thẳng cho CAVS. Chưa có file thì chạy như cũ |
| `dealer_keys.json` | Mã đại lý (chỉ có muối + băm, **không có mã gốc**). Thu hồi: `"active": false`. Đổi tên hiển thị: sửa `"name"`. Thêm mã mới: nhờ kỹ thuật chạy `tools/dealer_codes.py` trong repo app |
| `dealer_kit.json` | Khu vực đại lý: nơi nhận đơn (`order`), SMS bảo hành (`warranty`), phụ kiện / chi phí gợi ý, tài liệu (`docs`), caption mẫu (`captions`, dùng {ten} {gia} {link} {shop} {sdt}) |
| `presets.json` | Preset CAVS có sẵn cho vang (X600, X900, X500, FX480, AF38), hiện trong CAVS Tool → Preset. Mỗi mục: `model`, `name`, `group`, `note`, `raw` (chép nguyên từ file preset chia sẻ trong app). Kho công khai: ai cũng xem được số liệu preset |
| `albums.json` | Album ảnh công trình thực tế (ảnh trong `photos/cong-trinh/<thư mục>/`). Tự ghép vào `projects.json` sau các bài trên nhathoang.vn, hiện ở CAVS Connect › Công trình thực tế. Thêm ảnh: tải ảnh lên đúng thư mục rồi thêm tên file vào `photos` |
| `tech_notes.json` | Ghi chú kỹ thuật cho thợ (CAVS Tool › Công cụ): phối ghép loa với main, Echo/Reverb tham khảo, setup từ 4 loa, line array, cháy loa, loa sôi. Mỗi mục: `title`, `sub`, `sections` (tiêu đề `h` + các dòng `items`), `quiz` (câu hỏi, `options`, đáp án đúng `a` tính từ 0) |
| `room_guide.json` | Gợi ý cấu hình theo nhu cầu + diện tích. `picks`: điền model CAVS khuyên dùng (vd `["QX4.16"]`) để chỉ hiện đúng model đó |
| `cau_hinh.json` | **Xây dựng cấu hình dàn karaoke** cho người dùng (CAVS Connect › tab Cấu hình, cả app và bản web). `sets`: bậc phòng (`max` m²), mỗi bậc 3 phương án Tiết kiệm · Tiêu chuẩn · Cao cấp, mỗi mục `["mã sản phẩm", số lượng]`; `movieSub`: sub thêm khi chọn Karaoke + xem phim. `items`: vai trò, tên, thông số ngắn, đơn vị, công suất loa `w`, main `m`, mức main khuyến nghị `rec`, phòng tối đa `room`. Giá tự lấy từ danh mục sản phẩm. `note`: câu "chỉ mang tính tham khảo" |
| `software_guides.json` | **Hướng dẫn phần mềm vang số trên máy tính** (X400, X600, X900, Z1000, FX480 Pro, AF38). Hiện ở CAVS Connect › Hỗ trợ và Phần mềm vang số, CAVS Tool › Chỉnh vang (cả app và bản web). `common`: quy tắc chung. `guides`: mỗi phần mềm có `match` (mã model để ghép với `software.json`), thông tin `app`, `file`, `conn`, `lang`, `phone`, và `sections`; mỗi mục có tiêu đề `h`, tùy chọn `lead` (dẫn), `steps` (các bước), `feats` (cặp `["tên trên phần mềm", "giải thích"]`), `items` (gạch đầu dòng), `note` (lưu ý) |
| `guides.json` + `guides/img/` | Hướng dẫn sản phẩm (CAVS Connect › Hỗ trợ, và nút "Hướng dẫn sử dụng" trong trang sản phẩm): ảnh thật từng mặt máy, điểm chạm `hs` (x, y tính theo tỉ lệ ảnh, `v` = mặt máy), thông số, cách kết nối, lỗi thường gặp. Ảnh nằm trong `guides/img/`, đường dẫn ghi trong file là `img/…` |

## Cách sửa trên GitHub

1. Mở file → bấm biểu tượng bút chì (Edit).
2. Chỉ sửa chữ nằm giữa dấu ngoặc kép `"..."`. Giữ nguyên dấu `,` `[ ]` `{ }`.
3. Bấm **Commit changes**.

Nếu file bị sửa sai cấu trúc, app sẽ bỏ qua bản lỗi và giữ nội dung cũ, nên không làm hỏng app.
Mã sản phẩm (cho `new`, `hide`) là số ID của bài sản phẩm trên cavsaudio.vn.

**Không bao giờ** đưa mã đại lý gốc, giá đại lý hay dữ liệu khách hàng vào kho này (kho công khai).

## Preset vang số – một nguồn chung

Preset để trong Google Drive › **CAVS – Kho đại lý › 1. Preset vang số › <Model>** (X600, X900, X500, Z1000, FX480 Pro, AF38).
Mỗi ngày (4:41 sáng) máy GitHub tự đọc thư mục này:

| Loại file | CAVS Tool (thư viện preset) | CAVS Connect (đại lý tải về) |
|---|---|---|
| `.json` xuất từ CAVS Tool (Chia sẻ preset) | Có – nạp qua kiểm tra an toàn | Có |
| File preset của phần mềm máy tính | Không | Có |

Tên file = tên preset. Đặt `Nhóm - Tên.json` (vd `Karaoke - Gia đình 25m2.json`) để xếp nhóm.
Preset để nhầm thư mục model sẽ bị bỏ qua. **Không sửa tay `presets.json`**: file này được tạo lại từ Drive mỗi ngày.

## Bản web (thư mục `web/`)
Chạy bằng GitHub Pages (Settings › Pages › Deploy from a branch › `main` / `(root)`), địa chỉ `https://cavsaudio23-dev.github.io/cavs-app-data/web/`.

| Trang | Nội dung |
|---|---|
| `web/` | Trang chọn app |
| `web/connect/` | CAVS Connect bản web: đọc trực tiếp các file JSON ở thư mục gốc repo này |
| `web/tool/` | Trang báo đã ngừng bản web (từ 26/12/2026) |
| `web/sim/` | Trang báo đã ngừng bản web (từ 26/12/2026) |
| `web/privacy.html` | Chính sách bảo mật dùng cho CH Play |
| `web/swguide.js` | Phần hiển thị Hướng dẫn phần mềm vang số, dùng chung cho `web/connect/` và `web/tool/`; nội dung nằm ở `software_guides.json` |

Sản phẩm web: chạy `python3 tools/build_web_products.py ../cavs-audio-tools/assets/data/web_products.json` sau khi cập nhật sản phẩm trong app.
