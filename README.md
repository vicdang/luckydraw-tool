# Lucky Draw

**[Mở Lucky Draw trên điện thoại ↗](https://vicdang.github.io/luckydraw-tool/)**

Điều khiển quay số từ điện thoại và công bố kết quả trên TV hoặc máy chiếu. Host thấy đủ mã trúng thưởng và có thể mở từng ô theo thứ tự tùy chọn.

<table>
  <tr>
    <th width="32%">Điện thoại của host</th>
    <th width="68%">Màn hình khán giả</th>
  </tr>
  <tr>
    <td valign="middle"><img src="docs/screenshots/host.png" width="100%" alt="Host thấy mã 183619, hai ô viền vàng và các nút xác nhận kết quả"></td>
    <td valign="middle">
      <img src="docs/screenshots/reveal.png" width="100%" alt="TV đang ẩn chữ số thứ hai và thứ năm của mã trúng thưởng">
      <br>
      <img src="docs/screenshots/winner.png" width="100%" alt="TV công bố mã 183619 với hiệu ứng pháo giấy sau khi mở đủ các ô">
    </td>
  </tr>
</table>

## Bắt đầu

1. Mở [trang host](https://vicdang.github.io/luckydraw-tool/) trên điện thoại. Nhấn **⚙ Cài đặt** để nhập danh sách và chọn các vị trí ẩn.
2. Trong mục **Màn hình lớn**, nhấn **Sao chép link** và mở đường dẫn đó trên TV hoặc máy chiếu.
3. Kiểm tra mã phòng trên hai màn hình khớp nhau. Khi host báo đã kết nối, nhấn **Bắt đầu quay**.

Giữ trang host mở và điện thoại sáng. Dữ liệu lưu theo trình duyệt và địa chỉ web. Lịch sử trên localhost không tự chuyển sang bản online.

## GitHub Pages

Bản Pages dùng PeerJS 1.5.5 (public/vendor/peerjs-LICENSE) với máy chủ báo hiệu công cộng và Google STUN để thiết lập WebRTC. Không có TURN dự phòng. Một số mạng chặn kết nối trực tiếp, khi đó thử cùng Wi-Fi. Bất kỳ ai có đường dẫn màn hình đều xem được kết quả công khai. Chỉ chia sẻ đường dẫn với người cần xem.

Để cập nhật Pages từ bản đã commit, chạy `git subtree push --prefix public origin gh-pages`.

## Chạy thử trong mạng Wi-Fi

Dùng Node.js 22, chạy `npm start`. Trên điện thoại mở http://IP-của-máy:3000/ và mở link Màn hình lớn trên TV. Dùng mạng riêng tin cậy vì bản local chạy HTTP. Dữ liệu phòng nằm trong RAM và mất khi tắt server.

## Đưa lên Vercel

1. Tạo repo GitHub chứa nội dung thư mục lucky-draw và import vào Vercel. Chọn Other, không cần build, dùng public làm thư mục đầu ra và api làm Functions. Không bật SPA rewrite.
2. Tạo Upstash Redis và khai báo UPSTASH_REDIS_REST_URL cùng UPSTASH_REDIS_REST_TOKEN trong Environment Variables của Vercel. Deploy lại nếu thêm biến sau lần deploy đầu.
3. Mở trang gốc bằng điện thoại. Chỉ chia sẻ link Màn hình lớn. Trình duyệt host lưu khóa phòng, danh sách và lựa chọn ô ẩn trong localStorage. Dùng một host mỗi phòng. Kết quả Redis hết hạn sau 24 giờ từ lần ghi cuối. Mỗi màn hình gọi API khoảng một lần mỗi giây, đóng khi dùng xong để giảm chi phí. Bản Pages dùng kết nối trực tiếp thay cho API.

## Quay

Mở Cấu hình, nhập tên trò chơi và chọn độ dài từ 1 đến 10 chữ số. Chọn số ô ẩn hoặc chạm từng vị trí để bật/tắt. Ô vàng là ô ẩn. Kéo thanh trượt để chọn 1–10 giây mỗi ô. Bấm Áp dụng cấu hình để cập nhật tên trên TV trước khi quay. Thay đổi vị trí ẩn áp dụng từ lượt kế tiếp. Đổi độ dài khi đang có kết quả sẽ yêu cầu xác nhận xóa kết quả.

Trong Danh sách quay, thay các mã mẫu bằng các mã đúng độ dài, không trùng, giữ cả số 0 đầu. Mở TV trước khi bấm Bắt đầu quay. Sau khi các ô công khai quay xong, chạm từng ô vàng để quay riêng ô đó. Chọn Hợp lệ hoặc Hủy kết quả trước khi quay tiếp. Cả hai nhóm mã đều không được quay lại trong cùng game, kể cả khi nhập lại danh sách. Hủy kết quả cũng xóa mã trên màn hình lớn.

## Game Storage

Chọn game trong danh sách hoặc bấm + Tạo game để sao chép danh sách và cấu hình với lịch sử trống. Link TV không đổi. Mở Hợp lệ / Đã hủy để xem từng nhóm. Dữ liệu game nằm trong localStorage của trình duyệt host theo địa chỉ web. Dùng cùng trình duyệt, cùng địa chỉ và một tab host. Xóa dữ liệu trang sẽ mất lịch sử.

## Nguồn danh sách

- Thủ công cho phép nhập hoặc dán trực tiếp.
- Nhập file hỗ trợ TXT UTF-8 (ngăn cách bằng khoảng trắng, xuống dòng, phẩy hoặc chấm phẩy) và Excel XLS/XLSX tối đa 5 MB. Chọn trang tính, cột mã và bỏ dòng tiêu đề nếu cần. Ô số nguyên được thêm số 0 bên trái, ô văn bản giữ nguyên. Kiểm tra bản xem trước trước khi thay danh sách. File được đọc trong trình duyệt bằng SheetJS 0.20.3 (public/vendor/LICENSE). Chỉ danh sách mã được gửi khi quay.
- Tạo thử sinh tối đa 10.000 mã không trùng trong phạm vi độ dài đã chọn.

Trong khi quay, host có thể bấm Dừng ngay để chốt các ô công khai hoặc ô đang mở. Mã trúng và các ô chưa mở được giữ nguyên.

Khi xác nhận hợp lệ hoặc hủy, mã đầy đủ sẽ xuất hiện trong nhóm tương ứng trên TV, kể cả khi chưa mở hết ô. TV hiển thị mỗi nhóm 6 thẻ mỗi trang, tự chuyển sau 6 giây. Lịch sử game đang chọn được đồng bộ vào phòng từ trình duyệt host.

Trên host, bấm × ở thẻ Hợp lệ hoặc Đã hủy để đưa mã lại vào danh sách quay hoặc loại hẳn trong game hiện tại. Cả hai cách đều gỡ thẻ khỏi TV. Quay lại đóng hộp thoại mà không thay đổi dữ liệu.

Trong Game Storage, bật Hiển thị tỷ lệ trúng giải trên TV để hiện phần trăm trúng giải cho mỗi mã. Tỷ lệ dựa trên số mã đủ điều kiện, cập nhật khi xác nhận hợp lệ, hủy, hoàn mã hoặc sửa danh sách. Tùy chọn mặc định tắt và được lưu theo game.
