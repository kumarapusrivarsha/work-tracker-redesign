const STATUS_LABELS = {
  todo: "To do",
  in_progress: "In progress",
  client_review: "Client review",
  blocked: "Blocked",
  done: "Done",
};

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

function formatDue(iso) {
  const [, month, day] = iso.split("-").map(Number);
  return `${MONTHS[month - 1]} ${day}`;
}

function escapeHtml(text) {
  return String(text).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
}

function statusBoardItem(item, today) {
  const overdue = item.status !== "done" && item.due < today;
  return `
    <article class="status-item">
      <div class="status-item-top">
        <span class="id">${escapeHtml(item.id)}</span>
        <span class="due ${overdue ? "is-overdue" : ""}">${formatDue(item.due)}</span>
      </div>
      <h3>${escapeHtml(item.title)}</h3>
      <p>${escapeHtml(item.client)} · ${escapeHtml(item.brand)}</p>
      <div class="status-item-meta">
        <span class="priority ${item.priority}">${escapeHtml(item.priority)}</span>
        <span>${item.owners.map(escapeHtml).join(" · ")}</span>
      </div>
    </article>`;
}

function renderRow(item, today) {
  const done = item.status === "done";
  const overdue = !done && item.due < today;
  return `
    <tr class="${done ? "is-done" : ""}">
      <td class="id" data-label="ID"><span class="cell-text">${escapeHtml(item.id)}</span></td>
      <td class="title"><span class="cell-text">${escapeHtml(item.title)}</span></td>
      <td class="client" data-label="Client"><span class="cell-text">${escapeHtml(item.client)}</span></td>
      <td class="brand-cell" data-label="Brand"><span class="cell-text">${escapeHtml(item.brand)}</span></td>
      <td class="type" data-label="Type"><span class="cell-text">${escapeHtml(item.type)}</span></td>
      <td class="status-cell" data-label="Status"><span class="status ${item.status}">${STATUS_LABELS[item.status]}</span></td>
      <td class="priority-cell" data-label="Priority"><span class="priority ${item.priority}">${escapeHtml(item.priority)}</span></td>
      <td class="owners" data-label="Owners"><span class="cell-text">${item.owners.map(escapeHtml).join(" · ")}</span></td>
      <td class="due ${overdue ? "is-overdue" : ""}" data-label="Due"><span class="cell-text">${formatDue(item.due)}</span></td>
    </tr>`;
}

async function main() {
  const res = await fetch("data/work-items.json");
  if (!res.ok) throw new Error(`Could not load work data (${res.status})`);
  const data = await res.json();
  const today = data.today;
  const state = new URLSearchParams(location.search).get("state");
  let items = data.items;
  if (state === "empty") items = [];
  if (state === "5x") {
    items = Array.from({ length: 5 }, (_, copy) =>
      data.items.map((item) => ({ ...item, id: `${item.id}-${copy + 1}` }))
    ).flat();
  }

  const clients = [...new Set(data.items.map((i) => i.client))].sort();
  const activeClients = [...new Set(items.map((i) => i.client))];
  document.getElementById("subtitle").textContent = `${items.length} items across ${activeClients.length} clients`;
  document.getElementById("today-badge").textContent =
    `Work date · ${new Intl.DateTimeFormat("en", { day: "numeric", month: "short", year: "numeric" }).format(new Date(`${today}T12:00:00`))}`;
  document.getElementById("client-filter").innerHTML =
    `<option value="">All clients</option>` +
    clients
    .map((c) => `<option value="${escapeHtml(c)}">${escapeHtml(c)}</option>`)
    .join("");

  let selected = null;

  function filteredItems() {
    const search = document.getElementById("search").value.trim().toLowerCase();
    const client = document.getElementById("client-filter").value;
    const status = document.getElementById("status-filter").value;
    const priority = document.getElementById("priority-filter").value;
    return items.filter((item) => {
      const matchesSearch = !search || item.title.toLowerCase().includes(search) || item.id.toLowerCase().includes(search);
      return matchesSearch &&
        (!client || item.client === client) &&
        (!status || item.status === status) &&
        (!priority || item.priority === priority);
    });
  }

  function render() {
    const base = filteredItems();
    const open = base.filter((i) => i.status !== "done");
    const visibleGroups = {
      "Late": open.filter((i) => i.due < today),
      "Blocked": open.filter((i) => i.status === "blocked"),
      "Due today": open.filter((i) => i.due === today),
    };
    document.getElementById("cards").innerHTML = Object.entries(visibleGroups)
      .map(([name, list]) => `
        <button class="card ${selected === name ? "is-selected" : ""}" data-name="${name}" aria-pressed="${selected === name}" aria-label="${name}: ${list.length} items">
          <strong>${list.length}</strong>
          <span>${name}</span>
        </button>`)
      .join("");
    document.getElementById("pulse-summary").textContent =
      `${visibleGroups.Late.length} late · ${visibleGroups.Blocked.length} blocked · ${visibleGroups["Due today"].length} due today`;
    const shown = selected ? visibleGroups[selected] : base;
    const emptyMessage = items.length === 0
      ? `<strong>No work data</strong><span>The empty demo has no jobs to show.</span>`
      : `<strong>No work matches</strong><span>Try clearing filters or choose another demo state.</span>`;
    document.getElementById("rows").innerHTML =
  shown.map((i) => renderRow(i, today)).join("") ||
  `<tr><td colspan="9"><div class="empty-state">${emptyMessage}</div></td></tr>`;
    document.getElementById("result-count").textContent =
      `${shown.length} of ${items.length} items${selected ? ` · ${selected}` : ""}`;
    document.getElementById("show-all").hidden = selected === null;
    const board = document.getElementById("status-board");
    const tableWrap = document.getElementById("table-wrap");
    const clientSelected = document.getElementById("client-filter").value !== "";
    const boardMode = selected !== null || clientSelected;
    board.hidden = !boardMode;
    tableWrap.hidden = boardMode;
    if (boardMode) {
      const statuses = ["todo", "in_progress", "client_review", "blocked", "done"];
      board.innerHTML = statuses.map((status) => {
        const statusItems = shown.filter((item) => item.status === status);
        return `
          <section class="status-grid status-${status}" aria-labelledby="grid-${status}" tabindex="0">
            <span id="grid-${status}" hidden>${STATUS_LABELS[status]}</span>
            <header>
              <span class="status ${status}">${STATUS_LABELS[status]}</span>
              <strong>${statusItems.length}</strong>
            </header>
            <div class="status-grid-items">
              ${statusItems.map((item) => statusBoardItem(item, today)).join("") ||
                `<div class="status-grid-empty">No ${STATUS_LABELS[status].toLowerCase()} work in this view.</div>`}
            </div>
          </section>`;
      }).join("");
    }
  }

  document.getElementById("cards").addEventListener("click", (e) => {
    const card = e.target.closest(".card");
    if (!card) return;
    selected = selected === card.dataset.name ? null : card.dataset.name;
    render();
  });

  ["search", "client-filter", "status-filter", "priority-filter"].forEach((id) =>
    document.getElementById(id).addEventListener(id === "search" ? "input" : "change", () => {
      selected = null;
      render();
    })
  );
  document.getElementById("clear-filters").addEventListener("click", () => {
    document.getElementById("search").value = "";
    document.getElementById("client-filter").value = "";
    document.getElementById("status-filter").value = "";
    document.getElementById("priority-filter").value = "";
    selected = null;
    render();
  });
  document.getElementById("show-all").addEventListener("click", () => {
    selected = null;
    render();
  });
  document.querySelector(".mobile-dock").addEventListener("click", (event) => {
    const button = event.target.closest("button");
    if (!button) return;
    const name = button.dataset.dock;
    selected = name === "All" ? null : name;
    document.querySelectorAll(".mobile-dock button").forEach((item) =>
      item.classList.toggle("is-active", item.dataset.dock === name)
    );
    render();
  });

  render();
}

function setupCreativity() {
  const panel = document.getElementById("creativity-panel");
  const trigger = document.getElementById("creativity-trigger");
  const close = document.getElementById("creativity-close");
  const particleLayer = document.getElementById("particle-layer");
  const effects = {
    floating: document.getElementById("effect-floating"),
    glow: document.getElementById("effect-glow"),
    tilt: document.getElementById("effect-tilt"),
    particles: document.getElementById("effect-particles"),
  };
  const saved = JSON.parse(localStorage.getItem("part1-creativity") || "{}");
  const state = {
    preset: saved.preset || "editorial",
    floating: saved.floating !== false,
    glow: saved.glow === true,
    tilt: saved.tilt === true,
    particles: saved.particles === true,
  };

  function save() {
    localStorage.setItem("part1-creativity", JSON.stringify(state));
  }

  function apply() {
    document.body.dataset.preset = state.preset;
    Object.entries(effects).forEach(([name, input]) => {
      input.checked = state[name];
      document.body.classList.toggle(`creative-${name}`, state[name]);
    });
    document.querySelectorAll("[data-preset]").forEach((button) =>
      button.classList.toggle("is-active", button.dataset.preset === state.preset)
    );
    particleLayer.innerHTML = state.particles
      ? Array.from({ length: 14 }, (_, index) => `<i style="--i:${index}"></i>`).join("")
      : "";
    save();
  }

  function setPanel(open) {
    panel.hidden = !open;
    trigger.setAttribute("aria-expanded", String(open));
    if (open) close.focus();
  }

  trigger.addEventListener("click", () => setPanel(panel.hidden));
  close.addEventListener("click", () => setPanel(false));
  document.addEventListener("keydown", (event) => {
    if (event.key === "Escape" && !panel.hidden) setPanel(false);
  });
  Object.entries(effects).forEach(([name, input]) => {
    input.addEventListener("change", () => {
      state[name] = input.checked;
      apply();
    });
  });
  document.querySelectorAll("[data-preset]").forEach((button) => {
    button.addEventListener("click", () => {
      state.preset = button.dataset.preset;
      apply();
    });
  });
  document.getElementById("creativity-reset").addEventListener("click", () => {
    state.preset = "editorial";
    state.floating = true;
    state.glow = false;
    state.tilt = false;
    state.particles = false;
    apply();
  });
  apply();
}

setupCreativity();
main().catch((error) => {
  console.error(error);
  document.getElementById("rows").innerHTML =
    `<tr><td colspan="9"><div class="empty-state error-state"><strong>Work could not be loaded</strong><span>Check the local server and refresh the page.</span></div></td></tr>`;
  document.getElementById("result-count").textContent = "Data load error";
});