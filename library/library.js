// Excerpt — full-page library
//
// Opened from the popup in its own tab (library/library.html). It reads the
// same chrome.storage.local data as the popup and plays videos in an embedded
// YouTube player. The player is driven through YouTube's postMessage protocol
// (the "listening" / "command" messages the IFrame API uses under the hood),
// because MV3 extension pages can't load the remote iframe_api script.
//
// URL: library.html?v=<videoId>&b=<bookmarkId> opens a specific bookmark.

"use strict";

const YT_ORIGIN = "https://www.youtube.com";
const PLAYER_ID = "library-player";
const DEFAULT_SETTINGS = {
  markerColor: "yellow",
  showMarkers: true,
  showButton: true,
  theme: "system",
};

const state = {
  bookmarks: {},
  tags: {},
  videoTags: {},
  settings: { ...DEFAULT_SETTINGS },
  query: "",
  tagFilter: "all", // "all", "untagged", or a tag id
  videoId: null,
  bookmarkId: null,
  editing: false,
  editingId: null,
  editingVideoId: null,
};

// What the embedded player is showing, as far as we know
const player = {
  videoId: null,
  ready: false,
  currentTime: null,
  duration: null,
  listenTimer: null,
};

const els = {};

// ========================================
// Helpers
// ========================================

function el(tag, props = {}, ...children) {
  const node = document.createElement(tag);
  for (const [key, value] of Object.entries(props)) {
    if (value === null || value === undefined || value === false) continue;
    if (key === "className") node.className = value;
    else if (key.startsWith("on") && typeof value === "function") {
      node.addEventListener(key.slice(2).toLowerCase(), value);
    } else node.setAttribute(key, value === true ? "" : String(value));
  }
  for (const child of children.flat()) {
    if (child === null || child === undefined || child === false) continue;
    node.append(child instanceof Node ? child : String(child));
  }
  return node;
}

// Static, trusted icon markup only
const ICONS = {
  chevron: '<path d="m6 9 6 6 6-6"></path>',
  sun: '<circle cx="12" cy="12" r="4"></circle><path d="M12 2v2M12 20v2M4.93 4.93l1.41 1.41M17.66 17.66l1.41 1.41M2 12h2M20 12h2M6.34 17.66l-1.41 1.41M19.07 4.93l-1.41 1.41"></path>',
  moon: '<path d="M12 3a6 6 0 0 0 9 9 9 9 0 1 1-9-9Z"></path>',
};

function icon(name, size = 18, className = "") {
  const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
  svg.setAttribute("width", String(size));
  svg.setAttribute("height", String(size));
  svg.setAttribute("viewBox", "0 0 24 24");
  svg.setAttribute("fill", "none");
  svg.setAttribute("stroke", "currentColor");
  svg.setAttribute("stroke-width", "2");
  svg.setAttribute("stroke-linecap", "round");
  svg.setAttribute("stroke-linejoin", "round");
  svg.setAttribute("aria-hidden", "true");
  if (className) svg.setAttribute("class", className);
  svg.innerHTML = ICONS[name];
  return svg;
}

function formatTime(seconds) {
  const total = Math.max(0, Math.floor(seconds));
  const h = Math.floor(total / 3600);
  const m = Math.floor((total % 3600) / 60);
  const s = total % 60;
  const pad = (n) => String(n).padStart(2, "0");
  return h > 0 ? `${h}:${pad(m)}:${pad(s)}` : `${pad(m)}:${pad(s)}`;
}

function formatSpan(seconds) {
  const total = Math.round(seconds);
  const m = Math.floor(total / 60);
  const s = total % 60;
  if (m === 0) return `${s} s`;
  return s === 0 ? `${m} min` : `${m} min ${s} s`;
}

// Same rules as the popup: MM:SS or HH:MM:SS, seconds (and minutes when
// hours are given) 0–59. Returns null for anything else.
function parseTime(text) {
  const value = String(text || "").trim();
  if (!/^\d+(:\d{1,2}){1,2}$/.test(value)) return null;
  const parts = value.split(":").map(Number);
  if (parts[parts.length - 1] > 59) return null;
  if (parts.length === 3) {
    if (parts[1] > 59) return null;
    return parts[0] * 3600 + parts[1] * 60 + parts[2];
  }
  return parts[0] * 60 + parts[1];
}

function hasEnd(bookmark) {
  return typeof bookmark.endTime === "number" && bookmark.endTime > bookmark.startTime;
}

function timeLabel(bookmark) {
  return hasEnd(bookmark)
    ? `${formatTime(bookmark.startTime)} – ${formatTime(bookmark.endTime)}`
    : formatTime(bookmark.startTime);
}

// Same title/body split as the popup cards: a short first line is the
// title, a long first line means the note is one paragraph (body only).
function splitNotes(notes) {
  const text = String(notes ?? "").trim();
  if (!text) return { title: "", body: "", label: "Untitled bookmark" };
  const [first, ...rest] = text.split("\n");
  if (first.trim().length <= 60) {
    return { title: first.trim(), body: rest.join("\n").trim(), label: first.trim() };
  }
  return { title: "", body: text, label: text };
}

function plural(count, word) {
  return `${count} ${word}${count === 1 ? "" : "s"}`;
}

function formatDate(iso) {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "";
  return date.toLocaleDateString(undefined, { year: "numeric", month: "short", day: "numeric" });
}

function thumbnailUrl(videoId) {
  return `https://img.youtube.com/vi/${encodeURIComponent(videoId)}/mqdefault.jpg`;
}

function watchUrl(videoId, seconds) {
  return `https://www.youtube.com/watch?v=${encodeURIComponent(videoId)}&t=${Math.floor(seconds)}s`;
}

function showToast(message) {
  els.toast.textContent = message;
  els.toast.classList.add("is-visible");
  clearTimeout(showToast.timer);
  showToast.timer = setTimeout(() => els.toast.classList.remove("is-visible"), 2200);
}

// ========================================
// Data
// ========================================

// Videos with at least one bookmark, most recently bookmarked first
function getVideos() {
  return Object.entries(state.bookmarks || {})
    .filter(([, list]) => Array.isArray(list))
    .map(([videoId, list]) => {
      const bookmarks = list
        .filter((b) => b && typeof b.startTime === "number")
        .slice()
        .sort((a, b) => a.startTime - b.startTime);
      const latest = bookmarks.reduce(
        (acc, b) => (!acc || (Date.parse(b.createdAt) || 0) > (Date.parse(acc.createdAt) || 0) ? b : acc),
        null,
      );
      const tags = (state.videoTags[videoId] || []).map((id) => state.tags[id]).filter(Boolean);
      return {
        videoId,
        title: (latest && latest.videoTitle) || "Untitled video",
        bookmarks,
        lastBookmarked: latest ? Date.parse(latest.createdAt) || 0 : 0,
        tags,
      };
    })
    .filter((v) => v.bookmarks.length > 0)
    .sort((a, b) => b.lastBookmarked - a.lastBookmarked);
}

function findVideo(videos, videoId) {
  return videos.find((v) => v.videoId === videoId) || null;
}

function findBookmark(video, bookmarkId) {
  return video ? video.bookmarks.find((b) => b.id === bookmarkId) || null : null;
}

// Keep the selection pointing at something that exists
function ensureSelection(videos) {
  let video = findVideo(videos, state.videoId);
  if (!video) {
    video = videos[0] || null;
    state.videoId = video ? video.videoId : null;
  }
  if (video && !findBookmark(video, state.bookmarkId)) {
    state.bookmarkId = video.bookmarks[0].id;
  }
  if (!video) state.bookmarkId = null;
}

// Reads the latest bookmarks, applies the change, writes them back.
// Reading fresh avoids overwriting changes made in another tab.
async function updateStoredBookmarks(mutate) {
  const { bookmarks = {} } = await chrome.storage.local.get("bookmarks");
  const result = mutate(bookmarks);
  await chrome.storage.local.set({ bookmarks });
  state.bookmarks = bookmarks;
  return result;
}

// ========================================
// Player (YouTube embed over postMessage)
// ========================================

function postToPlayer(message) {
  const target = els.player.contentWindow;
  if (target) target.postMessage(JSON.stringify(message), YT_ORIGIN);
}

function playerCommand(func, args = []) {
  postToPlayer({ event: "command", func, args, id: PLAYER_ID, channel: "widget" });
}

// YouTube refuses to play embeds that arrive without a Referer header
// ("Video player configuration error", error 153), and extension pages
// don't send one. This session rule adds a Referer that identifies the
// extension, only for player frames this extension's own pages open.
const EMBED_REFERER_RULE_ID = 1001;

async function allowEmbedPlayback() {
  if (!chrome.declarativeNetRequest) return;
  // Equals chrome.runtime.id in Chrome; in Firefox the page host is a uuid
  const EXTENSION_HOST = new URL(chrome.runtime.getURL("")).host;
  try {
    await chrome.declarativeNetRequest.updateSessionRules({
      removeRuleIds: [EMBED_REFERER_RULE_ID],
      addRules: [
        {
          id: EMBED_REFERER_RULE_ID,
          priority: 1,
          action: {
            type: "modifyHeaders",
            requestHeaders: [
              {
                header: "referer",
                operation: "set",
                value: `https://${EXTENSION_HOST}.chromiumapp.org/`,
              },
            ],
          },
          condition: {
            urlFilter: "||youtube.com/embed/",
            resourceTypes: ["sub_frame"],
            initiatorDomains: [EXTENSION_HOST],
          },
        },
      ],
    });
  } catch (error) {
    console.error("Could not set up the YouTube player rule:", error);
  }
}

function loadPlayer(videoId, startSeconds, autoplay) {
  clearInterval(player.listenTimer);
  clearPlayerError();
  const start = Math.max(0, Math.floor(startSeconds) || 0);
  Object.assign(player, { videoId, ready: false, currentTime: start, duration: null });
  const params = new URLSearchParams({
    enablejsapi: "1",
    origin: location.origin,
    start: String(start),
    autoplay: autoplay ? "1" : "0",
    rel: "0",
    playsinline: "1",
  });
  els.player.src = `${YT_ORIGIN}/embed/${encodeURIComponent(videoId)}?${params}`;
  renderTimeline();
  updateLive();
}

// The embed only starts sending time updates after it hears "listening",
// so keep asking until it answers (same as the official IFrame API does).
function startListening() {
  clearInterval(player.listenTimer);
  let tries = 0;
  const ping = () => {
    if (player.ready || tries++ > 40) {
      clearInterval(player.listenTimer);
      return;
    }
    postToPlayer({ event: "listening", id: PLAYER_ID, channel: "widget" });
  };
  ping();
  player.listenTimer = setInterval(ping, 250);
}

function clearPlayerError() {
  const old = els.player.parentElement.querySelector(".player-error");
  if (old) old.remove();
  els.player.hidden = false;
}

// Embedding disabled / video unavailable (codes 2, 100, 101, 150)
function showPlayerError() {
  clearInterval(player.listenTimer);
  clearPlayerError();
  els.player.hidden = true;
  els.player.parentElement.append(
    el(
      "div",
      { className: "player-error", role: "alert" },
      el("p", {}, "This video can't be played here."),
      el(
        "a",
        {
          href: `https://www.youtube.com/watch?v=${encodeURIComponent(player.videoId)}`,
          target: "_blank",
          rel: "noopener",
        },
        "Watch on YouTube"
      )
    )
  );
}

function handlePlayerMessage(event) {
  if (event.origin !== YT_ORIGIN || event.source !== els.player.contentWindow) return;
  let data = event.data;
  if (typeof data === "string") {
    try {
      data = JSON.parse(data);
    } catch {
      return;
    }
  }
  if (!data || typeof data !== "object") return;

  if (data.event === "onReady") player.ready = true;
  if (data.event === "onError") {
    const code = Number(data.info);
    if ([2, 100, 101, 150].includes(code) && player.videoId) showPlayerError();
    return;
  }
  if ((data.event === "infoDelivery" || data.event === "initialDelivery") && data.info) {
    player.ready = true;
    const { currentTime, duration } = data.info;
    if (typeof currentTime === "number") player.currentTime = currentTime;
    if (typeof duration === "number" && duration > 0 && duration !== player.duration) {
      player.duration = duration;
      renderTimeline();
    }
  }
  updateLive();
}

function seekTo(rawSeconds) {
  const seconds = Math.max(0, rawSeconds || 0);
  if (player.ready) {
    playerCommand("seekTo", [seconds, true]);
    playerCommand("playVideo");
    player.currentTime = seconds;
    updateLive();
  } else {
    loadPlayer(player.videoId, seconds, true);
  }
}

// Make the player show the selected video (cued, not playing)
function syncPlayer() {
  if (!state.videoId) {
    if (player.videoId) {
      clearInterval(player.listenTimer);
      clearPlayerError();
      els.player.removeAttribute("src");
      Object.assign(player, { videoId: null, ready: false, currentTime: null, duration: null });
    }
    return;
  }
  if (player.videoId !== state.videoId) {
    const video = findVideo(getVideos(), state.videoId);
    const bookmark = findBookmark(video, state.bookmarkId);
    loadPlayer(state.videoId, bookmark ? bookmark.startTime : 0, false);
  }
}

// ========================================
// Selection
// ========================================

function updateUrl() {
  const params = new URLSearchParams();
  if (state.videoId) params.set("v", state.videoId);
  if (state.bookmarkId) params.set("b", state.bookmarkId);
  const query = params.toString();
  history.replaceState(null, "", query ? `?${query}` : location.pathname);
}

function selectBookmark(videoId, bookmarkId, { play = false } = {}) {
  const video = findVideo(getVideos(), videoId);
  const bookmark = findBookmark(video, bookmarkId);
  if (!bookmark) return;

  state.videoId = videoId;
  state.bookmarkId = bookmarkId;
  state.editing = false;

  if (play) {
    if (player.videoId === videoId) seekTo(bookmark.startTime);
    else loadPlayer(videoId, bookmark.startTime, true);
  }
  render();
}

function selectVideo(videoId) {
  if (videoId === state.videoId) return;
  const video = findVideo(getVideos(), videoId);
  if (video) selectBookmark(videoId, video.bookmarks[0].id);
}

// ========================================
// Rendering
// ========================================

function render() {
  const videos = getVideos();
  ensureSelection(videos);
  renderSidebar(videos);
  renderMain(videos);
  syncPlayer();
  updateUrl();
}

function matchesTagFilter(video) {
  if (state.tagFilter === "all") return true;
  if (state.tagFilter === "untagged") return video.tags.length === 0;
  return video.tags.some((tag) => tag.id === state.tagFilter);
}

// While searching, every matching video is expanded and shows only the
// bookmarks that match (or all of them when the title/tags match).
function visibleVideos(videos) {
  const q = state.query.trim().toLowerCase();
  return videos
    .filter(matchesTagFilter)
    .map((video) => {
      if (!q) {
        return { video, shown: video.bookmarks, expanded: video.videoId === state.videoId };
      }
      const headMatch = `${video.title} ${video.tags.map((t) => t.name).join(" ")}`
        .toLowerCase()
        .includes(q);
      const shown = headMatch
        ? video.bookmarks
        : video.bookmarks.filter((b) =>
            `${String(b.notes ?? "")} ${timeLabel(b)}`.toLowerCase().includes(q),
          );
      return headMatch || shown.length > 0 ? { video, shown, expanded: true } : null;
    })
    .filter(Boolean);
}

function renderSidebar(videos) {
  const totalBookmarks = videos.reduce((n, v) => n + v.bookmarks.length, 0);
  els.libraryCount.textContent = `${plural(videos.length, "video")} · ${plural(totalBookmarks, "bookmark")}`;

  // Tag filter chips
  const tags = Object.values(state.tags || {}).sort((a, b) => a.name.localeCompare(b.name));
  if (state.tagFilter !== "all" && state.tagFilter !== "untagged" && !state.tags[state.tagFilter]) {
    state.tagFilter = "all";
  }
  const chip = (id, name, color) =>
    el(
      "button",
      {
        type: "button",
        className: "tag-chip",
        "aria-pressed": String(state.tagFilter === id),
        onclick: () => {
          state.tagFilter = id;
          renderSidebar(getVideos());
        },
      },
      color ? el("span", { className: "tag-dot", style: `background:${color}`, "aria-hidden": "true" }) : null,
      name,
    );
  els.tagFilters.replaceChildren(
    chip("all", "All"),
    ...tags.map((tag) => chip(tag.id, tag.name, tag.color)),
    chip("untagged", "Untagged"),
  );

  // Video groups
  const rows = visibleVideos(videos);
  els.sidebarEmpty.hidden = rows.length > 0 || videos.length === 0;
  els.sidebarEmpty.textContent = state.query.trim()
    ? `No videos or notes match "${state.query.trim()}".`
    : "No videos have this tag.";

  els.videoList.replaceChildren(
    ...rows.map(({ video, shown, expanded }) => {
      const isOpen = expanded && shown.length > 0;
      const header = el(
        "button",
        {
          type: "button",
          className: "video-row",
          "aria-expanded": String(isOpen),
          onclick: () => selectVideo(video.videoId),
        },
        el("span", { className: "thumb", "aria-hidden": "true" }, el("img", { src: thumbnailUrl(video.videoId), alt: "", loading: "lazy" })),
        el(
          "span",
          { className: "video-row-text" },
          el("span", { className: "video-row-title" }, video.title),
          el("span", { className: "video-row-meta" }, plural(video.bookmarks.length, "bookmark")),
        ),
        icon("chevron", 18, "chevron"),
      );

      const list = isOpen
        ? el(
            "ol",
            { className: "bm-list", "aria-label": `Bookmarks in ${video.title}` },
            shown.map((bookmark) => {
              const current = video.videoId === state.videoId && bookmark.id === state.bookmarkId;
              return el(
                "li",
                {},
                el(
                  "button",
                  {
                    type: "button",
                    className: `bm-row${current ? " is-current" : ""}`,
                    "aria-current": current ? "true" : null,
                    onclick: () => selectBookmark(video.videoId, bookmark.id, { play: true }),
                  },
                  el("span", { className: "time-badge" }, timeLabel(bookmark)),
                  el("span", { className: "bm-row-label" }, splitNotes(bookmark.notes).label),
                ),
              );
            }),
          )
        : null;

      return el("section", { className: `video-group${isOpen ? " is-open" : ""}` }, header, list);
    }),
  );
}

function renderMain(videos) {
  const video = findVideo(videos, state.videoId);
  els.emptyState.hidden = Boolean(video);
  els.content.hidden = !video;
  if (!video) {
    document.title = "Library · Excerpt";
    return;
  }

  const bookmark = findBookmark(video, state.bookmarkId);
  const index = video.bookmarks.indexOf(bookmark);
  document.title = `${video.title} · Library`;

  // Video header
  els.videoTitle.textContent = video.title;
  els.videoMetaText.textContent = plural(video.bookmarks.length, "bookmark");
  els.videoTags.replaceChildren(
    ...video.tags.map((tag) =>
      el(
        "span",
        { className: "tag-pill" },
        el("span", { className: "tag-dot", style: `background:${tag.color}`, "aria-hidden": "true" }),
        tag.name,
      ),
    ),
  );
  els.openYoutube.href = watchUrl(video.videoId, bookmark.startTime);

  // Prev / next
  els.prevBtn.disabled = index <= 0;
  els.nextBtn.disabled = index >= video.bookmarks.length - 1;
  els.position.textContent = `Bookmark ${index + 1} of ${video.bookmarks.length}`;

  // Note panel header
  els.noteTime.textContent = timeLabel(bookmark);
  els.noteTime.setAttribute("aria-label", `Play from ${formatTime(bookmark.startTime)}`);
  els.noteTime.title = `Play from ${formatTime(bookmark.startTime)}`;
  const kind = hasEnd(bookmark) ? `Segment · ${formatSpan(bookmark.endTime - bookmark.startTime)}` : "Single moment";
  const saved = formatDate(bookmark.createdAt);
  els.noteMeta.textContent = saved ? `${kind} · Saved ${saved}` : kind;

  // Note view (left alone while the edit form is open)
  if (!state.editing) {
    const { title, body } = splitNotes(bookmark.notes);
    const empty = !title && !body;
    els.noteHeading.textContent = empty ? "Untitled bookmark" : title || `Note at ${formatTime(bookmark.startTime)}`;
    els.noteHeading.classList.toggle("visually-hidden", !empty && !title);
    els.noteBody.textContent = body;
    els.noteBody.hidden = !body;
    els.noteEmpty.hidden = !empty;
    els.noteView.hidden = false;
    els.noteForm.hidden = true;
    els.editBtn.hidden = false;
  }

  renderTimeline();
  updateLive();
}

// Bookmark markers under the player; needs the duration from the player
function renderTimeline() {
  const video = findVideo(getVideos(), state.videoId);
  const duration = player.videoId === state.videoId ? player.duration : null;
  els.timeline.hidden = !video || !duration;
  if (!video || !duration) return;

  els.timelineDuration.textContent = formatTime(duration);
  const markers = video.bookmarks.map((bookmark) => {
    const left = Math.min(100, (bookmark.startTime / duration) * 100);
    const segment = hasEnd(bookmark);
    const width = segment ? Math.max(0, Math.min(100 - left, ((bookmark.endTime - bookmark.startTime) / duration) * 100)) : 0;
    const label = `Jump to ${timeLabel(bookmark)}: ${splitNotes(bookmark.notes).label}`;
    return el("button", {
      type: "button",
      className: `marker${bookmark.id === state.bookmarkId ? " is-current" : ""}`,
      style: segment ? `left:${left}%;width:${width}%` : `left:calc(${left}% - 5px);width:10px`,
      "aria-label": label,
      title: label,
      onclick: () => selectBookmark(video.videoId, bookmark.id, { play: true }),
    });
  });
  els.timelineTrack.replaceChildren(els.timelinePlayhead, ...markers);
}

// Things that change while the video plays
function updateLive() {
  const known = player.ready && player.videoId === state.videoId && typeof player.currentTime === "number";
  els.addLabel.textContent = known ? `Add bookmark at ${formatTime(player.currentTime)}` : "Add bookmark";
  els.addBtn.disabled = !known;
  els.addBtn.title = known ? "" : "Waiting for the player to load";

  const showPlayhead = known && player.duration;
  els.timelinePlayhead.hidden = !showPlayhead;
  if (showPlayhead) {
    els.timelinePlayhead.style.left = `${Math.min(100, (player.currentTime / player.duration) * 100)}%`;
  }
}

// ========================================
// Theme (shared with the popup's settings)
// ========================================

function effectiveTheme() {
  const theme = state.settings.theme || "system";
  if (theme !== "system") return theme;
  return window.matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light";
}

function applyTheme() {
  document.documentElement.setAttribute("data-theme", state.settings.theme || "system");
  const dark = effectiveTheme() === "dark";
  const label = dark ? "Switch to light theme" : "Switch to dark theme";
  els.themeToggle.replaceChildren(icon(dark ? "sun" : "moon", 20));
  els.themeToggle.setAttribute("aria-label", label);
  els.themeToggle.title = label;
}

async function toggleTheme() {
  state.settings = { ...state.settings, theme: effectiveTheme() === "dark" ? "light" : "dark" };
  applyTheme();
  await chrome.storage.local.set({ settings: state.settings });
}

// ========================================
// Actions
// ========================================

function openEditor() {
  const video = findVideo(getVideos(), state.videoId);
  const bookmark = findBookmark(video, state.bookmarkId);
  if (!bookmark) return;
  state.editing = true;
  state.editingId = bookmark.id;
  state.editingVideoId = video.videoId;
  els.editStart.value = formatTime(bookmark.startTime);
  els.editEnd.value = hasEnd(bookmark) ? formatTime(bookmark.endTime) : "";
  els.editNotes.value = String(bookmark.notes ?? "");
  els.formError.hidden = true;
  els.noteView.hidden = true;
  els.noteForm.hidden = false;
  els.editBtn.hidden = true;
  els.editNotes.focus();
}

function closeEditor() {
  state.editing = false;
  render();
  els.editBtn.focus();
}

function showFormError(message, input) {
  els.formError.textContent = message;
  els.formError.hidden = false;
  if (input) input.focus();
}

async function saveEditor(event) {
  event.preventDefault();
  const start = parseTime(els.editStart.value);
  const endText = els.editEnd.value.trim();
  const end = endText ? parseTime(endText) : null;

  if (start === null) return showFormError("Start time should look like 12:34 or 1:02:34.", els.editStart);
  if (endText && end === null) return showFormError("End time should look like 12:34 or 1:02:34, or leave it empty.", els.editEnd);
  if (end !== null && end <= start) return showFormError("End time must be after the start time.", els.editEnd);

  const videoId = state.editingVideoId;
  const bookmarkId = state.editingId;
  if (!videoId || !bookmarkId) return;
  try {
    await updateStoredBookmarks((all) => {
      const list = all[videoId];
      const bookmark = Array.isArray(list) ? list.find((b) => b.id === bookmarkId) : null;
      if (!bookmark) throw new Error("This bookmark no longer exists.");
      bookmark.startTime = start;
      bookmark.notes = els.editNotes.value.trim();
      if (end !== null) bookmark.endTime = end;
      else delete bookmark.endTime;
      list.sort((a, b) => a.startTime - b.startTime);
    });
  } catch (error) {
    return showFormError(error.message || "Could not save the bookmark.");
  }
  state.editing = false;
  render();
  showToast("Bookmark saved");
  els.editBtn.focus();
}

async function addBookmark() {
  const video = findVideo(getVideos(), state.videoId);
  if (!video || !player.ready || typeof player.currentTime !== "number") return;
  const start = Math.floor(player.currentTime);

  const id = await updateStoredBookmarks((all) => {
    const list = Array.isArray(all[video.videoId]) ? all[video.videoId] : (all[video.videoId] = []);
    // Same rule as the popup: one bookmark per second of video
    const existing = list.find((b) => Math.abs(b.startTime - start) < 1);
    if (existing) return existing.id;
    const bookmark = {
      id: `bookmark_${Date.now()}_${Math.random().toString(36).slice(2, 11)}`,
      videoId: video.videoId,
      videoTitle: video.title,
      startTime: start,
      notes: "",
      createdAt: new Date().toISOString(),
    };
    list.push(bookmark);
    list.sort((a, b) => a.startTime - b.startTime);
    return bookmark.id;
  });

  selectBookmark(video.videoId, id);
  openEditor();
}

function confirmDelete() {
  return new Promise((resolve) => {
    const dialog = els.confirmDialog;
    dialog.returnValue = "";
    dialog.addEventListener("close", () => resolve(dialog.returnValue === "confirm"), { once: true });
    dialog.showModal();
  });
}

async function deleteBookmark() {
  const { videoId, bookmarkId } = state;
  const video = findVideo(getVideos(), videoId);
  if (!video || !(await confirmDelete())) return;

  const index = video.bookmarks.findIndex((b) => b.id === bookmarkId);
  const neighbour = video.bookmarks[index + 1] || video.bookmarks[index - 1] || null;

  await updateStoredBookmarks((all) => {
    if (!Array.isArray(all[videoId])) return;
    all[videoId] = all[videoId].filter((b) => b.id !== bookmarkId);
    if (all[videoId].length === 0) delete all[videoId];
  });

  // Drop the video's tag links once its last bookmark is gone
  if (!neighbour && state.videoTags[videoId]) {
    delete state.videoTags[videoId];
    await chrome.storage.local.set({ videoTags: state.videoTags });
  }

  state.editing = false;
  state.bookmarkId = neighbour ? neighbour.id : null;
  if (!neighbour) state.videoId = null; // fall back to the next video
  render();
  showToast("Bookmark deleted");
}

async function copyLink() {
  const video = findVideo(getVideos(), state.videoId);
  const bookmark = findBookmark(video, state.bookmarkId);
  if (!bookmark) return;
  try {
    await navigator.clipboard.writeText(watchUrl(video.videoId, bookmark.startTime));
    showToast("Link copied");
  } catch {
    showToast("Could not copy the link");
  }
}

function stepBookmark(direction) {
  const video = findVideo(getVideos(), state.videoId);
  if (!video) return;
  const index = video.bookmarks.findIndex((b) => b.id === state.bookmarkId);
  const next = video.bookmarks[index + direction];
  if (next) selectBookmark(video.videoId, next.id, { play: true });
}

// ========================================
// Init
// ========================================

function cacheElements() {
  const byId = (id) => document.getElementById(id);
  Object.assign(els, {
    searchInput: byId("search-input"),
    themeToggle: byId("theme-toggle"),
    libraryCount: byId("library-count"),
    tagFilters: byId("tag-filters"),
    sidebarEmpty: byId("sidebar-empty"),
    videoList: byId("video-list"),
    content: byId("content"),
    emptyState: byId("empty-state"),
    videoTitle: byId("video-title"),
    videoMetaText: byId("video-meta-text"),
    videoTags: byId("video-tags"),
    openYoutube: byId("open-youtube"),
    player: byId("player"),
    timeline: byId("timeline"),
    timelineTrack: byId("timeline-track"),
    timelinePlayhead: byId("timeline-playhead"),
    timelineDuration: byId("timeline-duration"),
    prevBtn: byId("prev-btn"),
    nextBtn: byId("next-btn"),
    position: byId("position"),
    addBtn: byId("add-btn"),
    addLabel: byId("add-label"),
    noteTime: byId("note-time"),
    noteMeta: byId("note-meta"),
    editBtn: byId("edit-btn"),
    copyBtn: byId("copy-btn"),
    deleteBtn: byId("delete-btn"),
    noteView: byId("note-view"),
    noteHeading: byId("note-heading"),
    noteBody: byId("note-body"),
    noteEmpty: byId("note-empty"),
    noteForm: byId("note-form"),
    editStart: byId("edit-start"),
    editEnd: byId("edit-end"),
    editNotes: byId("edit-notes"),
    formError: byId("form-error"),
    cancelEdit: byId("cancel-edit"),
    confirmDialog: byId("confirm-dialog"),
    toast: byId("toast"),
  });
}

function bindEvents() {
  els.searchInput.addEventListener("input", () => {
    state.query = els.searchInput.value;
    renderSidebar(getVideos());
  });
  els.themeToggle.addEventListener("click", toggleTheme);
  els.prevBtn.addEventListener("click", () => stepBookmark(-1));
  els.nextBtn.addEventListener("click", () => stepBookmark(1));
  els.addBtn.addEventListener("click", addBookmark);
  els.noteTime.addEventListener("click", () => {
    const bookmark = findBookmark(findVideo(getVideos(), state.videoId), state.bookmarkId);
    if (bookmark) seekTo(bookmark.startTime);
  });
  els.editBtn.addEventListener("click", openEditor);
  els.cancelEdit.addEventListener("click", closeEditor);
  els.noteForm.addEventListener("submit", saveEditor);
  els.noteForm.addEventListener("keydown", (event) => {
    if (event.key === "Escape") {
      event.preventDefault();
      closeEditor();
    }
  });
  els.copyBtn.addEventListener("click", copyLink);
  els.deleteBtn.addEventListener("click", deleteBookmark);

  els.player.addEventListener("load", () => {
    if (els.player.getAttribute("src")) startListening();
  });
  window.addEventListener("message", handlePlayerMessage);

  window.matchMedia("(prefers-color-scheme: dark)").addEventListener("change", applyTheme);

  // Stay in sync with changes from the popup or a YouTube tab
  chrome.storage.onChanged.addListener((changes, area) => {
    if (area !== "local") return;
    let changed = false;
    for (const key of ["bookmarks", "tags", "videoTags"]) {
      if (changes[key]) {
        state[key] = changes[key].newValue || {};
        changed = true;
      }
    }
    if (changes.settings) {
      state.settings = { ...DEFAULT_SETTINGS, ...(changes.settings.newValue || {}) };
      applyTheme();
    }
    if (changed && state.editing) {
      const list = state.bookmarks[state.editingVideoId];
      const exists = Array.isArray(list) && list.some((b) => b.id === state.editingId);
      if (!exists) {
        state.editing = false;
        state.editingId = null;
        state.editingVideoId = null;
        showToast("This bookmark was deleted elsewhere.");
      }
    }
    if (changed) render();
  });
}

async function init() {
  cacheElements();
  const data = await chrome.storage.local.get(["bookmarks", "tags", "videoTags", "settings"]);
  state.bookmarks = data.bookmarks || {};
  state.tags = data.tags || {};
  state.videoTags = data.videoTags || {};
  state.settings = { ...DEFAULT_SETTINGS, ...(data.settings || {}) };

  const params = new URLSearchParams(location.search);
  state.videoId = params.get("v");
  state.bookmarkId = params.get("b");

  applyTheme();
  bindEvents();
  await allowEmbedPlayback(); // before the first player frame loads
  render();
}

document.addEventListener("DOMContentLoaded", init);
