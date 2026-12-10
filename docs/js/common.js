export function escapeHtml(text) {
    if (text === null || text === undefined) return "";
    return String(text)
        .replace(/&/g, "&amp;")
        .replace(/</g, "&lt;")
        .replace(/>/g, "&gt;")
        .replace(/"/g, "&quot;")
        .replace(/'/g, "&#39;");
}

export function showToast(message, type = "info") {
    const container = document.getElementById("toastContainer");
    if (!container) return;
    const el = document.createElement("div");
    el.className = `toast ${type}`;
    el.textContent = message;
    container.appendChild(el);
    setTimeout(() => {
        el.style.opacity = "0";
        el.style.transform = "translateY(8px)";
        el.style.transition = "all 0.2s ease";
        setTimeout(() => el.remove(), 220);
    }, 3200);
}

export function formatDuration(seconds) {
    if (!seconds || seconds <= 0) return "";
    const mins = Math.floor(seconds / 60);
    const secs = Math.floor(seconds % 60);
    return `${String(mins).padStart(2, "0")}:${String(secs).padStart(2, "0")}`;
}

export function formatDateVN(dateStr) {
    if (!dateStr) return "";
    const clean = String(dateStr).split("T")[0].split(" ")[0];
    const parts = clean.split("-");
    if (parts.length === 3) {
        return `${parts[2]}/${parts[1]}/${parts[0]}`;
    }
    return clean;
}

export function openModal(id) {
    const el = document.getElementById(id);
    if (!el) return;
    el.classList.add("open");
    el.setAttribute("aria-hidden", "false");
}

export function closeModal(id) {
    const el = document.getElementById(id);
    if (!el) return;
    el.classList.remove("open");
    el.setAttribute("aria-hidden", "true");
}

export function bindModalClosers(onCloseLightbox) {
    document.querySelectorAll("[data-close-modal]").forEach((btn) => {
        btn.addEventListener("click", () => closeModal(btn.dataset.closeModal));
    });
    document.querySelectorAll(".modal-backdrop").forEach((backdrop) => {
        backdrop.addEventListener("click", (e) => {
            if (e.target === backdrop) {
                closeModal(backdrop.id);
                if (backdrop.id === "lightboxModal" && typeof onCloseLightbox === "function") {
                    onCloseLightbox();
                }
            }
        });
    });
}

export function setupDropzone({ dropzoneId, fileInputId, fileNameId }) {
    const dropzone = document.getElementById(dropzoneId);
    const fileInput = document.getElementById(fileInputId);
    const fileNameEl = document.getElementById(fileNameId);
    if (!dropzone || !fileInput) return;

    const updatePreview = (file) => {
        if (!file) {
            fileNameEl.textContent = "";
            return;
        }
        const sizeMB = (file.size / (1024 * 1024)).toFixed(1);
        fileNameEl.textContent = `Đã chọn: ${file.name} (${sizeMB} MB)`;
    };

    dropzone.addEventListener("click", () => fileInput.click());
    fileInput.addEventListener("change", () => updatePreview(fileInput.files[0]));

    dropzone.addEventListener("dragover", (e) => {
        e.preventDefault();
        dropzone.classList.add("dragover");
    });
    dropzone.addEventListener("dragleave", () => dropzone.classList.remove("dragover"));
    dropzone.addEventListener("drop", (e) => {
        e.preventDefault();
        dropzone.classList.remove("dragover");
        if (e.dataTransfer.files && e.dataTransfer.files[0]) {
            fileInput.files = e.dataTransfer.files;
            updatePreview(e.dataTransfer.files[0]);
        }
    });
}

export function populateAlbumSelect(selectEl, albums, selectedId = "") {
    if (!selectEl) return;
    const opts = ['<option value="">-- Chưa phân loại --</option>'];
    albums.forEach((a) => {
        const sel = String(a.id) === String(selectedId) ? "selected" : "";
        opts.push(`<option value="${escapeHtml(a.id)}" ${sel}>${escapeHtml(a.name)}</option>`);
    });
    selectEl.innerHTML = opts.join("");
}

export function getStoredIdSet(storageKey) {
    try {
        return new Set(JSON.parse(localStorage.getItem(storageKey) || "[]"));
    } catch {
        return new Set();
    }
}

export function saveStoredIdSet(storageKey, set) {
    localStorage.setItem(storageKey, JSON.stringify(Array.from(set)));
}

export function parseYouTubeUrl(url) {
    if (!url) return null;
    try {
        const parsed = new URL(url.trim());
        const host = parsed.hostname.toLowerCase();
        let videoId = null;

        if (host.includes("youtu.be")) {
            videoId = parsed.pathname.replace(/^\/+/, "").split("/")[0];
        } else if (host.includes("youtube.com") || host.includes("youtube-nocookie.com")) {
            if (parsed.pathname === "/watch") {
                videoId = parsed.searchParams.get("v");
            } else if (parsed.pathname.startsWith("/shorts/")) {
                videoId = parsed.pathname.split("/shorts/")[1].split("/")[0];
            } else if (parsed.pathname.startsWith("/embed/")) {
                videoId = parsed.pathname.split("/embed/")[1].split("/")[0];
            }
        }

        if (videoId && /^[A-Za-z0-9_-]{6,20}$/.test(videoId)) {
            return {
                videoId,
                embedUrl: `https://www.youtube.com/embed/${videoId}?rel=0`,
                thumbnailUrl: `https://img.youtube.com/vi/${videoId}/hqdefault.jpg`,
            };
        }
    } catch {
        return null;
    }
    return null;
}
