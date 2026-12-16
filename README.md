<div align="center">

# DriveLux — Self-Drive Car Rental Marketplace

**Nền tảng Thương mại Điện tử Thuê xe Tự lái Full-Stack**  
*Kiến trúc Zero-Dependency với Node.js 22 (`node:http`, `node:sqlite`), Vanilla ES Modules & SQLite WebAssembly*

[![Live Demo](https://img.shields.io/badge/Live_Demo-drivelux.ap.vn-0ea5e9?style=for-the-badge&logo=googlechrome&logoColor=white)](https://drivelux.ap.vn/)
[![CI](https://img.shields.io/github/actions/workflow/status/Menero-hub/DriveLux/ci.yml?branch=main&style=for-the-badge&logo=githubactions&label=CI%20Tests)](https://github.com/Menero-hub/DriveLux/actions/workflows/ci.yml)
[![Deploy](https://img.shields.io/github/actions/workflow/status/Menero-hub/DriveLux/deploy-pages.yml?branch=main&style=for-the-badge&logo=cloudflarepages&label=GitHub%20Pages)](https://github.com/Menero-hub/DriveLux/actions/workflows/deploy-pages.yml)
[![Node.js](https://img.shields.io/badge/Node.js-%3E%3D22.13-339933?style=for-the-badge&logo=nodedotjs&logoColor=white)](https://nodejs.org/)
[![SQLite](https://img.shields.io/badge/SQLite-WAL_%2B_Triggers-003B57?style=for-the-badge&logo=sqlite&logoColor=white)](https://www.sqlite.org/)
[![License: MIT](https://img.shields.io/badge/License-MIT-f59e0b?style=for-the-badge)](./LICENSE)

<br />

<img src="frontend/picture/branding/hero.webp" alt="DriveLux Marketplace Hero Preview" width="100%" />

</div>

---

## 1. Tổng quan Dự án (Overview)

**DriveLux** là dự án cá nhân Full-Stack xây dựng nền tảng kết nối **Người thuê xe (Renter)**, **Chủ xe (Car Owner)** và **Quản trị viên (Administrator)** cho dịch vụ thuê xe tự lái cao cấp tại Việt Nam (Hà Nội, TP. Hồ Chí Minh, Đà Nẵng).

Thay vì phụ thuộc vào các framework nặng nề, toàn bộ hệ thống được thiết kế và cài đặt **100% Zero-Dependency** dựa trên chuẩn Web hiện đại và các module lõi của **Node.js 22+**, nhằm thể hiện sâu năng lực thiết kế kiến trúc hệ thống, cơ sở dữ liệu quan hệ, bảo mật phiên đăng nhập, xử lý bất đồng bộ và kiểm thử tự động.

### Trải nghiệm Trực tuyến (Live Interactive Demo)

- **URL chính thức:** [**https://drivelux.ap.vn/**](https://drivelux.ap.vn/) *(Mirror GitHub Pages: [menero-hub.github.io/DriveLux](https://menero-hub.github.io/DriveLux/))*
- Bản Live Demo trên GitHub Pages vận hành **trực tiếp toàn bộ tầng REST API và cơ sở dữ liệu SQLite thật ngay trên trình duyệt thông qua WebAssembly (`sql.js`) + IndexedDB** — tải trang tức thì (`0ms cold start`), đầy đủ dữ liệu 8 mẫu xe, cho phép đăng ký tài khoản mới, đặt xe, thanh toán VietQR, chat hỗ trợ và duyệt đơn quản trị.

| Vai trò thử nghiệm | Tài khoản đăng nhập | Mật khẩu | Quyền hạn |
| :--- | :--- | :--- | :--- |
| **Administrator** | `admin@drivelux.local` | `Admin@123456` | Duyệt hồ sơ & xe, đối soát thanh toán, biên bản bàn giao, hộp thư CSKH, cấu hình phí |
| **Renter / Car Owner** | *Tự đăng ký ngay trên giao diện* | *(>= 10 ký tự chữ & số)* | Đặt xe, giao nhận sân bay, lưu xe yêu thích, đăng ký trở thành Chủ xe trên cùng tài khoản |

---

## 2. Điểm nhấn Kỹ thuật (Key Engineering Highlights)

- **Zero-Dependency Full-Stack Core:** Tự xây dựng HTTP Server, Router, Static Asset Server chống Path Traversal, Template Loader và SPA Router thuần `node:http` + ES Modules mà không dùng thư viện npm bên ngoài (`0 dependencies` trong `package.json`).
- **Dual-Runtime Architecture (Node.js Server & In-Browser SQLite WASM):**
  - *Server Runtime:* Chạy trực tiếp trên `node:sqlite` (`DatabaseSync`, chế độ `WAL` + `FOREIGN KEYS`).
  - *Edge/Pages Runtime:* Pipeline [`scripts/build-pages.mjs`](./scripts/build-pages.mjs) tự động đóng gói cùng một bộ Router API và 9 tệp SQL Schema/Triggers lên **SQLite WebAssembly (`sql.js`)** kèm lưu trữ bền vững trên `IndexedDB`, triển khai tự động qua GitHub Actions.
- **Toàn vẹn Dữ liệu & Chống Trùng lịch cấp Database (SQLite Triggers):** Sử dụng `BEFORE INSERT / UPDATE` triggers trong [`08-availability-triggers.sql`](./backend/database/schema/08-availability-triggers.sql) kết hợp giao dịch `BEGIN IMMEDIATE` để chặn tuyệt đối tình trạng đặt trùng lịch thuê (bao gồm cả khoảng đệm dọn xe `bookingBufferHours` 2 giờ) ngay ở tầng lưu trữ.
- **Bảo mật Đa lớp (Defense-in-Depth Security):**
  - Mã hóa mật khẩu bằng thuật toán `scrypt` kèm salt ngẫu nhiên 16 bytes và so sánh chống tấn công thời gian (`timingSafeEqual`).
  - Phiên đăng nhập lưu dưới dạng băm `SHA-256` trong bảng `sessions`, cấp cookie `HttpOnly; SameSite=Lax`.
  - Kiểm tra chéo header `Origin` / `Host` chống CSRF cho mọi truy vấn thay đổi dữ liệu, cùng chính sách `Content-Security-Policy` (CSP), `X-Frame-Options: DENY` và `X-Content-Type-Options: nosniff`.
  - Phân quyền RBAC chặt chẽ ở phía máy chủ; hỗ trợ chuyển đổi linh hoạt hai chế độ `RENTER` ↔ `OWNER` trên từng phiên đăng nhập mà không làm lộ quyền.
  - **Xác minh đăng ký bằng mã OTP 6 số qua Gmail thật:** Tài khoản chỉ được khởi tạo sau khi người dùng xác nhận đúng mã OTP 6 chữ số gửi trực tiếp tới hộp thư Gmail/email (giới hạn thời hạn 10 phút, chống spam gửi lại 60 giây, hủy phiên chờ sau 5 lần nhập sai), kết hợp nút giữ-để-xem mật khẩu an toàn trên mọi biểu mẫu xác thực.
- **Nghiệp vụ Đặt xe & Thanh toán Thực tế:**
  - **Snapshot giá bất biến:** Phí thuê ngày, phí dịch vụ, bảo hiểm, tiền cọc và phí giao xe sân bay theo từng nhà ga (Nội Bài, Tân Sơn Nhất, Đà Nẵng) được chụp cố định vào đơn thuê tại thời điểm đặt, không bị sai lệch khi chủ xe đổi biểu phí sau đó.
  - **Ma trận thanh toán 4 lựa chọn:** Kết hợp *Trước khi nhận xe / Khi nhận xe* × *Tiền mặt / Chuyển khoản VietQR*, kèm đối soát số tiền chính xác từ Chủ xe/Admin và quy đổi tham khảo sang **10 ngoại tệ** theo tỷ giá thực (`ExchangeRate-API` có bộ nhớ đệm & kiểm soát dữ liệu cũ).
  - **Biên bản bàn giao 2 chiều:** Ghi nhận ODO, mức nhiên liệu/pin, đối chiếu GPLX và chữ ký xác nhận của cả Chủ xe lẫn Người thuê trước khi kích hoạt/hoàn tất chuyến.
- **Đa ngôn ngữ (6-Locale Client-Side i18n):** Hỗ trợ chuyển đổi tức thì giữa **Tiếng Việt, English, 简体中文, 日本語, 한국어, Français** không cần tải lại trang và không phụ thuộc API dịch bên ngoài.
- **Kiểm thử Tự động Toàn diện (CI/CD):** Trình kiểm tra tĩnh [`scripts/check.mjs`](./scripts/check.mjs) rà soát cú pháp & liên kết import của hơn 150 module JS/MJS, 41 HTML templates, 38 tệp CSS cùng **59 bài kiểm thử tích hợp & đơn vị** (`node:test`) chạy tự động trên GitHub Actions mỗi lần push code.

---

## 3. Kiến trúc Hệ thống & Vòng đời Đơn thuê (Architecture)

### Sơ đồ Kiến trúc Tổng thể

```mermaid
flowchart LR
    subgraph Client["Frontend SPA (Vanilla ES Modules)"]
        UI["41 Modular HTML Templates\n+ 38 Responsive CSS Modules"]
        Router["History API Router\n+ 6-Locale i18n Engine"]
        API_Client["Fetch API Client\n(frontend/js/core/api.js)"]
    end

    subgraph Runtime["Dual Execution Runtime"]
        NodeSrv["Node.js 22 HTTP Server\n(node:http + Security Headers)"]
        WasmBridge["GitHub Pages Runtime\n(In-Browser Fetch Interceptor)"]
    end

    subgraph Core["Shared Backend Domain Modules"]
        Auth["Auth & RBAC Sessions\n(scrypt + SHA-256)"]
        Vehicles["Vehicles, Galleries\n& Airport Delivery"]
        Bookings["Booking Lifecycle,\nPricing & Handover"]
        Payments["VietQR Checkout &\n10-Currency Converter"]
        Support["FAQ Bot & Live\nAdmin Support Chat"]
    end

    subgraph Storage["Relational SQLite Engine"]
        NativeDB[("node:sqlite (WAL)\ndata/drivelux.sqlite")]
        WasmDB[("sql.js WebAssembly\n+ IndexedDB Snapshot")]
    end

    UI --> Router --> API_Client
    API_Client -->|Local / Docker| NodeSrv
    API_Client -->|GitHub Pages| WasmBridge
    NodeSrv --> Core
    WasmBridge --> Core
    Core --> NativeDB
    Core --> WasmDB
```

### Máy trạng thái Đơn thuê xe (Booking State Machine)

```mermaid
stateDiagram-v2
    [*] --> PENDING_OWNER: Người thuê gửi yêu cầu đặt xe
    PENDING_OWNER --> PENDING_PAYMENT: Chủ xe chấp nhận / Chọn trả trước
    PENDING_OWNER --> CONFIRMED: Chủ xe chấp nhận + Chọn trả khi nhận xe
    PENDING_OWNER --> CANCELLED: Chủ xe từ chối / Hết hạn duyệt
    PENDING_PAYMENT --> CONFIRMED: Chủ xe hoặc Admin xác nhận đã thu đủ VND
    PENDING_PAYMENT --> CANCELLED: Quá hạn thanh toán / Khách hủy chuyến
    CONFIRMED --> ACTIVE: Hai bên ký Biên bản nhận xe & kiểm tra GPLX
    CONFIRMED --> CANCELLED: Hủy chuyến trước giờ nhận
    ACTIVE --> RETURN_PENDING: Khởi tạo Biên bản trả xe
    ACTIVE --> DISPUTED: Báo cáo sự cố / tranh chấp
    RETURN_PENDING --> COMPLETED: Hai bên ký hoàn tất trả xe -> Mở đánh giá 5 sao
    DISPUTED --> COMPLETED: Admin xử lý & đóng tranh chấp
```

---

## 4. Cấu trúc Thư mục (Project Structure)

```text
DriveLux/
├── backend/
│   ├── config/             # Cấu hình runtime, cổng mạng và đường dẫn lưu trữ
│   ├── database/
│   │   ├── schema/         # 9 tệp SQL định nghĩa bảng, chỉ mục & availability triggers
│   │   ├── migrations/     # Nâng cấp schema tự động, an toàn dữ liệu lịch sử
│   │   └── seeds/          # Khởi tạo quản trị viên, thông số vận hành & 8 mẫu xe gốc
│   ├── http/               # Bộ định tuyến API, chuẩn hóa JSON response & phục vụ tệp tĩnh
│   ├── jobs/               # Tác vụ nền tự động giải phóng đơn quá hạn duyệt / thanh toán
│   ├── modules/            # 11 phân hệ nghiệp vụ: auth, accounts, vehicles, airports,
│   │                       # bookings, payments, currency, owner, favorites, support, admin
│   ├── security/           # Băm và xác thực mật khẩu bằng scrypt + timingSafeEqual
│   └── server.mjs          # Điểm vào HTTP Server, CSP headers và bảo vệ CSRF Origin
├── frontend/
│   ├── html/               # Shell SPA + 41 HTML component/page templates tách biệt
│   ├── css/                # Hệ thống Design Tokens, Layout, Components & Responsive CSS
│   ├── js/                 # Core Router, State, Events, 6 bộ từ điển i18n & QR Generator
│   └── picture/            # Bộ ảnh WebP của 8 mẫu xe, cờ quốc gia & mã VietQR
├── scripts/
│   ├── check.mjs           # Công cụ kiểm tra tĩnh cú pháp JS, import graph, HTML & CSS
│   └── build-pages.mjs     # Trình biên dịch bản SQLite-WASM tự hành cho GitHub Pages
├── tests/
│   ├── backend/            # 59 bài kiểm thử tích hợp API, RBAC, SQLite Triggers & i18n
│   └── e2e/                # Kịch bản kiểm thử trình duyệt với Playwright (tùy chọn)
├── .github/workflows/      # Pipeline CI kiểm thử tự động & CD triển khai GitHub Pages
├── Dockerfile              # Đóng gói container Node.js 22 Alpine sẵn sàng cho Cloud
└── package.json
```

---

## 5. Nhóm API Chính (RESTful API Overview)

| Phân hệ | Endpoint tiêu biểu | Mô tả chức năng |
| :--- | :--- | :--- |
| **System** | `GET /api/health`, `GET /api/meta` | Kiểm tra trạng thái dịch vụ, danh mục thành phố, phân khúc xe & cấu hình |
| **Auth & Account** | `POST /api/auth/register`, `/register/verify`, `/login`, `/switch-role` | Đăng ký kèm xác minh OTP 6 số qua Gmail thật, phiên cookie `HttpOnly`, đổi chế độ `RENTER` ↔ `OWNER` |
| **Vehicles** | `GET /api/cars`, `GET /api/cars/:id`, `POST /api/cars/:id/quote` | Lọc xe đa tiêu chí, xem thư viện ảnh & tính báo giá chi tiết theo thời gian/điểm giao |
| **Airports** | `GET /api/airports`, `POST /api/owner/cars/:id/airports` | Tra cứu xe giao tại sân bay theo nhà ga & cấu hình biểu phí dành cho chủ xe |
| **Bookings** | `GET /api/me/bookings`, `POST /api/bookings`, `/:id/owner-decision`, `/:id/inspection` | Đặt xe, chủ xe duyệt đơn, ký biên bản giao/nhận xe 2 chiều, đặt lại chuyến & đánh giá |
| **Payments** | `POST /api/bookings/:id/payment-choice`, `/confirm-receipt`, `GET /api/admin/payment-settings` | Chọn phương thức thanh toán, đối soát thu tiền VietQR & quy đổi tham khảo 10 ngoại tệ |
| **Owner & Admin** | `POST /api/owner/onboard`, `GET/POST /api/owner/cars`, `/api/admin/*` | Đăng ký chủ xe, đăng xe mới, thống kê doanh thu thực (tách tiền cọc), duyệt xe & nhật ký hệ thống |
| **Support Chat** | `GET/POST /api/support/messages`, `GET /api/admin/support` | Trợ lý tự động trả lời FAQ cho khách vãng lai & chat trực tuyến hai chiều với quản trị viên |

---

## 6. Hướng dẫn Cài đặt & Chạy Dự án (Quick Start)

### Yêu cầu môi trường
- **Node.js `>= 22.13.0`** (sử dụng module `node:sqlite` tích hợp sẵn — **không cần `npm install`**).

### Chạy trực tiếp trên máy cá nhân (Local Development)

```bash
# 1. Clone mã nguồn
git clone https://github.com/Menero-hub/DriveLux.git
cd DriveLux

# 2. (Tùy chọn) Tạo tệp cấu hình môi trường từ mẫu có sẵn
cp .env.example .env

# 3. Khởi chạy máy chủ Full-Stack tại http://localhost:3000
npm start
```

> Trên Windows có thể nhấp đúp trực tiếp vào tệp `CHAY_WEB_WINDOWS.bat`. Chế độ tự động tải lại khi sửa mã nguồn: `npm run dev`.

### Chạy bằng Docker

```bash
docker build -t drivelux .
docker run -d -p 3000:3000 -v drivelux_data:/app/data --name drivelux-app drivelux
```

### Kiểm tra Mã nguồn & Chạy Bộ Kiểm thử (59 Tests)

```bash
# Kiểm tra tĩnh toàn bộ JS imports, HTML templates, CSS + chạy 59 bài test backend
npm run validate

# Biên dịch gói tĩnh + SQLite WebAssembly cho GitHub Pages (xuất ra thư mục _site/)
npm run build:pages
```

---

## 7. Tác giả (Author)

**Nguyễn Tiến Đạt** (`@Menero-hub`)
- **GitHub:** [https://github.com/Menero-hub](https://github.com/Menero-hub)
- **Email:** [nguyentiendatdz198@gmail.com](mailto:nguyentiendatdz198@gmail.com)
- **Live Demo:** [https://drivelux.ap.vn/](https://drivelux.ap.vn/)

---

## Giấy phép (License)

Dự án được phân phối dưới giấy phép [MIT License](./LICENSE).
