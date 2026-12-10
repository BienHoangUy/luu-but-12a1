import {
    bindModalClosers,
    closeModal,
    escapeHtml,
    formatDateVN,
    formatDuration,
    getStoredIdSet,
    openModal,
    populateAlbumSelect,
    saveStoredIdSet,
    setupDropzone,
    showToast,
} from "./common.js";
import { store } from "./firebase-store.js";

const state = {
    adminUser: null,
    allMemories: [],
    filteredMemories: [],
    albums: [],
    commentCounts: {},
    filters: {
        type: "all",
        album_id: "",
        q: "",
        sort: "newest",
    },
    currentIndex: -1,
    likedSet: getStoredIdSet("liked_memories"),
    viewedSet: getStoredIdSet("viewed_memories"),
};

document.addEventListener("DOMContentLoaded", () => {
    if (!store.isConfigured) {
        const banner = document.getElementById("setupBanner");
        if (banner) banner.style.display = "block";
    }

    bindModalClosers(stopLightboxMedia);
    setupControls();
    setupAuthModals();
    setupQuickMemoryModal();
    setupLightboxEvents();

    store.onAuthChange(async (user) => {
        state.adminUser = user;
        renderNavActions();
        if (user) {
            try {
                await store.ensureDefaultAlbumsIfEmpty();
            } catch (_) {}
        }
        await loadAllData();
    });

    loadAllData();
});

function isAdmin() {
    return Boolean(state.adminUser?.isAdmin);
}

function renderNavActions() {
    const nav = document.getElementById("navActions");
    if (!nav) return;

    if (isAdmin()) {
        nav.innerHTML = `
            <span class="admin-pill">🛡️ ${escapeHtml(state.adminUser.email)}</span>
            <button class="btn btn-primary btn-sm" id="openQuickUploadBtn">+ Thêm Video / Ảnh</button>
            <a href="./admin.html" class="btn btn-secondary btn-sm">Trang Quản Trị</a>
            <button class="btn btn-ghost btn-sm" id="logoutBtn">Đăng xuất</button>
        `;
        document.getElementById("openQuickUploadBtn")?.addEventListener("click", openAddMemoryModal);
        document.getElementById("logoutBtn")?.addEventListener("click", async () => {
            await store.logoutAdmin();
            showToast("Đã đăng xuất Admin.");
        });
    } else {
        nav.innerHTML = `<button class="btn btn-secondary btn-sm" id="openLoginBtn">🔐 Đăng nhập Admin</button>`;
        document.getElementById("openLoginBtn")?.addEventListener("click", () => openModal("loginModal"));
    }
}

async function loadAllData() {
    try {
        const [albums, memories, commentCounts] = await Promise.all([
            store.getAlbums(),
            store.getMemories(),
            store.getCommentCounts(),
        ]);
        const albumMap = new Map(albums.map((a) => [a.id, a.name]));
        state.albums = albums.map((a) => ({
            ...a,
            memory_count: memories.filter((m) => m.album_id === a.id).length,
        }));
        state.commentCounts = commentCounts;
        state.allMemories = memories.map((m) => ({
            ...m,
            album_name: albumMap.get(m.album_id) || "Chưa phân loại",
            comment_count: commentCounts[m.id] || 0,
        }));

        renderStats();
        renderAlbumPills();
        populateAlbumSelect(document.getElementById("memAlbum"), state.albums);
        applyFiltersAndRender();
    } catch (err) {
        showToast(err.message || "Không thể tải dữ liệu.", "error");
    }
}

function renderStats() {
    const totalVideos = state.allMemories.filter((m) => m.media_type === "video").length;
    const totalImages = state.allMemories.filter((m) => m.media_type === "image").length;
    const totalLikes = state.allMemories.reduce((sum, m) => sum + (m.likes || 0), 0);
    document.getElementById("statVideos").textContent = totalVideos;
    document.getElementById("statImages").textContent = totalImages;
    document.getElementById("statAlbums").textContent = state.albums.length;
    document.getElementById("statLikes").textContent = totalLikes;
}

function applyFiltersAndRender() {
    const q = state.filters.q.toLowerCase();
    let list = state.allMemories.filter((m) => {
        if (state.filters.type !== "all" && m.media_type !== state.filters.type) return false;
        if (state.filters.album_id && m.album_id !== state.filters.album_id) return false;
        if (q) {
            const hay = `${m.title || ""} ${m.description || ""} ${m.album_name || ""}`.toLowerCase();
            if (!hay.includes(q)) return false;
        }
        return true;
    });

    list = [...list].sort((a, b) => {
        if (state.filters.sort === "oldest") {
            return (a.memory_date || a.created_at || "").localeCompare(b.memory_date || b.created_at || "");
        }
        if (state.filters.sort === "popular") {
            return (b.likes || 0) - (a.likes || 0) || (b.views || 0) - (a.views || 0);
        }
        if (state.filters.sort === "recent_added") {
            return (b.created_at || "").localeCompare(a.created_at || "");
        }
        const featDiff = (b.is_featured ? 1 : 0) - (a.is_featured ? 1 : 0);
        if (featDiff !== 0) return featDiff;
        return (b.memory_date || b.created_at || "").localeCompare(a.memory_date || a.created_at || "");
    });

    state.filteredMemories = list;
    renderSpotlight();
    renderGallery();
}

function renderAlbumPills() {
    const container = document.getElementById("albumPills");
    if (!container) return;
    const pills = [
        `<button class="album-pill ${state.filters.album_id === "" ? "active" : ""}" data-album="">Tất cả chủ đề</button>`,
    ];
    state.albums.forEach((a) => {
        const active = state.filters.album_id === a.id ? "active" : "";
        pills.push(
            `<button class="album-pill ${active}" data-album="${escapeHtml(a.id)}">${escapeHtml(a.name)} (${a.memory_count || 0})</button>`
        );
    });
    container.innerHTML = pills.join("");

    container.querySelectorAll(".album-pill").forEach((btn) => {
        btn.addEventListener("click", () => {
            state.filters.album_id = btn.dataset.album;
            renderAlbumPills();
            applyFiltersAndRender();
        });
    });
}

function renderSpotlight() {
    const container = document.getElementById("spotlightContainer");
    if (!container) return;
    const spotlight =
        state.filteredMemories.find((m) => m.is_featured && m.media_type === "video") ||
        state.filteredMemories.find((m) => m.is_featured) ||
        state.filteredMemories[0];

    if (!spotlight) {
        container.innerHTML = `
            <div class="spotlight-card" style="cursor: default;">
                <div class="spotlight-media">
                    <div class="memory-video-fallback">Chưa có kỷ niệm nổi bật</div>
                </div>
                <div class="spotlight-body">
                    <h3 class="spotlight-title">Hãy đăng tải thước phim đầu tiên</h3>
                    <div class="spotlight-meta">
                        <span>Admin có thể thêm video &amp; hình ảnh</span>
                    </div>
                </div>
            </div>`;
        return;
    }

    const idx = state.filteredMemories.findIndex((m) => m.id === spotlight.id);
    const thumbSrc = spotlight.thumbnail_url || (spotlight.media_type === "image" ? spotlight.media_url : "");
    const mediaHtml = thumbSrc
        ? `<img src="${escapeHtml(thumbSrc)}" alt="${escapeHtml(spotlight.title)}">`
        : `<div class="memory-video-fallback">🎬 Video kỷ niệm</div>`;

    container.innerHTML = `
        <div class="spotlight-card" data-open-index="${idx}">
            <div class="spotlight-media">
                ${mediaHtml}
                <span class="spotlight-badge">⭐ Tiêu điểm · ${escapeHtml(spotlight.album_name)}</span>
                ${spotlight.media_type === "video" ? `<div class="spotlight-play"><div class="play-circle">▶</div></div>` : ""}
            </div>
            <div class="spotlight-body">
                <h3 class="spotlight-title">${escapeHtml(spotlight.title)}</h3>
                <div class="spotlight-meta">
                    <span>${spotlight.media_type === "video" ? "🎬 Video kỷ niệm" : "📷 Hình ảnh"} · ${formatDateVN(spotlight.memory_date || spotlight.created_at)}</span>
                    <span>❤️ ${spotlight.likes || 0}</span>
                </div>
            </div>
        </div>
    `;

    container.querySelector("[data-open-index]")?.addEventListener("click", () => openLightbox(idx));
}

function renderGallery() {
    const grid = document.getElementById("galleryGrid");
    const empty = document.getElementById("emptyState");
    if (!grid || !empty) return;

    if (!state.filteredMemories.length) {
        grid.innerHTML = "";
        empty.style.display = "block";
        return;
    }

    empty.style.display = "none";
    grid.innerHTML = state.filteredMemories
        .map((m, idx) => {
            const isVideo = m.media_type === "video";
            const thumb = m.thumbnail_url || (!isVideo ? m.media_url : "");
            const durText = isVideo && m.duration_seconds ? formatDuration(m.duration_seconds) : "";
            const liked = state.likedSet.has(m.id);

            return `
            <article class="memory-card">
                <div class="memory-thumb-wrap" data-open-index="${idx}">
                    ${
                        thumb
                            ? `<img class="memory-thumb" loading="lazy" src="${escapeHtml(thumb)}" alt="${escapeHtml(m.title)}">`
                            : `<div class="memory-video-fallback">🎬 Video kỷ niệm</div>`
                    }
                    <div class="card-badges">
                        <span class="badge ${isVideo ? "badge-video" : "badge-image"}">
                            ${isVideo ? "🎬 Video" : "📷 Ảnh"}
                        </span>
                        ${m.is_featured ? `<span class="badge badge-featured">⭐ Nổi bật</span>` : ""}
                    </div>
                    ${isVideo ? `<div class="play-overlay"><div class="play-circle">▶</div></div>` : ""}
                    ${durText ? `<span class="duration-pill">${durText}</span>` : ""}
                    ${
                        isAdmin()
                            ? `<div class="admin-card-actions">
                                   <button class="admin-mini-btn edit" data-edit-id="${escapeHtml(m.id)}" title="Chỉnh sửa">✏️</button>
                                   <button class="admin-mini-btn delete" data-delete-id="${escapeHtml(m.id)}" title="Xoá kỷ niệm">🗑️</button>
                               </div>`
                            : ""
                    }
                </div>
                <div class="memory-body">
                    <div class="memory-album-tag">${escapeHtml(m.album_name)}</div>
                    <h3 class="memory-title" data-open-index="${idx}">${escapeHtml(m.title)}</h3>
                    <p class="memory-desc">${escapeHtml(m.description || "Khoảnh khắc đáng nhớ của tuổi học trò.")}</p>
                    <div class="memory-footer">
                        <span>📅 ${formatDateVN(m.memory_date || m.created_at)}</span>
                        <div class="card-reactions">
                            <span title="Lưu bút">💬 ${m.comment_count || 0}</span>
                            <button class="like-btn ${liked ? "liked" : ""}" data-like-id="${escapeHtml(m.id)}">
                                ❤️ <span>${m.likes || 0}</span>
                            </button>
                        </div>
                    </div>
                </div>
            </article>`;
        })
        .join("");

    grid.querySelectorAll("[data-open-index]").forEach((el) => {
        el.addEventListener("click", (e) => {
            if (e.target.closest(".admin-card-actions")) return;
            openLightbox(Number(el.dataset.openIndex));
        });
    });

    grid.querySelectorAll("[data-like-id]").forEach((btn) => {
        btn.addEventListener("click", () => handleToggleLike(btn.dataset.likeId));
    });

    grid.querySelectorAll("[data-edit-id]").forEach((btn) => {
        btn.addEventListener("click", (e) => {
            e.stopPropagation();
            openEditMemoryModal(btn.dataset.editId);
        });
    });

    grid.querySelectorAll("[data-delete-id]").forEach((btn) => {
        btn.addEventListener("click", (e) => {
            e.stopPropagation();
            handleDeleteMemory(btn.dataset.deleteId);
        });
    });
}

function setupControls() {
    document.querySelectorAll(".type-tab").forEach((tab) => {
        tab.addEventListener("click", () => {
            document.querySelectorAll(".type-tab").forEach((t) => t.classList.remove("active"));
            tab.classList.add("active");
            state.filters.type = tab.dataset.type;
            applyFiltersAndRender();
        });
    });

    const searchInput = document.getElementById("searchInput");
    let debounceTimer = null;
    searchInput?.addEventListener("input", () => {
        clearTimeout(debounceTimer);
        debounceTimer = setTimeout(() => {
            state.filters.q = searchInput.value.trim();
            applyFiltersAndRender();
        }, 200);
    });

    document.getElementById("sortSelect")?.addEventListener("change", (e) => {
        state.filters.sort = e.target.value;
        applyFiltersAndRender();
    });
}

/* ---------- Lightbox ---------- */

function stopLightboxMedia() {
    const wrap = document.getElementById("lightboxMediaWrap");
    if (wrap) wrap.innerHTML = "";
}

function setupLightboxEvents() {
    document.getElementById("closeLightboxBtn")?.addEventListener("click", () => {
        stopLightboxMedia();
        closeModal("lightboxModal");
    });

    document.getElementById("lightboxPrev")?.addEventListener("click", () => {
        if (state.filteredMemories.length < 2) return;
        const prevIdx = (state.currentIndex - 1 + state.filteredMemories.length) % state.filteredMemories.length;
        openLightbox(prevIdx);
    });

    document.getElementById("lightboxNext")?.addEventListener("click", () => {
        if (state.filteredMemories.length < 2) return;
        const nextIdx = (state.currentIndex + 1) % state.filteredMemories.length;
        openLightbox(nextIdx);
    });

    document.getElementById("lightboxLikeBtn")?.addEventListener("click", () => {
        const current = state.filteredMemories[state.currentIndex];
        if (current) handleToggleLike(current.id);
    });

    document.getElementById("commentForm")?.addEventListener("submit", async (e) => {
        e.preventDefault();
        const current = state.filteredMemories[state.currentIndex];
        if (!current) return;
        const author = document.getElementById("commentAuthor").value.trim();
        const content = document.getElementById("commentContent").value.trim();
        try {
            await store.addComment(current.id, author, content);
            document.getElementById("commentContent").value = "";
            showToast("Đã gửi lưu bút!", "success");
            current.comment_count = (current.comment_count || 0) + 1;
            renderGallery();
            await loadComments(current.id);
        } catch (err) {
            showToast(err.message, "error");
        }
    });

    document.addEventListener("keydown", (e) => {
        const modal = document.getElementById("lightboxModal");
        if (!modal?.classList.contains("open")) return;
        if (e.key === "Escape") {
            stopLightboxMedia();
            closeModal("lightboxModal");
        } else if (e.key === "ArrowLeft") {
            document.getElementById("lightboxPrev")?.click();
        } else if (e.key === "ArrowRight") {
            document.getElementById("lightboxNext")?.click();
        }
    });
}

async function openLightbox(index) {
    const m = state.filteredMemories[index];
    if (!m) return;
    state.currentIndex = index;

    const wrap = document.getElementById("lightboxMediaWrap");
    if (m.media_type === "video") {
        if (m.source_type === "youtube") {
            wrap.innerHTML = `<iframe src="${escapeHtml(m.media_url)}" allow="autoplay; encrypted-media; picture-in-picture" allowfullscreen></iframe>`;
        } else {
            wrap.innerHTML = `<video controls autoplay playsinline src="${escapeHtml(m.media_url)}"></video>`;
        }
    } else {
        wrap.innerHTML = `<img src="${escapeHtml(m.media_url)}" alt="${escapeHtml(m.title)}">`;
    }

    document.getElementById("lightboxAlbumBadge").textContent = m.album_name || "Kỷ niệm";
    document.getElementById("lightboxTitle").textContent = m.title;
    document.getElementById("lightboxDesc").textContent = m.description || "Khoảnh khắc đáng nhớ của tuổi học trò.";
    document.getElementById("lightboxDate").textContent = `📅 ${formatDateVN(m.memory_date || m.created_at)}`;
    document.getElementById("lightboxViews").textContent = m.views || 0;
    syncLightboxLikeUI(m);

    openModal("lightboxModal");

    if (!state.viewedSet.has(m.id)) {
        try {
            const updatedViews = await store.incrementView(m.id);
            m.views = updatedViews;
            document.getElementById("lightboxViews").textContent = updatedViews;
            state.viewedSet.add(m.id);
            saveStoredIdSet("viewed_memories", state.viewedSet);
        } catch (_) {}
    }

    await loadComments(m.id);
}

async function loadComments(memoryId) {
    try {
        const comments = await store.getComments(memoryId);
        document.getElementById("commentsCount").textContent = comments.length;
        const list = document.getElementById("commentsList");
        if (!comments.length) {
            list.innerHTML = `<p style="font-size:0.85rem; color:var(--ink-muted);">Chưa có lưu bút nào. Hãy là người đầu tiên chia sẻ cảm xúc!</p>`;
            return;
        }
        list.innerHTML = comments
            .map(
                (c) => `
            <div class="comment-item">
                <div class="comment-head">
                    <span class="comment-author">${escapeHtml(c.author_name)}</span>
                    <div style="display:flex; align-items:center; gap:8px;">
                        <span class="comment-time">${formatDateVN(c.created_at)}</span>
                        ${
                            isAdmin()
                                ? `<button class="btn btn-ghost btn-sm" style="padding:2px 6px; font-size:0.75rem; color:var(--danger);" data-del-comment="${escapeHtml(c.id)}">Xoá</button>`
                                : ""
                        }
                    </div>
                </div>
                <p class="comment-text">${escapeHtml(c.content)}</p>
            </div>`
            )
            .join("");

        list.querySelectorAll("[data-del-comment]").forEach((btn) => {
            btn.addEventListener("click", async () => {
                try {
                    await store.deleteComment(btn.dataset.delComment);
                    showToast("Đã xoá bình luận.", "success");
                    await loadComments(memoryId);
                } catch (err) {
                    showToast(err.message, "error");
                }
            });
        });
    } catch (err) {
        showToast(err.message, "error");
    }
}

function syncLightboxLikeUI(memory) {
    const btn = document.getElementById("lightboxLikeBtn");
    const countEl = document.getElementById("lightboxLikes");
    if (!btn || !countEl) return;
    countEl.textContent = memory.likes || 0;
    btn.classList.toggle("liked", state.likedSet.has(memory.id));
}

async function handleToggleLike(memoryId) {
    const alreadyLiked = state.likedSet.has(memoryId);
    const delta = alreadyLiked ? -1 : 1;
    try {
        const newLikes = await store.toggleLike(memoryId, delta);
        if (alreadyLiked) state.likedSet.delete(memoryId);
        else state.likedSet.add(memoryId);
        saveStoredIdSet("liked_memories", state.likedSet);

        const target = state.allMemories.find((m) => m.id === memoryId);
        if (target) target.likes = newLikes;
        renderStats();
        applyFiltersAndRender();

        const current = state.filteredMemories[state.currentIndex];
        if (current && current.id === memoryId) {
            syncLightboxLikeUI(current);
        }
    } catch (err) {
        showToast(err.message, "error");
    }
}

/* ---------- Auth & Quick Admin ---------- */

function setupAuthModals() {
    document.getElementById("loginForm")?.addEventListener("submit", async (e) => {
        e.preventDefault();
        const email = document.getElementById("loginEmail").value.trim();
        const password = document.getElementById("loginPassword").value;
        try {
            await store.loginAdmin(email, password);
            closeModal("loginModal");
            showToast("Đăng nhập Admin thành công!", "success");
            if (!store.isConfigured) {
                window.location.reload();
            }
        } catch (err) {
            showToast(err.message, "error");
        }
    });
}

function setupQuickMemoryModal() {
    setupDropzone({
        dropzoneId: "mediaDropzone",
        fileInputId: "mediaFileInput",
        fileNameId: "mediaFileName",
    });

    document.querySelectorAll("#sourceModeSection .source-switch button").forEach((btn) => {
        btn.addEventListener("click", () => {
            document.querySelectorAll("#sourceModeSection .source-switch button").forEach((b) => b.classList.remove("active"));
            btn.classList.add("active");
            const mode = btn.dataset.source;
            document.getElementById("sourceModeInput").value = mode;
            document.getElementById("uploadFields").style.display = mode === "upload" ? "block" : "none";
            document.getElementById("linkFields").style.display = mode === "link" ? "block" : "none";
        });
    });

    document.getElementById("memoryForm")?.addEventListener("submit", async (e) => {
        e.preventDefault();
        const editId = document.getElementById("editMemoryId").value;
        const submitBtn = document.getElementById("memorySubmitBtn");
        const progressWrap = document.getElementById("uploadProgressWrap");
        const progressFill = document.getElementById("uploadProgressFill");
        const progressText = document.getElementById("uploadProgressText");

        submitBtn.disabled = true;
        try {
            if (editId) {
                await store.updateMemory(editId, {
                    title: document.getElementById("memTitle").value,
                    album_id: document.getElementById("memAlbum").value,
                    memory_date: document.getElementById("memDate").value,
                    description: document.getElementById("memDesc").value,
                    is_featured: document.getElementById("memFeatured").checked,
                });
                showToast("Đã cập nhật kỷ niệm!", "success");
            } else {
                const sourceMode = document.getElementById("sourceModeInput").value;
                if (sourceMode === "upload") progressWrap?.classList.add("active");

                await store.createMemory(
                    {
                        sourceMode,
                        file: document.getElementById("mediaFileInput").files[0],
                        linkType: document.getElementById("linkMediaType").value,
                        linkUrl: document.getElementById("linkMediaUrl").value,
                        linkThumbUrl: document.getElementById("linkThumbUrl").value,
                        title: document.getElementById("memTitle").value,
                        albumId: document.getElementById("memAlbum").value,
                        memoryDate: document.getElementById("memDate").value,
                        description: document.getElementById("memDesc").value,
                        isFeatured: document.getElementById("memFeatured").checked,
                    },
                    (pct) => {
                        if (progressFill) progressFill.style.width = `${pct}%`;
                        if (progressText) progressText.textContent = `${pct}%`;
                    }
                );
                showToast("Đã thêm kỷ niệm mới thành công!", "success");
            }

            closeModal("memoryModal");
            await loadAllData();
        } catch (err) {
            showToast(err.message, "error");
        } finally {
            progressWrap?.classList.remove("active");
            submitBtn.disabled = false;
        }
    });
}

function openAddMemoryModal() {
    document.getElementById("memoryForm").reset();
    document.getElementById("editMemoryId").value = "";
    document.getElementById("mediaFileName").textContent = "";
    document.getElementById("sourceModeSection").style.display = "block";
    document.getElementById("memoryModalTitle").textContent = "➕ Thêm Video / Hình Ảnh Kỷ Niệm";
    document.getElementById("memDate").value = new Date().toISOString().slice(0, 10);
    populateAlbumSelect(document.getElementById("memAlbum"), state.albums);
    openModal("memoryModal");
}

function openEditMemoryModal(memoryId) {
    const m = state.allMemories.find((item) => item.id === memoryId);
    if (!m) return;
    document.getElementById("editMemoryId").value = m.id;
    document.getElementById("sourceModeSection").style.display = "none";
    document.getElementById("memoryModalTitle").textContent = "✏️ Chỉnh sửa thông tin kỷ niệm";
    document.getElementById("memTitle").value = m.title || "";
    document.getElementById("memDate").value = m.memory_date || "";
    document.getElementById("memDesc").value = m.description || "";
    document.getElementById("memFeatured").checked = Boolean(m.is_featured);
    populateAlbumSelect(document.getElementById("memAlbum"), state.albums, m.album_id || "");
    openModal("memoryModal");
}

async function handleDeleteMemory(memoryId) {
    const m = state.allMemories.find((item) => item.id === memoryId);
    if (!m || !confirm(`Bạn có chắc chắn muốn xoá "${m.title}" không?`)) return;
    try {
        await store.deleteMemory(m);
        showToast("Đã xoá kỷ niệm.", "success");
        await loadAllData();
    } catch (err) {
        showToast(err.message, "error");
    }
}
