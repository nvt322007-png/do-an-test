# Spendly

Ứng dụng quản lý chi tiêu cá nhân với React và Vite.

## Chạy ứng dụng

```sh
npm install
npm run dev
```

Chạy kiểm tra bằng `npm run lint` và tạo bản build production bằng `npm run build`.

## Tính năng

- Theo dõi số dư đầu kỳ theo nguồn tiền; số dư hiện tại tự tính từ giao dịch.
- Ghi thu/chi, chuyển tiền nội bộ, sửa hoặc xóa giao dịch và đính kèm hóa đơn.
- Bắt đầu sổ mới bằng dữ liệu trống; xóa dữ liệu cũ có xác nhận trong Cài đặt.
- Tìm kiếm, lọc giao dịch theo danh mục và khoảng ngày; xuất CSV.
- Nhập giao dịch từ CSV với chọn cột, xem trước và phát hiện giao dịch trùng.
- Sao lưu và khôi phục dữ liệu bằng tệp JSON.
- Đặt ngân sách tổng và ngân sách theo danh mục.
- Tự ghi giao dịch định kỳ khi đến hạn và hiển thị nhắc trước tối đa 3 ngày.
- Tạo danh mục riêng, mục tiêu tiết kiệm và theo dõi đóng góp mà không tự thay đổi số dư ví.
- Xem ảnh hóa đơn đính kèm và dự báo chi tiêu cuối tháng.
- Lập kế hoạch tháng với thu nhập dự kiến, mục tiêu để dành, khoản định kỳ, chi đã phát sinh và mức chi gợi ý mỗi ngày.
- Báo cáo thu chi theo tháng, phân bổ chi tiêu và so sánh với tháng trước.
- Lưu dữ liệu trong `localStorage` của trình duyệt.
- Dùng cá nhân, nhập liệu thủ công; không kết nối ngân hàng.

## Giới hạn hiện tại

Dữ liệu chỉ nằm trên trình duyệt hiện tại. Giao dịch định kỳ được xử lý khi mở ứng dụng; nhắc nhở chỉ hiển thị trong ứng dụng. Đồng bộ nhiều thiết bị, đăng nhập, ví chia sẻ và xử lý OCR hóa đơn cần backend hoặc tích hợp dịch vụ riêng.

Kế hoạch tháng là ước tính dựa trên số liệu nhập thủ công. Nếu chưa nhập thu nhập dự kiến, ứng dụng dùng tổng thu nhập đã ghi nhận trong tháng; thay đổi kế hoạch không tự tạo giao dịch hoặc trừ tiền.
