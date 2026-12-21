const STORAGE_KEY = "thelow-dungeon-index-v1";
const WIKI_URL = "https://wikiwiki.jp/thelow/";
const THELOW_MAP_URL = "https://thelow.eximradar.jp/";

const seedDungeons = [
  {
    id: "dragon-valley",
    name: "ドラゴンの谷",
    difficulty: "上級",
    level: null,
    x: null, y: null, z: null,
    location: "",
    drops: "",
    strategy: "灯台の部屋で看板鍵を使用。勇者の証を使うと全員テレポート可能。",
    sourceUrl: WIKI_URL,
    updatedAt: "2026-08-07"
  },
  {
    id: "lux-tenebrae",
    name: "輝煌の残滓",
    difficulty: "最上級",
    level: 68,
    x: null, y: null, z: null,
    location: "",
    drops: "",
    strategy: "Lux et Tenebrae の光Exルート。",
    sourceUrl: WIKI_URL,
    updatedAt: "2026-08-07"
  },
  {
    id: "adrian-castle",
    name: "エイドリアン城",
    difficulty: "不明",
    level: null,
    x: null, y: null, z: null,
    location: "ノーブルサールのルクラから開始",
    drops: "報酬部屋に鉱石が追加",
    strategy: "The Darkness of Kerogelos（ストーリー）の舞台。",
    sourceUrl: WIKI_URL,
    updatedAt: "2026-08-07"
  }
];

let dungeons = loadDungeons();
let mapTarget = { name: "現在地", x: -105, y: 64, z: -769, zoom: 1 };

const elements = {
  list: document.querySelector("#dungeonList"),
  summary: document.querySelector("#resultSummary"),
  search: document.querySelector("#searchInput"),
  difficulty: document.querySelector("#difficultyFilter"),
  sort: document.querySelector("#sortSelect"),
  map: document.querySelector("#map"),
  dialog: document.querySelector("#dungeonDialog"),
  form: document.querySelector("#dungeonForm")
};

function loadDungeons() {
  try {
    const saved = JSON.parse(localStorage.getItem(STORAGE_KEY));
    const wiki = Array.isArray(window.THELOW_WIKI_DUNGEONS)
      ? window.THELOW_WIKI_DUNGEONS
      : seedDungeons;
    const normalizeCoordinates = (dungeon) => {
      if (dungeon.x != null && dungeon.z != null) return dungeon;
      const match = String(dungeon.location || "").match(
        /^\s*(-?\d+)[,\s]+(-?\d+)[,\s]+(-?\d+)/
      );
      if (!match) return dungeon;
      return {
        ...dungeon,
        x: Number(match[1]),
        y: Number(match[2]),
        z: Number(match[3])
      };
    };

    if (!Array.isArray(saved) || saved.length === 0) {
      const normalizedWiki = wiki.map(normalizeCoordinates);
      localStorage.setItem(STORAGE_KEY, JSON.stringify(normalizedWiki));
      return normalizedWiki;
    }

    const normalizedSaved = saved.map(normalizeCoordinates);
    const savedById = new Map(normalizedSaved.map((dungeon) => [dungeon.id, dungeon]));
    const savedByName = new Map(normalizedSaved.map((dungeon) => [dungeon.name, dungeon]));
    const merged = wiki.map(normalizeCoordinates).map((dungeon) =>
      savedById.get(dungeon.id) || savedByName.get(dungeon.name) || dungeon
    );
    const wikiNames = new Set(wiki.map((dungeon) => dungeon.name));
    const manual = normalizedSaved.filter((dungeon) =>
      !dungeon.id?.startsWith("wiki-") &&
      !wikiNames.has(dungeon.name)
    );
    const result = [...merged, ...manual];
    localStorage.setItem(STORAGE_KEY, JSON.stringify(result));
    return result;
  } catch {
    return Array.isArray(window.THELOW_WIKI_DUNGEONS)
      ? window.THELOW_WIKI_DUNGEONS
      : seedDungeons;
  }
}

function saveDungeons() {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(dungeons));
  fetch("/api/dungeons", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(dungeons)
  }).catch(() => {});
}

function escapeHtml(value) {
  const node = document.createElement("span");
  node.textContent = value ?? "";
  return node.innerHTML;
}

function setMapTarget(name, x, y, z, zoom = mapTarget.zoom) {
  mapTarget = { name, x: Number(x), y: Number(y) || 64, z: Number(z), zoom };
  document.querySelector("#mapDestinationName").textContent = name;
  document.querySelector("#mapDestinationCoords").textContent =
    `表示位置: ${mapTarget.x}, ${mapTarget.y}, ${mapTarget.z}`;
  document.querySelector("#thelowMap").src =
    getMapUrl(mapTarget.x, mapTarget.y, mapTarget.z, mapTarget.zoom);
}

function getMapUrl(x, y, z, zoom = 1) {
  return `${THELOW_MAP_URL}?worldname=thelow&mapname=Over%20World&zoom=${zoom}&x=${encodeURIComponent(x)}&y=${encodeURIComponent(y)}&z=${encodeURIComponent(z)}`;
}

function parseMapPosition(url) {
  if (!url) return null;
  try {
    const position = new URL(url).searchParams;
    const x = Number(position.get("x"));
    const z = Number(position.get("z"));
    return Number.isFinite(x) && Number.isFinite(z) ? { x, z } : null;
  } catch {
    return null;
  }
}

function getNearestTownCandidates(dungeon, limit = 2) {
  if (dungeon.x == null || dungeon.z == null ||
      !Array.isArray(window.THELOW_TOWN_MARKERS)) return [];

  return window.THELOW_TOWN_MARKERS
    .map((town) => ({
      ...town,
      distance: Math.round(Math.hypot(
        Number(dungeon.x) - town.x,
        Number(dungeon.z) - town.z
      ))
    }))
    .sort((a, b) => a.distance - b.distance)
    .slice(0, limit);
}

function findNearestTown() {
  const x = Number(document.querySelector("#playerX").value);
  const z = Number(document.querySelector("#playerZ").value);
  if (!Number.isFinite(x) || !Number.isFinite(z)) return null;

  const candidates = Array.isArray(window.THELOW_TOWN_MARKERS)
    ? window.THELOW_TOWN_MARKERS
    : [];
  if (!candidates.length) return null;

  return candidates
    .map((town) => ({
      ...town,
      distance: Math.round(Math.hypot(x - town.x, z - town.z))
    }))
    .sort((a, b) => a.distance - b.distance)[0];
}

function getFilteredDungeons() {
  const query = elements.search.value.trim().toLowerCase();
  const difficulty = elements.difficulty.value;
  const filtered = dungeons.filter((dungeon) => {
    const searchable = [dungeon.name, dungeon.location, dungeon.drops, dungeon.strategy]
      .join(" ")
      .toLowerCase();
    return (!query || searchable.includes(query))
      && (!difficulty || dungeon.difficulty === difficulty);
  });

  return filtered.sort((a, b) => {
    if (elements.sort.value === "level") {
      return (a.level ?? 999) - (b.level ?? 999);
    }
    if (elements.sort.value === "updated") {
      return (b.updatedAt || "").localeCompare(a.updatedAt || "");
    }
    return (a.name || "").localeCompare(b.name || "", "ja");
  });
}

function render() {
  const filtered = getFilteredDungeons();
  elements.summary.textContent = `${filtered.length}件 / 登録済み${dungeons.length}件`;

  elements.list.innerHTML = filtered.map((dungeon) => `
    <article class="card">
      <div class="card-header">
        <h3>${escapeHtml(dungeon.name)}</h3>
        <span class="badge">${escapeHtml(dungeon.difficulty || "不明")}</span>
      </div>
      <div class="meta">
        ${dungeon.level ? `<span>推奨 Lv.${escapeHtml(dungeon.level)}</span>` : "<span>推奨Lv.未設定</span>"}
        ${dungeon.x != null ? `<span>X:${escapeHtml(dungeon.x)} Y:${escapeHtml(dungeon.y)} Z:${escapeHtml(dungeon.z)}</span>` : "<span>座標未設定</span>"}
      </div>
      ${dungeon.location ? `<p><strong>場所:</strong> ${escapeHtml(dungeon.location)}</p>` : ""}
      ${(() => {
        if (dungeon.x != null && dungeon.z != null) {
          const towns = getNearestTownCandidates(dungeon, 2);
          if (towns.length) {
            return `<p><strong>最寄りの街:</strong> ${towns.map((town) =>
              `${escapeHtml(town.name)}（約${town.distance}ブロック）`
            ).join(" / ")}</p>`;
          }
        }
        if (dungeon.nearestTownName) {
          return `<p><strong>最寄りの街:</strong> ${escapeHtml(dungeon.nearestTownName)}${dungeon.townDistance != null ? `（約${escapeHtml(dungeon.townDistance)}ブロック）` : ""}</p>`;
        }
        return "";
      })()}
      ${dungeon.drops ? `<p><strong>報酬:</strong> ${escapeHtml(dungeon.drops)}</p>` : ""}
      ${dungeon.strategy ? `<p><strong>攻略:</strong> ${escapeHtml(dungeon.strategy)}</p>` : ""}
      <div class="card-actions">
        ${dungeon.sourceUrl ? `<a href="${escapeHtml(dungeon.sourceUrl)}" target="_blank" rel="noreferrer">情報源を開く</a>` : "<span></span>"}
        ${dungeon.x != null && dungeon.z != null ? `<button type="button" class="map-link" data-map-name="${escapeHtml(dungeon.name)}" data-map-x="${escapeHtml(dungeon.x)}" data-map-y="${escapeHtml(dungeon.y ?? 64)}" data-map-z="${escapeHtml(dungeon.z)}">公式マップで見る</button>` : "<span></span>"}
        <button type="button" data-edit="${escapeHtml(dungeon.id)}">編集</button>
      </div>
    </article>
  `).join("") || '<p class="result-summary">該当するダンジョンはありません。</p>';

  document.querySelectorAll("[data-edit]").forEach((button) => {
    button.addEventListener("click", () => openDialog(button.dataset.edit));
  });
  document.querySelectorAll("[data-map-name]").forEach((button) => {
    button.addEventListener("click", () => setMapTarget(
      button.dataset.mapName,
      button.dataset.mapX,
      button.dataset.mapY,
      button.dataset.mapZ
    ));
  });
  renderMap(filtered);
}

function renderMap(filtered) {
  elements.map.innerHTML = "";
  const points = filtered.filter((dungeon) =>
    dungeon.x !== null && dungeon.x !== undefined &&
    dungeon.z !== null && dungeon.z !== undefined &&
    Number.isFinite(Number(dungeon.x)) &&
    Number.isFinite(Number(dungeon.z))
  );

  if (!points.length) {
    elements.map.innerHTML = '<p class="map-note" style="position:absolute;left:12px;bottom:8px">座標付きデータがありません</p>';
    return;
  }

  const xs = points.map((point) => Number(point.x));
  const zs = points.map((point) => Number(point.z));
  const minX = Math.min(...xs);
  const maxX = Math.max(...xs);
  const minZ = Math.min(...zs);
  const maxZ = Math.max(...zs);
  const rangeX = maxX - minX || 1;
  const rangeZ = maxZ - minZ || 1;

  points.forEach((dungeon) => {
    const point = document.createElement("button");
    point.type = "button";
    point.className = "map-point";
    point.dataset.label = dungeon.name;
    point.title = `${dungeon.name} (${dungeon.x}, ${dungeon.y ?? "?"}, ${dungeon.z})`;
    point.style.left = `${10 + ((Number(dungeon.x) - minX) / rangeX) * 80}%`;
    point.style.top = `${10 + ((Number(dungeon.z) - minZ) / rangeZ) * 80}%`;
    point.addEventListener("click", () => {
      setMapTarget(dungeon.name, dungeon.x, dungeon.y, dungeon.z);
    });
    elements.map.appendChild(point);
  });
}

function openDialog(id = null) {
  const dungeon = id ? dungeons.find((item) => item.id === id) : null;
  document.querySelector("#dialogTitle").textContent = dungeon ? "ダンジョンを編集" : "ダンジョンを追加";
  document.querySelector("#dungeonId").value = dungeon?.id || "";
  document.querySelector("#name").value = dungeon?.name || "";
  document.querySelector("#difficulty").value = dungeon?.difficulty || "不明";
  document.querySelector("#level").value = dungeon?.level ?? "";
  document.querySelector("#x").value = dungeon?.x ?? "";
  document.querySelector("#y").value = dungeon?.y ?? "";
  document.querySelector("#z").value = dungeon?.z ?? "";
  document.querySelector("#location").value = dungeon?.location || "";
  document.querySelector("#nearestTownName").value = dungeon?.nearestTownName || "";
  document.querySelector("#townDistance").value = dungeon?.townDistance ?? "";
  document.querySelector("#townMapUrl").value = dungeon?.townMapUrl || "";
  document.querySelector("#drops").value = dungeon?.drops || "";
  document.querySelector("#strategy").value = dungeon?.strategy || "";
  document.querySelector("#sourceUrl").value = dungeon?.sourceUrl || WIKI_URL;
  document.querySelector("#deleteButton").style.display = dungeon ? "block" : "none";
  elements.dialog.showModal();
}

function closeDialog() {
  elements.dialog.close();
}

elements.form.addEventListener("submit", (event) => {
  event.preventDefault();
  const id = document.querySelector("#dungeonId").value;
  const toOptionalNumber = (value) => {
    const number = Number(value);
    return value === "" || !Number.isFinite(number) ? null : number;
  };

  const updated = {
    id: id || (crypto.randomUUID ? crypto.randomUUID() : `dungeon-${Date.now()}`),
    name: document.querySelector("#name").value.trim(),
    difficulty: document.querySelector("#difficulty").value,
    level: toOptionalNumber(document.querySelector("#level").value),
    x: toOptionalNumber(document.querySelector("#x").value),
    y: toOptionalNumber(document.querySelector("#y").value),
    z: toOptionalNumber(document.querySelector("#z").value),
    location: document.querySelector("#location").value.trim(),
    nearestTownName: document.querySelector("#nearestTownName").value.trim(),
    townDistance: toOptionalNumber(document.querySelector("#townDistance").value),
    townMapUrl: document.querySelector("#townMapUrl").value.trim(),
    drops: document.querySelector("#drops").value.trim(),
    strategy: document.querySelector("#strategy").value.trim(),
    sourceUrl: document.querySelector("#sourceUrl").value.trim(),
    updatedAt: new Date().toISOString().slice(0, 10)
  };

  if (!updated.name) return;

  if (id) {
    dungeons = dungeons.map((dungeon) => dungeon.id === id ? updated : dungeon);
  } else {
    dungeons = [...dungeons, updated];
  }

  saveDungeons();
  closeDialog();
  render();

  if ("serviceWorker" in navigator) {
    navigator.serviceWorker.register("./sw.js").catch(() => {});
  }
});

document.querySelector("#deleteButton").addEventListener("click", () => {
  const id = document.querySelector("#dungeonId").value;
  if (!id) return;
  dungeons = dungeons.filter((dungeon) => dungeon.id !== id);
  saveDungeons();
  closeDialog();
  render();
});

document.querySelector("#addButton").addEventListener("click", () => openDialog());
document.querySelector("#closeDialogButton").addEventListener("click", closeDialog);
document.querySelector("#resetMapButton").addEventListener("click", () => {
  elements.search.value = "";
  elements.difficulty.value = "";
  document.querySelector("#playerX").value = "";
  document.querySelector("#playerZ").value = "";
  document.querySelector("#nearestTown").textContent = "現在地を入力すると最寄りの街を表示します。";
  setMapTarget("現在地", -105, 64, -769, 1);
  render();
});

function updateNearestTown() {
  const xInput = document.querySelector("#playerX");
  const zInput = document.querySelector("#playerZ");
  const nearest = findNearestTown();
  const display = document.querySelector("#nearestTown");

  if (!xInput.value || !zInput.value) {
    display.textContent = "現在地を入力すると最寄りの街を表示します。";
  } else if (!nearest) {
    display.textContent = "公式マップの街マーカーを読み込めませんでした。";
  } else {
    display.innerHTML =
      `最寄りの街: <button type="button" class="nearest-town-link" data-town-x="${nearest.x}" data-town-y="${nearest.y}" data-town-z="${nearest.z}">${escapeHtml(nearest.name)}</button>` +
      `（約${nearest.distance}ブロック）`;
    display.querySelector("[data-town-x]").addEventListener("click", (event) => {
      const button = event.currentTarget;
      setMapTarget(
        `街: ${nearest.name}`,
        button.dataset.townX,
        button.dataset.townY,
        button.dataset.townZ
      );
    });
  }
}

["playerX", "playerZ"].forEach((id) => {
  document.querySelector(`#${id}`).addEventListener("input", updateNearestTown);
});

document.querySelector("#showCurrentLocation").addEventListener("click", () => {
  const x = document.querySelector("#playerX").value;
  const z = document.querySelector("#playerZ").value;
  if (x === "" || z === "") {
    updateNearestTown();
    return;
  }
  setMapTarget("現在地", Number(x), 64, Number(z));
  updateNearestTown();
});

document.querySelectorAll("[data-map-zoom]").forEach((button) => {
  button.addEventListener("click", () => {
    const zoomChange = button.dataset.mapZoom === "in" ? 1 : -1;
    mapTarget.zoom = Math.min(5, Math.max(-2, mapTarget.zoom + zoomChange));
    setMapTarget(mapTarget.name, mapTarget.x, mapTarget.y, mapTarget.z, mapTarget.zoom);
  });
});

document.querySelector("#importWikiButton").addEventListener("click", () => {
  if (!Array.isArray(window.THELOW_WIKI_DUNGEONS)) return;
  const existingByName = new Map(dungeons.map((dungeon) => [dungeon.name, dungeon]));
  const wikiNames = new Set(window.THELOW_WIKI_DUNGEONS.map((dungeon) => dungeon.name));
  const imported = window.THELOW_WIKI_DUNGEONS.map((dungeon) =>
    existingByName.get(dungeon.name) || dungeon
  );
  const manual = dungeons.filter((dungeon) =>
    !dungeon.id?.startsWith("wiki-") &&
    !wikiNames.has(dungeon.name)
  );
  dungeons = [...imported, ...manual];
  saveDungeons();
  render();
});

document.querySelector("#exportDataButton").addEventListener("click", () => {
  const blob = new Blob([JSON.stringify(dungeons, null, 2)], {
    type: "application/json"
  });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = "thelow-dungeons.json";
  link.click();
  URL.revokeObjectURL(url);
});

document.querySelector("#importDataButton").addEventListener("click", () => {
  document.querySelector("#importDataFile").click();
});

document.querySelector("#importDataFile").addEventListener("change", async (event) => {
  const file = event.target.files?.[0];
  if (!file) return;
  try {
    const imported = JSON.parse(await file.text());
    if (!Array.isArray(imported)) throw new Error("JSON array required");
    dungeons = imported;
    saveDungeons();
    render();
  } catch (error) {
    alert("編集データの読み込みに失敗しました: " + error.message);
  } finally {
    event.target.value = "";
  }
});

document.querySelector("#dungeonList").addEventListener("click", (event) => {
  const mapButton = event.target.closest("[data-map-name]");
  if (mapButton) {
    setMapTarget(
      mapButton.dataset.mapName,
      mapButton.dataset.mapX,
      mapButton.dataset.mapY,
      mapButton.dataset.mapZ
    );
  }
});

[elements.search, elements.difficulty, elements.sort].forEach((element) => {
  element.addEventListener("input", render);
  element.addEventListener("change", render);
});

elements.dialog.addEventListener("click", (event) => {
  if (event.target === elements.dialog) closeDialog();
});

render();

async function loadSharedDungeons() {
  try {
    const response = await fetch("/api/dungeons", { cache: "no-store" });
    if (!response.ok) return;
    const shared = await response.json();
    if (Array.isArray(shared) && shared.length > 0) {
      dungeons = shared;
      localStorage.setItem(STORAGE_KEY, JSON.stringify(dungeons));
      render();
    } else {
      saveDungeons();
    }
  } catch {
    // The file page remains usable with browser-local storage.
  }
}

loadSharedDungeons();
