// Cấu hình Firebase cho GitHub Pages (Lưu Bút Thanh Xuân 12A1)
// Hãy thay các giá trị bên dưới bằng cấu hình từ Firebase Console -> Project Settings -> Your apps (Web)

export const FIREBASE_CONFIG = {
    apiKey: "AIzaSyAYWY-2jsrlR-Tb96zN5pD3DD7kCpoiNqY",
    authDomain: "luu-but-12a1-2f6c6.firebaseapp.com",
    projectId: "luu-but-12a1-2f6c6",
    storageBucket: "luu-but-12a1-2f6c6.firebasestorage.app",
    messagingSenderId: "194265906317",
    appId: "1:194265906317:web:28446e7b7b574a489e76c4",
    measurementId: "G-MJ0N5K3MTW",
};

// Danh sách email tài khoản Admin được phép thêm/sửa/xoá kỷ niệm
// Phải khớp với tài khoản đã tạo trong Firebase Authentication -> Users
// Và khớp với email trong file firestore.rules
export const ADMIN_EMAILS = [
    "killerqueen097865@gmail.com",
];

// Tuỳ chọn: Nếu dùng gói Firebase Spark (miễn phí, không gắn thẻ Visa),
// bạn có thể điền Cloudinary Unsigned Upload Preset để Admin tải ảnh & video trực tiếp từ máy tính.
// Nếu để trống, web sẽ thử tải lên Firebase Storage (yêu cầu gói Blaze) hoặc dùng chế độ dán link YouTube/URL.
export const CLOUDINARY_CONFIG = {
    cloudName: "h1lawgk5",
    uploadPreset: "luubut12a1",
};

export function isFirebaseConfigured() {
    return Boolean(
        FIREBASE_CONFIG.apiKey &&
        FIREBASE_CONFIG.apiKey !== "YOUR_API_KEY" &&
        FIREBASE_CONFIG.projectId &&
        FIREBASE_CONFIG.projectId !== "YOUR_PROJECT_ID"
    );
}
