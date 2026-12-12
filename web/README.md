# Mã nguồn web CAVS (Connect / Tool / Mô phỏng 3D / trang khách)

Đây là **nguồn đọc được** của các web app. Kho công khai `cavs-app-data` chỉ chứa **bản đã rút gọn mã**
(xóa chú thích, đổi tên biến nội bộ) + ảnh + dữ liệu.

## Sửa web thì sửa ở đây
1. Sửa file trong `web-src/`.
2. Đẩy lên `main` (hoặc chạy tay workflow **Đăng web (rút gọn mã)**).
3. Workflow tự rút gọn mã rồi đăng ra `cavs-app-data/web/`. Link và QR không đổi.

Không sửa trực tiếp `web/*.js` bên `cavs-app-data` nữa — bản đó là bản rút gọn, sẽ bị ghi đè.

## Không nằm ở đây (giữ bên cavs-app-data)
- Ảnh: `web/assets`, `web/chamanh/img`, ...
- Dữ liệu: các file `.json` (sản phẩm, preset, đại lý, ...), `web/data`.

Rút gọn mã giữ nguyên biến toàn cục (`C`, `R`, `S`, `E`, `window.*`, `self.*`) nên các file gọi chéo nhau vẫn chạy.
