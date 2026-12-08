# Hướng dẫn khởi động PIXEL PARTY

Tài liệu này hướng dẫn cài đặt và chạy PIXEL PARTY trên máy của bạn, cách chơi thử với bạn bè và cách đổi ngôn ngữ sang tiếng Việt.

## 1. Chuẩn bị

| Phần mềm       | Phiên bản                             | Ghi chú                                                                         |
| -------------- | ------------------------------------- | ------------------------------------------------------------------------------- |
| Node.js        | 22 trở lên                            | Kiểm tra bằng `node -v`                                                         |
| npm            | đi kèm Node                           | Kiểm tra bằng `npm -v`                                                          |
| Docker Desktop | bất kỳ                                | Chỉ cần nếu muốn dùng PostgreSQL + Redis. Không có Docker vẫn chạy được (mục 3) |
| Trình duyệt    | Chrome, Edge, Firefox, Safari bản mới |                                                                                 |

## 2. Cài đặt (làm một lần)

Mở terminal tại thư mục dự án rồi chạy:

```bash
npm install
```

Tạo file cấu hình `.env` từ file mẫu:

```bash
# macOS / Linux / Git Bash
cp .env.example .env

# Windows PowerShell
Copy-Item .env.example .env
```

## 3. Chạy game

### Cách A: có Docker (dữ liệu được lưu lại)

```bash
npm run db:up        # bật PostgreSQL + Redis trong Docker
npm run db:migrate   # tạo bảng trong cơ sở dữ liệu (chỉ cần lần đầu hoặc khi có migration mới)
npm run dev          # bật máy chủ game (cổng 3001) và giao diện (cổng 5173)
```

### Cách B: không có Docker (chạy nhanh nhất)

Mở file `.env`, sửa dòng:

```
STORE=memory
```

rồi chạy:

```bash
npm run dev
```

Ở chế độ này mọi dữ liệu (tài khoản, bạn bè, lịch sử) nằm trong bộ nhớ và **mất khi tắt máy chủ**. Chế độ này hợp để thử nhanh.

### Mở game

Khi terminal hiện dòng `VITE ... ready` và `listening on :3001`, mở trình duyệt vào:

**http://localhost:5173**

Muốn tắt, bấm `Ctrl + C` trong terminal. Nếu đã chạy cách A, tắt Docker bằng `docker compose down`.

## 4. Chơi thử

1. Bấm **Đăng ký** để tạo tài khoản. Tên đăng nhập gồm 3-20 ký tự: chữ, số hoặc `_`. Mật khẩu từ 6 ký tự.
2. Vào **Sảnh**, chọn một trò chơi rồi bấm **Tạo phòng**. Bạn cũng có thể bấm **Chơi nhanh** để vào một phòng đang mở.
3. Gửi **mã phòng** (5 ký tự) hoặc liên kết mời cho bạn bè. Họ bấm **Vào bằng mã** và nhập mã đó.
4. Mọi người bấm **Tôi sẵn sàng!**, sau đó chủ phòng bấm **Bắt đầu**.

**Tự chơi với chính mình:** mở hai trình duyệt khác nhau (ví dụ Chrome và Edge), hoặc một cửa sổ thường và một cửa sổ ẩn danh. Mỗi cửa sổ đăng nhập một tài khoản riêng.

Số người chơi cần có:

| Trò chơi     | Người chơi |
| ------------ | ---------- |
| Color Clash  | 2-6        |
| Fuse Frenzy  | 2-5        |
| Mask & Bluff | 3-6        |
| Lucky Dig    | 2-5        |
| Night Thief  | 4-8        |
| Punchline    | 3-10       |
| Hell's Drink | 2-5        |

Luật chi tiết của từng trò nằm trong mục **Trò chơi** → **Luật** ngay trong game.

**Gói mở rộng:** Fuse Frenzy có 7 gói mở rộng, Color Clash và Lucky Dig có 3 gói, Mask & Bluff và Night Thief có 2 gói (Punchline không có gói, thay vào đó chủ phòng chọn chủ đề câu hỏi; Hell's Drink có 10 vai trò, 12 sự kiện vòng và chế độ Đấu đội), mỗi gói thêm lá bài mới. Khi tạo phòng, chủ phòng bật chúng trong phần luật bàn (các ô "Mở rộng: ...").

| Trò chơi     | Gói mở rộng                                                                                                                                                                                                                                                                                                                                           |
| ------------ | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Color Clash  | Bão Tố (Vọng Âm, Bùng Nổ), Hoán Đổi (Lăng Kính Hoán Đổi, Lăng Kính Xoay Vòng), Hỗn Loạn (Xả Màu, Lăng Kính +2, Lăng Kính Vòng Quay)                                                                                                                                                                                                                   |
| Fuse Frenzy  | Thùng Thuốc Súng (Khoai Ném Trúng, Đảo Đầu Đuôi), Hộp Đồ Nghề (Móc Túi, Máy Dò), Chập Mạch (Dừng Hẳn, Quay Đầu, Đèn Pha), Phá Hoại (Mất Điện, Vung Vãi, Đèn Rọi, Gom Bom), Bãi Phế Liệu (Nối Lại, Lượm Lặt, Tái Chế, Đồ Bỏ, Lõi Bất Ổn), Đếm Ngược (Bom Hẹn Giờ, Kìm Cắt Dây, Bắt Chước, Kẹt Máy), Liều Mạng (Áo Chống Nổ, Bịt Mắt, Dồn Dập, Tăng Ca) |
| Mask & Bluff | Vũ Hội (Mèo, Kịch Câm), Tiệm Mặt Nạ (Vương Miện, Mạng Che)                                                                                                                                                                                                                                                                                            |
| Lucky Dig    | Mạch Sâu (Động Đất, Gương), Bùa May Mắn (Cỏ Bốn Lá, Bùa Hộ Mệnh), Tranh Mỏ (Móc Kéo, Rương Báu, Chìa Khóa)                                                                                                                                                                                                                                            |
| Night Thief  | Canh Đêm (Người Gác Đêm), Mánh Khóe (Bom Khói, Giả Dạng)                                                                                                                                                                                                                                                                                              |

**Thư viện lá bài:** bấm **Thư viện lá bài** trên thanh trên cùng để xem mọi lá bài của từng trò, cả bộ cơ bản lẫn gói mở rộng. Rê chuột (hoặc dùng phím Tab) vào một lá để đọc chức năng của nó. Trong ván chơi, rê chuột vào lá bài trên bàn cũng hiện chức năng.

### Chơi trên điện thoại

- Nên **xoay ngang** điện thoại: bàn chơi to hơn, thanh trên cùng tự ẩn, còn Trò chuyện / Nhật ký ván / Người chơi gom vào một khung có các thẻ để chuyển qua lại. Khi cầm dọc, phòng chơi sẽ nhắc bạn xoay ngang.
- Bấm **Toàn màn hình** (chỉ hiện trên máy cảm ứng) để ẩn thanh địa chỉ và khóa màn hình ở chiều ngang.
- Trên điện thoại, cứ dùng các nút ở khung điều khiển bên dưới bàn để chọn người, khỏi phải chạm đúng vào chỗ ngồi.

### Chơi cùng máy khác trong mạng LAN (tùy chọn)

1. Tìm địa chỉ IP của máy đang chạy game, ví dụ `192.168.1.10`.
2. Trong `.env`, thêm địa chỉ đó vào `CLIENT_ORIGIN`:
   ```
   CLIENT_ORIGIN=http://localhost:5173,http://192.168.1.10:5173
   ```
3. Chạy máy chủ và giao diện, cho phép truy cập từ mạng:
   ```bash
   npm run dev -w @pixel/server
   npm run dev -w @pixel/client -- --host    # chạy ở terminal thứ hai
   ```
4. Các máy khác mở `http://192.168.1.10:5173`. Có thể cần cho phép cổng 5173 qua tường lửa.

## 5. Đổi ngôn ngữ (Tiếng Việt / English)

Có hai cách:

- Bấm nút **VI** / **EN** ở góc trên bên phải, cạnh tên của bạn.
- Vào **Cài đặt** → **Ngôn ngữ** rồi chọn **Tiếng Việt** hoặc **English**.

Ngôn ngữ được lưu trên trình duyệt đó. Lần đầu mở game, nếu trình duyệt đang dùng tiếng Việt thì game tự chọn tiếng Việt. Có thể đổi ngôn ngữ ngay trong lúc đang chơi, bàn chơi sẽ được vẽ lại.

Mỗi người chơi chọn ngôn ngữ riêng, nên một bàn có thể vừa có người chơi bằng tiếng Việt vừa có người chơi bằng tiếng Anh.

Vài điều cần biết:

- Tên 6 trò chơi (Color Clash, Fuse Frenzy...) giữ nguyên tiếng Anh vì đó là tên riêng.
- Chữ in trên mặt lá bài Fuse Frenzy, Mask & Bluff, Lucky Dig và Night Thief là tiếng Việt **không dấu** (ví dụ `KHOAI NONG`, `GAU`), vì phông chữ pixel trên lá bài quá nhỏ để có dấu. Tên đầy đủ có dấu vẫn hiện ở thanh điều khiển và nhật ký ván.
- Tên người chơi và tin nhắn trò chuyện được giữ nguyên như người gõ.

## 6. Các lệnh hay dùng

| Lệnh                 | Tác dụng                                     |
| -------------------- | -------------------------------------------- |
| `npm run dev`        | Chạy máy chủ + giao diện ở chế độ phát triển |
| `npm run build`      | Đóng gói bản chạy thật                       |
| `npm test`           | Chạy kiểm thử máy chủ và luật chơi           |
| `npm run test:e2e`   | Kiểm thử trên trình duyệt thật (Playwright)  |
| `npm run typecheck`  | Kiểm tra kiểu TypeScript                     |
| `npm run lint`       | Kiểm tra mã bằng ESLint                      |
| `npm run db:up`      | Bật PostgreSQL + Redis bằng Docker           |
| `npm run db:migrate` | Áp dụng thay đổi cấu trúc cơ sở dữ liệu      |

Lần đầu chạy `npm run test:e2e`, cần cài trình duyệt cho Playwright: `npx playwright install chromium`.

## 7. Đưa lên máy chủ thật

**Cách dễ nhất: Render** (có gói miễn phí, không cần tự quản lý máy chủ). Làm theo [DEPLOY_RENDER.md](DEPLOY_RENDER.md): đẩy code lên GitHub, tạo Blueprint trên Render, gửi link cho bạn bè.

**Tự quản lý máy chủ Linux:** bản chạy thật dùng Docker Compose. Caddy tự lấy chứng chỉ HTTPS:

```bash
cp .env.production.example .env.production
# sửa DOMAIN, POSTGRES_PASSWORD, JWT_SECRET trong .env.production
docker compose -f docker-compose.prod.yml --env-file .env.production up -d --build
```

Chi tiết xem [DEPLOYMENT.md](DEPLOYMENT.md).

## 8. Xử lý sự cố

| Hiện tượng                                                  | Cách xử lý                                                                                                                                                                                                                               |
| ----------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Đăng nhập/đăng ký báo **Request failed (502)**              | Giao diện (5173) đang chạy nhưng máy chủ game (3001) thì không. Chạy `npm run dev` (bật cả hai), hoặc chỉ `npm run dev -w @pixel/server` nếu giao diện đã chạy sẵn. Với `STORE=prisma` cần bật cơ sở dữ liệu trước bằng `npm run db:up`. |
| `Port 5173 is in use` hoặc giao diện chạy ở cổng khác       | Một tiến trình Vite cũ còn chạy. Tắt nó: Windows dùng `netstat -ano \| findstr :5173` rồi `taskkill /PID <số> /F`, macOS/Linux dùng `lsof -i :5173` rồi `kill <số>`.                                                                     |
| `EADDRINUSE :3001`                                          | Máy chủ game cũ còn chạy. Tắt theo cách trên với cổng 3001.                                                                                                                                                                              |
| Lỗi kết nối cơ sở dữ liệu (`P1001`, `Can't reach database`) | Docker chưa bật hoặc chưa chạy `npm run db:up`. Hoặc chuyển sang `STORE=memory`.                                                                                                                                                         |
| Góc trên báo **Ngoại tuyến** / **Đang kết nối lại...**      | Máy chủ game (cổng 3001) chưa chạy hoặc vừa khởi động lại. Kiểm tra terminal của `npm run dev`.                                                                                                                                          |
| Đăng nhập xong bị đăng xuất sau khi khởi động lại máy chủ   | Bình thường khi dùng `STORE=memory`, vì tài khoản bị xóa cùng bộ nhớ. Hãy đăng ký lại.                                                                                                                                                   |
| Không vào được phòng của bạn bè                             | Kiểm tra mã phòng. Phòng đầy hoặc ván đã bắt đầu thì không vào được.                                                                                                                                                                     |
| `npm install` báo lỗi phiên bản Node                        | Cài Node 22 trở lên.                                                                                                                                                                                                                     |
