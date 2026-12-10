import {
    bindModalClosers,
    closeModal,
    escapeHtml,
    formatDateVN,
    openModal,
    populateAlbumSelect,
    setupDropzone,
    showToast,
} from "./common.js";
import { store } from "./firebase-store.js";

const admState = {
    adminUser: null,
    memories: [],
    albums: [],
    search: "",
};

document.addEventListener("DOMContentLoaded", () => {
    if (!store.isConfigured) {
        const banner = document.getElementById("setupBanner");
        if (banner) banner.style.display = "block";
    }

    bindModalClosers();
    setupAdminLogin();
    setupAdminTabs();
    setupAdminUploadForm();
    setupAdminManageTable();
    setupAlbumAndAccount();

    store.onAuthChange(async (user) => {
        admState.adminUser = user;
        updateAuthUI(user);
        if (user) {
            try {
                await store.ensureDefaultAlbumsIfEmpty();
            } catch (_) {}
            await refreshAdminData();
        }
    });
});

function updateAuthUI(user) {
    const loginCard = document.getElementById("adminLoginCard");
    const dashboard = document.getElementById("adminDashboard");
    const navActions = document.getElementById("admNavActions");

    if (user?.isAdmin) {
        loginCard.style.display = "none";
        dashboard.style.display = "block";
        navActions.innerHTML = `
            <a href="./index.html" class="btn btn-secondary btn-sm">← Xem Trang Chủ</a>
            <span class="admin-pill">Admin: ${escapeHtml(user.email)}</span>
            <button class="btn btn-ghost btn-sm" id="adminLogoutBtn">Đăng xuất</button>
        `;
        document.getElementById("adminLogoutBtn")?.addEventListener("click", async () => {
            await store.logoutAdmin();
            if (!store.isConfigured) window.location.reload();
        });
    } else {
        loginCard.style.display = "block";
        dashboard.style.display = "none";
        navActions.innerHTML = `<a href="./index.html" class="btn btn-secondary btn-sm">← Xem Trang Chủ</a>`;
    }
}

function setupAdminLogin() {
    document.getElementById("adminPageLoginForm")?.addEventListener("submit", async (e) => {
        e.preventDefault();
        const email = document.getElementById("adminLoginEmail").value.trim();
        const password = document.getElementById("adminLoginPass").value;
        try {
            await store.loginAdmin(email, password);
            showToast("Đăng nhập thành công!", "success");
            if (!store.isConfigured) window.location.reload();
        } catch (err) {
            showToast(err.message, "error");
        }
    });
}

function setupAdminTabs() {
    document.querySelectorAll(".admin-tab-btn").forEach((btn) => {
        btn.addEventListener("click", () => {
            document.querySelectorAll(".admin-tab-btn").forEach((b) => b.classList.remove("active"));
            btn.classList.add("active");
            const target = btn.dataset.tab;
            ["uploadTab", "manageTab", "albumTab"].forEach((id) => {
                const el = document.getElementById(id);
                if (el) el.style.display = id === target ? "block" : "none";
            });
        });
    });
}

async function refreshAdminData() {
    try {
        const [albums, memories] = await Promise.all([store.getAlbums(), store.getMemories()]);
        const albumMap = new Map(albums.map((a) => [a.id, a.name]));

        admState.albums = albums.map((a) => ({
            ...a,
            memory_count: memories.filter((m) => m.album_id === a.id).length,
        }));
        admState.memories = memories
            .map((m) => ({
                ...m,
                album_name: albumMap.get(m.album_id) || "Chưa phân loại",
            }))
            .sort((a, b) => (b.created_at || "").localeCompare(a.created_at || ""));

        document.getElementById("admStatTotal").textContent = admState.memories.length;
        document.getElementById("admStatVideos").textContent = admState.memories.filter((m) => m.media_type === "video").length;
        document.getElementById("admStatImages").textContent = admState.memories.filter((m) => m.media_type === "image").length;
        document.getElementById("admStatAlbums").textContent = admState.albums.length;

        populateAlbumSelect(document.getElementById("admAlbum"), admState.albums);
        renderAdminTable();
        renderAdminAlbums();
    } catch (err) {
        showToast(err.message || "Lỗi tải dữ liệu.", "error");
    }
}

function setupAdminUploadForm() {
    const dateInput = document.getElementById("admDate");
    if (dateInput && !dateInput.value) {
        dateInput.value = new Date().toISOString().slice(0, 10);
    }

    setupDropzone({
        dropzoneId: "admDropzone",
        fileInputId: "admFileInput",
        fileNameId: "admFileName",
    });

    document.querySelectorAll("#uploadTab .source-switch button").forEach((btn) => {
        btn.addEventListener("click", () => {
            document.querySelectorAll("#uploadTab .source-switch button").forEach((b) => b.classList.remove("active"));
            btn.classList.add("active");
            const mode = btn.dataset.source;
            document.getElementById("admSourceMode").value = mode;
            document.getElementById("admUploadFields").style.display = mode === "upload" ? "block" : "none";
            document.getElementById("admLinkFields").style.display = mode === "link" ? "block" : "none";
        });
    });

    document.getElementById("adminMemoryForm")?.addEventListener("submit", async (e) => {
        e.preventDefault();
        const btn = document.getElementById("admSubmitBtn");
        const progressWrap = document.getElementById("admProgressWrap");
        const progressFill = document.getElementById("admProgressFill");
        const progressText = document.getElementById("admProgressText");

        btn.disabled = true;
        try {
            const sourceMode = document.getElementById("admSourceMode").value;
            if (sourceMode === "upload") progressWrap?.classList.add("active");

            await store.createMemory(
                {
                    sourceMode,
                    file: document.getElementById("admFileInput").files[0],
                    linkType: document.getElementById("admLinkType").value,
                    linkUrl: document.getElementById("admLinkUrl").value,
                    linkThumbUrl: document.getElementById("admLinkThumb").value,
                    title: document.getElementById("admTitle").value,
                    albumId: document.getElementById("admAlbum").value,
                    memoryDate: document.getElementById("admDate").value,
                    description: document.getElementById("admDesc").value,
                    isFeatured: document.getElementById("admFeatured").checked,
                },
                (pct) => {
                    if (progressFill) progressFill.style.width = `${pct}%`;
                    if (progressText) progressText.textContent = `${pct}%`;
                }
            );

            showToast("Đã đăng tải kỷ niệm mới thành công!", "success");
            e.target.reset();
            document.getElementById("admDate").value = new Date().toISOString().slice(0, 10);
            document.getElementById("admFileName").textContent = "";
            await refreshAdminData();
        } catch (err) {
            showToast(err.message, "error");
        } finally {
            progressWrap?.classList.remove("active");
            btn.disabled = false;
        }
    });
}

function setupAdminManageTable() {
    document.getElementById("admSearchInput")?.addEventListener("input", (e) => {
        admState.search = e.target.value.trim().toLowerCase();
        renderAdminTable();
    });

    document.getElementById("admEditForm")?.addEventListener("submit", async (e) => {
        e.preventDefault();
        const id = document.getElementById("admEditId").value;
        try {
            await store.updateMemory(id, {
                title: document.getElementById("admEditTitle").value,
                album_id: document.getElementById("admEditAlbum").value,
                memory_date: document.getElementById("admEditDate").value,
                description: document.getElementById("admEditDesc").value,
                is_featured: document.getElementById("admEditFeatured").checked,
            });
            showToast("Đã cập nhật kỷ niệm!", "success");
            closeModal("admEditModal");
            await refreshAdminData();
        } catch (err) {
            showToast(err.message, "error");
        }
    });
}

function renderAdminTable() {
    const tbody = document.getElementById("admMemoriesTableBody");
    if (!tbody) return;

    const filtered = admState.memories.filter((m) => {
        if (!admState.search) return true;
        return (
            (m.title || "").toLowerCase().includes(admState.search) ||
            (m.album_name || "").toLowerCase().includes(admState.search) ||
            (m.description || "").toLowerCase().includes(admState.search)
        );
    });

    if (!filtered.length) {
        tbody.innerHTML = `<tr><td colspan="7" style="text-align:center; color:var(--ink-muted); padding:28px;">Không có kỷ niệm nào.</td></tr>`;
        return;
    }

    tbody.innerHTML = filtered
        .map((m) => {
            const thumb = m.thumbnail_url || (m.media_type === "image" ? m.media_url : "");
            return `
            <tr>
                <td>
                    ${
                        thumb
                            ? `<img class="table-thumb" src="${escapeHtml(thumb)}" alt="">`
                            : `<div class="table-thumb" style="display:grid; place-items:center; color:#fff; font-size:0.75rem;">🎬</div>`
                    }
                </td>
                <td>
                    <strong>${escapeHtml(m.title)}</strong>
                    ${m.is_featured ? `<span class="badge badge-featured" style="margin-left:6px;">⭐ Nổi bật</span>` : ""}
                </td>
                <td>${m.media_type === "video" ? "🎬 Video" : "📷 Hình ảnh"}</td>
                <td>${escapeHtml(m.album_name)}</td>
                <td>${formatDateVN(m.memory_date || m.created_at)}</td>
                <td>❤️ ${m.likes || 0} · 👁️ ${m.views || 0}</td>
                <td>
                    <div style="display:flex; gap:6px;">
                        <button class="btn btn-secondary btn-sm" data-adm-edit="${escapeHtml(m.id)}">Sửa</button>
                        <button class="btn btn-danger btn-sm" data-adm-del="${escapeHtml(m.id)}">Xoá</button>
                    </div>
                </td>
            </tr>`;
        })
        .join("");

    tbody.querySelectorAll("[data-adm-edit]").forEach((btn) => {
        btn.addEventListener("click", () => {
            const m = admState.memories.find((item) => item.id === btn.dataset.admEdit);
            if (!m) return;
            document.getElementById("admEditId").value = m.id;
            document.getElementById("admEditTitle").value = m.title || "";
            document.getElementById("admEditDate").value = m.memory_date || "";
            document.getElementById("admEditDesc").value = m.description || "";
            document.getElementById("admEditFeatured").checked = Boolean(m.is_featured);
            populateAlbumSelect(document.getElementById("admEditAlbum"), admState.albums, m.album_id || "");
            openModal("admEditModal");
        });
    });

    tbody.querySelectorAll("[data-adm-del]").forEach((btn) => {
        btn.addEventListener("click", async () => {
            const m = admState.memories.find((item) => item.id === btn.dataset.admDel);
            if (!m || !confirm(`Xoá vĩnh viễn "${m.title}"?`)) return;
            try {
                await store.deleteMemory(m);
                showToast("Đã xoá kỷ niệm.", "success");
                await refreshAdminData();
            } catch (err) {
                showToast(err.message, "error");
            }
        });
    });
}

function setupAlbumAndAccount() {
    document.getElementById("createAlbumForm")?.addEventListener("submit", async (e) => {
        e.preventDefault();
        const name = document.getElementById("newAlbumName").value.trim();
        const description = document.getElementById("newAlbumDesc").value.trim();
        if (!name) return;
        try {
            await store.createAlbum({ name, description });
            showToast("Đã tạo Album mới!", "success");
            e.target.reset();
            await refreshAdminData();
        } catch (err) {
            showToast(err.message, "error");
        }
    });

    document.getElementById("sendResetPwBtn")?.addEventListener("click", async () => {
        if (!admState.adminUser?.email) return;
        try {
            await store.sendPasswordReset(admState.adminUser.email);
            showToast(`Đã gửi email đặt lại mật khẩu tới ${admState.adminUser.email}!`, "success");
        } catch (err) {
            showToast(err.message, "error");
        }
    });
}

function renderAdminAlbums() {
    const list = document.getElementById("admAlbumsList");
    if (!list) return;
    if (!admState.albums.length) {
        list.innerHTML = `<p style="color:var(--ink-muted); font-size:0.9rem;">Chưa có Album nào.</p>`;
        return;
    }

    list.innerHTML = admState.albums
        .map(
            (a) => `
        <div style="display:flex; align-items:center; justify-content:space-between; gap:10px; padding:10px 14px; border:1px solid var(--border); border-radius:12px; background:var(--surface-muted);">
            <div>
                <div style="font-weight:600;">${escapeHtml(a.name)} <span style="color:var(--ink-muted); font-weight:400;">(${a.memory_count || 0})</span></div>
                ${a.description ? `<div style="font-size:0.8rem; color:var(--ink-muted);">${escapeHtml(a.description)}</div>` : ""}
            </div>
            <button class="btn btn-danger btn-sm" data-del-album="${escapeHtml(a.id)}">Xoá</button>
        </div>`
        )
        .join("");

    list.querySelectorAll("[data-del-album]").forEach((btn) => {
        btn.addEventListener("click", async () => {
            if (!confirm("Xoá Album này? Các kỷ niệm bên trong vẫn được giữ lại.")) return;
            try {
                await store.deleteAlbum(btn.dataset.delAlbum);
                showToast("Đã xoá Album.", "success");
                await refreshAdminData();
            } catch (err) {
                showToast(err.message, "error");
            }
        });
    });
}
