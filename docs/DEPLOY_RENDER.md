# Đưa PIXEL PARTY lên Render để chơi cùng bạn bè

Sau khi làm xong các bước dưới đây, game có một địa chỉ cố định dạng `https://pixel-party-xxxx.onrender.com`. Ai có đường link đều mở được trên máy tính hoặc điện thoại, đăng ký tài khoản và vào phòng chơi cùng nhau.

Repo đã có sẵn hai file cho Render:

| File                | Tác dụng                                                                                                         |
| ------------------- | ---------------------------------------------------------------------------------------------------------------- |
| `render.yaml`       | "Bản thiết kế" (Blueprint): tạo một dịch vụ web và một cơ sở dữ liệu PostgreSQL ở Singapore (gần Việt Nam nhất). |
| `Dockerfile.render` | Build cả máy chủ lẫn giao diện vào một image; mỗi lần khởi động tự chạy migration cơ sở dữ liệu.                 |

Một tiến trình Node phục vụ cả giao diện, API và kết nối trò chơi trên cùng một địa chỉ, nên không cần cấu hình CORS hay tên miền.

## 1. Đưa code lên GitHub

Render lấy code từ GitHub (hoặc GitLab/Bitbucket).

1. Đăng nhập [github.com](https://github.com) và bấm **New repository**. Đặt tên, ví dụ `pixel-party`, chọn **Private** nếu không muốn công khai. Đừng tick "Add a README" vì repo cần trống.
2. Trong thư mục dự án, chạy (thay `TEN_BAN` bằng tên tài khoản GitHub của bạn):

   ```bash
   git add -A
   git commit -m "PIXEL PARTY"
   git branch -M main
   git remote add origin https://github.com/TEN_BAN/pixel-party.git
   git push -u origin main
   ```

File `.env` (chứa mật khẩu máy của bạn) đã nằm trong `.gitignore` nên **không** bị đưa lên.

## 2. Tạo dịch vụ trên Render

1. Vào [render.com](https://render.com) và đăng ký bằng tài khoản GitHub. Gói miễn phí không đòi thẻ.
2. Bấm **New +** → **Blueprint**.
3. Cho phép Render truy cập repo `pixel-party`, rồi chọn nó.
4. Render đọc `render.yaml` và liệt kê hai thứ sẽ tạo: `pixel-party` (web) và `pixel-party-db` (PostgreSQL). Bấm **Apply** (hoặc **Deploy Blueprint**).
5. Đợi khoảng 5-10 phút cho lần build đầu. Khi trạng thái chuyển sang **Live**, địa chỉ game hiện ở đầu trang dịch vụ `pixel-party`.

Không cần nhập biến môi trường nào:

- `DATABASE_URL` được nối tự động với cơ sở dữ liệu.
- `JWT_SECRET` được Render tạo ngẫu nhiên.

Kiểm tra nhanh: mở `https://<địa-chỉ-của-bạn>/api/health`. Nếu thấy `{"ok":true,"store":"prisma",...}` là đã chạy.

## 3. Mời bạn bè

Gửi đường link cho bạn bè. Mỗi người tự **Đăng ký**, rồi:

- tạo phòng và gửi **mã phòng** cho nhau, hoặc
- kết bạn trong mục **Bạn bè** và mời trực tiếp.

## Gói miễn phí: cần biết

| Điều gì                                        | Ảnh hưởng                                                                                                            | Cách khắc phục                                                                           |
| ---------------------------------------------- | -------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------- |
| Máy chủ **ngủ** sau 15 phút không ai truy cập  | Người đầu tiên mở game phải chờ khoảng 1 phút cho máy chủ thức dậy.                                                  | Nâng dịch vụ `pixel-party` lên gói **Starter** (trả phí theo tháng) để chạy liên tục.    |
| Cơ sở dữ liệu miễn phí **hết hạn sau 30 ngày** | Sau đó tài khoản, lịch sử và thành tích bị xóa (Render gửi email nhắc trước).                                        | Nâng `pixel-party-db` lên gói trả phí nhỏ nhất (Basic) trước khi hết hạn để giữ dữ liệu. |
| Ván đang chơi nằm trong bộ nhớ máy chủ         | Khi máy chủ khởi động lại (deploy bản mới, ngủ, nâng cấp), các ván đang dở bị mất. Tài khoản và lịch sử thì vẫn còn. | Cập nhật game lúc không ai đang chơi.                                                    |

Giá các gói có thể thay đổi; xem trang Pricing của Render. Để đổi gói: mở dịch vụ trên Render → **Settings** → **Instance Type**. Cũng có thể sửa `plan:` trong `render.yaml` rồi push.

## Cập nhật game

Mỗi lần push code lên nhánh `main`, Render tự build và deploy lại:

```bash
git add -A
git commit -m "Mô tả thay đổi"
git push
```

Migration cơ sở dữ liệu mới (nếu có) được áp dụng tự động khi máy chủ khởi động.

## Gặp lỗi?

- **Build hoặc deploy thất bại:** mở dịch vụ `pixel-party` → **Events** / **Logs** để xem thông báo lỗi.
- **Trang mở được nhưng không đăng nhập được:** xem **Logs**. Nếu có lỗi cơ sở dữ liệu, kiểm tra `pixel-party-db` đang **Available** và `DATABASE_URL` trong **Environment** đang trỏ tới nó.
- **Chạy thử image trên máy trước khi đưa lên:**

  ```bash
  docker build -f Dockerfile.render -t pixel-party-render .
  docker run -p 10000:10000 -e PORT=10000 \
    -e JWT_SECRET=mot-chuoi-ngau-nhien-dai-it-nhat-24-ky-tu \
    -e DATABASE_URL=postgresql://user:pass@host.docker.internal:5432/tenDB \
    pixel-party-render
  ```

  Sau đó mở <http://localhost:10000>.
