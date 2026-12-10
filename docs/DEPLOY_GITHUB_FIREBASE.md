# Hướng Dẫn Host "Lưu Bút Thanh Xuân 12A1" lên GitHub Pages + Firebase (Miễn Phí 24/7)

Thư mục `docs/` là phiên bản web tĩnh chạy trực tiếp trên **GitHub Pages** và lưu dữ liệu trên **Firebase** — không cần bật máy tính của bạn làm máy chủ.

---

## Bước 1: Tạo Project trên Firebase (Miễn phí)
1. Truy cập [Firebase Console](https://console.firebase.google.com/) và bấm **Create a project** (đặt tên ví dụ `luu-but-12a1`).
2. Vào menu **Build → Authentication → Get started**:
   - Chọn **Sign-in method → Email/Password → Enable → Save**.
   - Chuyển sang tab **Users → Add user** để tạo tài khoản Admin (ví dụ: `admin12a1@gmail.com` và mật khẩu bạn tự đặt).
3. Vào menu **Build → Firestore Database → Create database**:
   - Chọn vị trí gần Việt Nam (ví dụ `asia-southeast1` Singapore).
   - Chọn **Start in production mode**.
   - Vào tab **Rules**, copy toàn bộ nội dung trong file `docs/firestore.rules` dán vào (nhớ thay đúng email Admin của bạn nếu khác `admin12a1@gmail.com`), rồi bấm **Publish**.
4. Lấy mã cấu hình Web:
   - Bấm biểu tượng bánh răng **Project Settings → Your apps → biểu tượng Web (`</>`) → Register app**.
   - Copy đoạn `firebaseConfig = { ... }` và dán vào file `docs/js/firebase-config.js` (cùng danh sách `ADMIN_EMAILS`).

---

## Bước 2: Tuỳ chọn tải file Video/Ảnh trực tiếp từ máy tính (Không cần thẻ Visa)
Gói Firebase Spark miễn phí hiện không cho bật Firebase Storage nếu chưa gắn thẻ thanh toán. Bạn có 2 cách:
- **Cách dễ nhất (0 đồng, không cần thẻ):** Đăng video lên YouTube ở chế độ *Không công khai (Unlisted)* rồi dùng mục **🔗 Link YouTube / URL** trong Admin.
- **Nếu muốn Admin chọn file Video/Ảnh trực tiếp từ máy tính (miễn phí, không cần thẻ):**
  1. Tạo tài khoản miễn phí tại [Cloudinary](https://cloudinary.com/).
  2. Vào **Settings → Upload → Upload presets → Add upload preset**:
     - Đặt **Signing Mode** = `Unsigned`.
     - Lưu lại **Preset name** và **Cloud name** (nằm ở Dashboard).
  3. Điền `cloudName` và `uploadPreset` vào `CLOUDINARY_CONFIG` trong `docs/js/firebase-config.js`.

---

## Bước 3: Đưa lên GitHub và bật GitHub Pages
1. Tạo 1 repository mới trên GitHub (ví dụ `WebHoiTrai`).
2. Đẩy toàn bộ mã nguồn dự án lên nhánh `main` của repository đó:
   ```powershell
   git init
   git add .
   git commit -m "Deploy Lưu Bút Thanh Xuân 12A1 lên GitHub Pages"
   git branch -M main
   git remote add origin https://github.com/<ten-github-cua-ban>/<ten-repo>.git
   git push -u origin main
   ```
3. Trên GitHub, vào **Settings → Pages**:
   - Mục **Source**: chọn `Deploy from a branch`.
   - Mục **Branch**: chọn `main` và thư mục `/docs` → bấm **Save**.
4. Đợi khoảng 1–2 phút, GitHub sẽ cấp đường dẫn công khai dạng:
   `https://<ten-github-cua-ban>.github.io/<ten-repo>/`

> **Lưu ý quan trọng:** Sau khi có tên miền `.github.io`, hãy vào **Firebase Console → Authentication → Settings → Authorized domains → Add domain** và thêm `<ten-github-cua-ban>.github.io` để Admin đăng nhập được trên web!
