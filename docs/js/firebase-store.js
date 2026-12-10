import {
    ADMIN_EMAILS,
    CLOUDINARY_CONFIG,
    FIREBASE_CONFIG,
    isFirebaseConfigured,
} from "./firebase-config.js";
import { parseYouTubeUrl } from "./common.js";

const DEFAULT_ALBUMS = [
    { name: "Hội Trại 26/3", description: "Những khoảnh khắc rực lửa trại và trò chơi lớn", sort_order: 1 },
    { name: "Kỷ Yếu Thanh Xuân", description: "Áo dài, đồng phục và những bức ảnh để đời", sort_order: 2 },
    { name: "Dã Ngoại & Picnic", description: "Những chuyến đi cùng nhau không thể nào quên", sort_order: 3 },
    { name: "Văn Nghệ & Sự Kiện", description: "Sân khấu 20/11, khai giảng và bế giảng", sort_order: 4 },
    { name: "Góc Lớp Học", description: "Khoảnh khắc đời thường bên bảng đen phấn trắng", sort_order: 5 },
];

function makeSvgPoster(title, subtitle, c1, c2, badge) {
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="1200" height="750" viewBox="0 0 1200 750">
        <defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stop-color="${c1}"/><stop offset="100%" stop-color="${c2}"/>
        </linearGradient></defs>
        <rect width="1200" height="750" fill="url(#g)"/>
        <circle cx="960" cy="170" r="110" fill="rgba(255,245,220,0.35)"/>
        <rect x="60" y="60" width="1080" height="630" fill="none" stroke="rgba(255,255,255,0.65)" stroke-width="4" rx="20"/>
        <rect x="110" y="120" width="220" height="46" rx="23" fill="rgba(31,36,43,0.85)"/>
        <text x="220" y="150" text-anchor="middle" fill="#fff" font-family="sans-serif" font-size="20" font-weight="700">${badge}</text>
        <text x="110" y="340" fill="#fff" font-family="Georgia,serif" font-size="52" font-weight="700">${title}</text>
        <text x="110" y="405" fill="rgba(255,250,240,0.92)" font-family="sans-serif" font-size="26">${subtitle}</text>
    </svg>`;
    return `data:image/svg+xml;charset=UTF-8,${encodeURIComponent(svg)}`;
}

// ---------- Firebase SDK Lazy Loader ----------

let fbPromise = null;

async function getFirebase() {
    if (!fbPromise) {
        fbPromise = (async () => {
            const [appMod, authMod, fsMod, stMod] = await Promise.all([
                import("https://www.gstatic.com/firebasejs/11.0.2/firebase-app.js"),
                import("https://www.gstatic.com/firebasejs/11.0.2/firebase-auth.js"),
                import("https://www.gstatic.com/firebasejs/11.0.2/firebase-firestore.js"),
                import("https://www.gstatic.com/firebasejs/11.0.2/firebase-storage.js"),
            ]);
            const fbApp = appMod.initializeApp(FIREBASE_CONFIG);
            const auth = authMod.getAuth(fbApp);
            const db = fsMod.getFirestore(fbApp);
            const storage = stMod.getStorage(fbApp);
            return { fbApp, auth, db, storage, authMod, fsMod, stMod };
        })();
    }
    return fbPromise;
}

function isEmailAllowedAsAdmin(email) {
    if (!email) return false;
    if (!ADMIN_EMAILS || ADMIN_EMAILS.length === 0) return true;
    return ADMIN_EMAILS.map((e) => e.trim().toLowerCase()).includes(email.trim().toLowerCase());
}

// ---------- Upload Helpers (Cloudinary OR Firebase Storage) ----------

function uploadToCloudinary(file, onProgress) {
    return new Promise((resolve, reject) => {
        const { cloudName, uploadPreset } = CLOUDINARY_CONFIG;
        const url = `https://api.cloudinary.com/v1_1/${encodeURIComponent(cloudName)}/auto/upload`;
        const fd = new FormData();
        fd.append("file", file);
        fd.append("upload_preset", uploadPreset);

        const xhr = new XMLHttpRequest();
        xhr.upload.addEventListener("progress", (e) => {
            if (e.lengthComputable && onProgress) {
                onProgress(Math.round((e.loaded / e.total) * 100));
            }
        });
        xhr.addEventListener("load", () => {
            try {
                const res = JSON.parse(xhr.responseText || "{}");
                if (xhr.status >= 200 && xhr.status < 300 && res.secure_url) {
                    const isVideo = res.resource_type === "video";
                    let thumbUrl = res.secure_url;
                    if (isVideo && res.public_id) {
                        thumbUrl = `https://res.cloudinary.com/${encodeURIComponent(cloudName)}/video/upload/so_1,w_800,c_limit/${res.public_id}.jpg`;
                    }
                    resolve({
                        mediaUrl: res.secure_url,
                        thumbnailUrl: isVideo ? thumbUrl : res.secure_url,
                        mediaType: isVideo ? "video" : "image",
                        durationSeconds: res.duration ? Math.round(res.duration) : null,
                    });
                } else {
                    reject(new Error(res.error?.message || "Upload lên Cloudinary thất bại."));
                }
            } catch {
                reject(new Error("Phản hồi Cloudinary không hợp lệ."));
            }
        });
        xhr.addEventListener("error", () => reject(new Error("Lỗi mạng khi upload lên Cloudinary.")));
        xhr.open("POST", url);
        xhr.send(fd);
    });
}

async function uploadToFirebaseStorage(file, onProgress) {
    const { storage, stMod } = await getFirebase();
    const isVideo = file.type.startsWith("video/");
    const folder = isVideo ? "videos" : "images";
    const safeName = file.name.replace(/[^a-zA-Z0-9._-]/g, "_");
    const path = `memories/${folder}/${Date.now()}_${safeName}`;
    const storageRef = stMod.ref(storage, path);

    return new Promise((resolve, reject) => {
        const task = stMod.uploadBytesResumable(storageRef, file);
        task.on(
            "state_changed",
            (snap) => {
                if (onProgress && snap.totalBytes > 0) {
                    onProgress(Math.round((snap.bytesTransferred / snap.totalBytes) * 100));
                }
            },
            (err) => {
                if (err?.code === "storage/unauthorized" || err?.code === "storage/unknown") {
                    reject(
                        new Error(
                            "Không thể upload lên Firebase Storage (gói Spark miễn phí chưa bật Storage hoặc Rules chưa cho phép). Bạn có thể điền Cloudinary vào firebase-config.js hoặc dùng chế độ dán link YouTube / URL!"
                        )
                    );
                } else {
                    reject(new Error(err.message || "Lỗi upload Firebase Storage."));
                }
            },
            async () => {
                const downloadUrl = await stMod.getDownloadURL(task.snapshot.ref);
                resolve({
                    mediaUrl: downloadUrl,
                    thumbnailUrl: isVideo ? "" : downloadUrl,
                    mediaType: isVideo ? "video" : "image",
                    durationSeconds: null,
                    storagePath: path,
                });
            }
        );
    });
}

// ---------- Demo Mode Fallback (LocalStorage when Firebase not configured yet) ----------

const DEMO_KEYS = {
    albums: "demo_12a1_albums",
    memories: "demo_12a1_memories",
    comments: "demo_12a1_comments",
    auth: "demo_12a1_admin_email",
};

function ensureDemoSeed() {
    if (!localStorage.getItem(DEMO_KEYS.albums)) {
        const albums = DEFAULT_ALBUMS.map((a, idx) => ({
            id: `alb_${idx + 1}`,
            ...a,
        }));
        localStorage.setItem(DEMO_KEYS.albums, JSON.stringify(albums));
    }

    if (!localStorage.getItem(DEMO_KEYS.memories)) {
        const now = new Date().toISOString();
        const memories = [
            {
                id: "mem_1",
                title: "Đêm lửa trại Hội Trại 26/3 (Mẫu)",
                description: "Cả lớp 12A1 nắm tay quanh ánh lửa trại. (Đây là dữ liệu xem thử trước khi bạn kết nối Firebase).",
                media_type: "image",
                source_type: "external_url",
                media_url: makeSvgPoster("Đêm Lửa Trại 12A1", "Hội Trại 26/3 · Thanh Xuân Rực Rỡ", "#f4b47a", "#d96b43", "HỘI TRẠI 26/3"),
                thumbnail_url: makeSvgPoster("Đêm Lửa Trại 12A1", "Hội Trại 26/3 · Thanh Xuân Rực Rỡ", "#f4b47a", "#d96b43", "HỘI TRẠI 26/3"),
                album_id: "alb_1",
                memory_date: "2025-03-26",
                duration_seconds: null,
                is_featured: true,
                likes: 28,
                views: 14,
                created_at: now,
            },
            {
                id: "mem_2",
                title: "Chiều nắng sân trường mùa phượng nở (Mẫu)",
                description: "Khoảnh khắc chụp ảnh kỷ yếu sân trường 12A1.",
                media_type: "image",
                source_type: "external_url",
                media_url: makeSvgPoster("Kỷ Yếu Sân Trường", "Lớp 12A1 · Áo dài & Nắng hè", "#89c4e1", "#487eb0", "KỶ YẾU 12A1"),
                thumbnail_url: makeSvgPoster("Kỷ Yếu Sân Trường", "Lớp 12A1 · Áo dài & Nắng hè", "#89c4e1", "#487eb0", "KỶ YẾU 12A1"),
                album_id: "alb_2",
                memory_date: "2025-05-18",
                duration_seconds: null,
                is_featured: true,
                likes: 22,
                views: 9,
                created_at: now,
            },
        ];
        localStorage.setItem(DEMO_KEYS.memories, JSON.stringify(memories));
    }

    if (!localStorage.getItem(DEMO_KEYS.comments)) {
        localStorage.setItem(
            DEMO_KEYS.comments,
            JSON.stringify([
                {
                    id: "cmt_1",
                    memory_id: "mem_1",
                    author_name: "Minh Anh - 12A1",
                    content: "Nhớ đêm lửa trại hôm đó quá cả lớp ơi!",
                    created_at: new Date().toISOString(),
                },
            ])
        );
    }
}

// ---------- Public Store API ----------

export const store = {
    isConfigured: isFirebaseConfigured(),

    onAuthChange(callback) {
        if (!this.isConfigured) {
            const email = localStorage.getItem(DEMO_KEYS.auth);
            callback(email ? { email, isAdmin: true } : null);
            return () => {};
        }

        let unsub = () => {};
        getFirebase().then(({ auth, authMod }) => {
            unsub = authMod.onAuthStateChanged(auth, (user) => {
                if (user && isEmailAllowedAsAdmin(user.email)) {
                    callback({ email: user.email, uid: user.uid, isAdmin: true });
                } else {
                    callback(null);
                }
            });
        });
        return () => unsub();
    },

    async loginAdmin(email, password) {
        if (!this.isConfigured) {
            if (email === "admin12a1@gmail.com" && password === "123456") {
                localStorage.setItem(DEMO_KEYS.auth, email);
                return { email, isAdmin: true };
            }
            throw new Error("Ở chế độ xem thử (chưa cấu hình Firebase), hãy dùng: admin12a1@gmail.com / 123456");
        }

        const { auth, authMod } = await getFirebase();
        const cred = await authMod.signInWithEmailAndPassword(auth, email.trim(), password);
        if (!isEmailAllowedAsAdmin(cred.user.email)) {
            await authMod.signOut(auth);
            throw new Error("Tài khoản này không nằm trong danh sách ADMIN_EMAILS.");
        }
        return { email: cred.user.email, uid: cred.user.uid, isAdmin: true };
    },

    async logoutAdmin() {
        if (!this.isConfigured) {
            localStorage.removeItem(DEMO_KEYS.auth);
            return;
        }
        const { auth, authMod } = await getFirebase();
        await authMod.signOut(auth);
    },

    async sendPasswordReset(email) {
        if (!this.isConfigured) {
            throw new Error("Tính năng gửi email đặt lại mật khẩu chỉ hoạt động khi đã kết nối Firebase.");
        }
        const { auth, authMod } = await getFirebase();
        await authMod.sendPasswordResetEmail(auth, email.trim());
    },

    async ensureDefaultAlbumsIfEmpty() {
        if (!this.isConfigured) return;
        const { db, fsMod } = await getFirebase();
        const snap = await fsMod.getDocs(fsMod.collection(db, "albums"));
        if (snap.empty) {
            for (const item of DEFAULT_ALBUMS) {
                await fsMod.addDoc(fsMod.collection(db, "albums"), {
                    ...item,
                    created_at: new Date().toISOString(),
                });
            }
        }
    },

    async getAlbums() {
        if (!this.isConfigured) {
            ensureDemoSeed();
            return JSON.parse(localStorage.getItem(DEMO_KEYS.albums) || "[]");
        }
        const { db, fsMod } = await getFirebase();
        const q = fsMod.query(fsMod.collection(db, "albums"), fsMod.orderBy("sort_order", "asc"));
        const snap = await fsMod.getDocs(q);
        return snap.docs.map((d) => ({ id: d.id, ...d.data() }));
    },

    async createAlbum({ name, description }) {
        if (!this.isConfigured) {
            ensureDemoSeed();
            const list = await this.getAlbums();
            const item = {
                id: `alb_${Date.now()}`,
                name,
                description: description || "",
                sort_order: list.length + 1,
            };
            list.push(item);
            localStorage.setItem(DEMO_KEYS.albums, JSON.stringify(list));
            return item;
        }
        const { db, fsMod } = await getFirebase();
        const existing = await this.getAlbums();
        const ref = await fsMod.addDoc(fsMod.collection(db, "albums"), {
            name,
            description: description || "",
            sort_order: existing.length + 1,
            created_at: new Date().toISOString(),
        });
        return { id: ref.id, name, description: description || "" };
    },

    async deleteAlbum(albumId) {
        if (!this.isConfigured) {
            const list = (await this.getAlbums()).filter((a) => a.id !== albumId);
            localStorage.setItem(DEMO_KEYS.albums, JSON.stringify(list));
            return;
        }
        const { db, fsMod } = await getFirebase();
        await fsMod.deleteDoc(fsMod.doc(db, "albums", albumId));
    },

    async getMemories() {
        if (!this.isConfigured) {
            ensureDemoSeed();
            return JSON.parse(localStorage.getItem(DEMO_KEYS.memories) || "[]");
        }
        const { db, fsMod } = await getFirebase();
        const snap = await fsMod.getDocs(fsMod.collection(db, "memories"));
        return snap.docs.map((d) => ({ id: d.id, ...d.data() }));
    },

    async createMemory({
        sourceMode,
        file,
        linkType,
        linkUrl,
        linkThumbUrl,
        title,
        description,
        albumId,
        memoryDate,
        isFeatured,
    }, onProgress) {
        let mediaType = "image";
        let sourceType = "external_url";
        let mediaUrl = "";
        let thumbnailUrl = "";
        let durationSeconds = null;
        let storagePath = "";

        if (sourceMode === "upload") {
            if (!file) throw new Error("Vui lòng chọn tệp video hoặc hình ảnh.");
            if (!this.isConfigured) {
                // Demo mode: use Object/Data URL for preview
                if (file.size > 2 * 1024 * 1024) {
                    throw new Error("Ở chế độ xem thử localStorage chỉ lưu được ảnh nhỏ < 2MB. Hãy cấu hình Firebase/Cloudinary hoặc dán link YouTube!");
                }
                mediaUrl = await new Promise((res) => {
                    const reader = new FileReader();
                    reader.onload = () => res(reader.result);
                    reader.readAsDataURL(file);
                });
                mediaType = file.type.startsWith("video/") ? "video" : "image";
                thumbnailUrl = mediaType === "image" ? mediaUrl : "";
                sourceType = "upload";
            } else if (CLOUDINARY_CONFIG.cloudName && CLOUDINARY_CONFIG.uploadPreset) {
                const up = await uploadToCloudinary(file, onProgress);
                mediaUrl = up.mediaUrl;
                thumbnailUrl = up.thumbnailUrl;
                mediaType = up.mediaType;
                durationSeconds = up.durationSeconds;
                sourceType = "upload";
            } else {
                const up = await uploadToFirebaseStorage(file, onProgress);
                mediaUrl = up.mediaUrl;
                thumbnailUrl = up.thumbnailUrl;
                mediaType = up.mediaType;
                durationSeconds = up.durationSeconds;
                storagePath = up.storagePath || "";
                sourceType = "upload";
            }
        } else {
            const rawUrl = (linkUrl || "").trim();
            if (!rawUrl.startsWith("http://") && !rawUrl.startsWith("https://")) {
                throw new Error("Đường dẫn phải bắt đầu bằng http:// hoặc https://");
            }
            const yt = parseYouTubeUrl(rawUrl);
            if (yt) {
                mediaType = "video";
                sourceType = "youtube";
                mediaUrl = yt.embedUrl;
                thumbnailUrl = (linkThumbUrl || "").trim() || yt.thumbnailUrl;
            } else {
                mediaType = linkType === "image" ? "image" : "video";
                sourceType = "external_url";
                mediaUrl = rawUrl;
                thumbnailUrl = (linkThumbUrl || "").trim() || (mediaType === "image" ? rawUrl : "");
            }
        }

        const record = {
            title: title.trim(),
            description: (description || "").trim(),
            media_type: mediaType,
            source_type: sourceType,
            media_url: mediaUrl,
            thumbnail_url: thumbnailUrl,
            storage_path: storagePath,
            album_id: albumId || "",
            memory_date: memoryDate || new Date().toISOString().slice(0, 10),
            duration_seconds: durationSeconds,
            is_featured: Boolean(isFeatured),
            likes: 0,
            views: 0,
            created_at: new Date().toISOString(),
        };

        if (!this.isConfigured) {
            const list = await this.getMemories();
            const created = { id: `mem_${Date.now()}`, ...record };
            list.unshift(created);
            localStorage.setItem(DEMO_KEYS.memories, JSON.stringify(list));
            return created;
        }

        const { db, fsMod } = await getFirebase();
        const ref = await fsMod.addDoc(fsMod.collection(db, "memories"), record);
        return { id: ref.id, ...record };
    },

    async updateMemory(memoryId, fields) {
        const clean = {
            title: (fields.title || "").trim(),
            description: (fields.description || "").trim(),
            album_id: fields.album_id || "",
            memory_date: fields.memory_date || "",
            is_featured: Boolean(fields.is_featured),
        };
        if (!clean.title) throw new Error("Tiêu đề không được để trống.");

        if (!this.isConfigured) {
            const list = await this.getMemories();
            const idx = list.findIndex((m) => m.id === memoryId);
            if (idx >= 0) {
                list[idx] = { ...list[idx], ...clean };
                localStorage.setItem(DEMO_KEYS.memories, JSON.stringify(list));
            }
            return;
        }

        const { db, fsMod } = await getFirebase();
        await fsMod.updateDoc(fsMod.doc(db, "memories", memoryId), clean);
    },

    async deleteMemory(memory) {
        if (!this.isConfigured) {
            const list = (await this.getMemories()).filter((m) => m.id !== memory.id);
            localStorage.setItem(DEMO_KEYS.memories, JSON.stringify(list));
            return;
        }

        const { db, fsMod, storage, stMod } = await getFirebase();
        await fsMod.deleteDoc(fsMod.doc(db, "memories", memory.id));
        if (memory.storage_path) {
            try {
                await stMod.deleteObject(stMod.ref(storage, memory.storage_path));
            } catch (_) {}
        }
    },

    async incrementView(memoryId) {
        if (!this.isConfigured) {
            const list = await this.getMemories();
            const target = list.find((m) => m.id === memoryId);
            if (target) {
                target.views = (target.views || 0) + 1;
                localStorage.setItem(DEMO_KEYS.memories, JSON.stringify(list));
                return target.views;
            }
            return 0;
        }

        const { db, fsMod } = await getFirebase();
        const ref = fsMod.doc(db, "memories", memoryId);
        await fsMod.updateDoc(ref, { views: fsMod.increment(1) });
        const snap = await fsMod.getDoc(ref);
        return snap.exists() ? snap.data().views || 0 : 0;
    },

    async toggleLike(memoryId, delta) {
        if (!this.isConfigured) {
            const list = await this.getMemories();
            const target = list.find((m) => m.id === memoryId);
            if (target) {
                target.likes = Math.max(0, (target.likes || 0) + delta);
                localStorage.setItem(DEMO_KEYS.memories, JSON.stringify(list));
                return target.likes;
            }
            return 0;
        }

        const { db, fsMod } = await getFirebase();
        const ref = fsMod.doc(db, "memories", memoryId);
        await fsMod.updateDoc(ref, { likes: fsMod.increment(delta) });
        const snap = await fsMod.getDoc(ref);
        return snap.exists() ? Math.max(0, snap.data().likes || 0) : 0;
    },

    async getComments(memoryId) {
        if (!this.isConfigured) {
            ensureDemoSeed();
            const all = JSON.parse(localStorage.getItem(DEMO_KEYS.comments) || "[]");
            return all
                .filter((c) => c.memory_id === memoryId)
                .sort((a, b) => (b.created_at || "").localeCompare(a.created_at || ""));
        }

        const { db, fsMod } = await getFirebase();
        const q = fsMod.query(
            fsMod.collection(db, "comments"),
            fsMod.where("memory_id", "==", memoryId)
        );
        const snap = await fsMod.getDocs(q);
        return snap.docs
            .map((d) => ({ id: d.id, ...d.data() }))
            .sort((a, b) => (b.created_at || "").localeCompare(a.created_at || ""));
    },

    async getCommentCounts() {
        const counts = {};
        if (!this.isConfigured) {
            ensureDemoSeed();
            const all = JSON.parse(localStorage.getItem(DEMO_KEYS.comments) || "[]");
            all.forEach((c) => {
                counts[c.memory_id] = (counts[c.memory_id] || 0) + 1;
            });
            return counts;
        }
        const { db, fsMod } = await getFirebase();
        const snap = await fsMod.getDocs(fsMod.collection(db, "comments"));
        snap.docs.forEach((d) => {
            const mid = d.data().memory_id;
            counts[mid] = (counts[mid] || 0) + 1;
        });
        return counts;
    },

    async addComment(memoryId, authorName, content) {
        const cleanContent = (content || "").trim();
        if (!cleanContent) throw new Error("Nội dung lưu bút không được để trống.");
        if (cleanContent.length > 600) throw new Error("Lưu bút tối đa 600 ký tự.");

        const item = {
            memory_id: memoryId,
            author_name: (authorName || "").trim().slice(0, 80) || "Bạn cùng lớp ẩn danh",
            content: cleanContent,
            created_at: new Date().toISOString(),
        };

        if (!this.isConfigured) {
            const all = JSON.parse(localStorage.getItem(DEMO_KEYS.comments) || "[]");
            const created = { id: `cmt_${Date.now()}`, ...item };
            all.push(created);
            localStorage.setItem(DEMO_KEYS.comments, JSON.stringify(all));
            return created;
        }

        const { db, fsMod } = await getFirebase();
        const ref = await fsMod.addDoc(fsMod.collection(db, "comments"), item);
        return { id: ref.id, ...item };
    },

    async deleteComment(commentId) {
        if (!this.isConfigured) {
            const all = JSON.parse(localStorage.getItem(DEMO_KEYS.comments) || "[]").filter(
                (c) => c.id !== commentId
            );
            localStorage.setItem(DEMO_KEYS.comments, JSON.stringify(all));
            return;
        }

        const { db, fsMod } = await getFirebase();
        await fsMod.deleteDoc(fsMod.doc(db, "comments", commentId));
    },
};
