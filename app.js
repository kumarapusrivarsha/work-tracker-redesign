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

function renderRow(item, today) {
  const done = item.status === "done";
  const overdue = !done && item.due < today;
  return `
    <tr class="${done ? "is-done" : ""}">
      <td class="id">${escapeHtml(item.id)}</td>
      <td class="title">${escapeHtml(item.title)}</td>
      <td class="client">${escapeHtml(item.client)}</td>
      <td class="brand-cell">${escapeHtml(item.brand)}</td>
      <td class="type">${escapeHtml(item.type)}</td>
      <td><span class="status ${item.status === "todo" ? "todo" : done ? "done" : ""}">${STATUS_LABELS[item.status]}</span></td>
      <td><span class="priority ${item.priority}">${escapeHtml(item.priority)}</span></td>
      <td class="owners">${item.owners.map(escapeHtml).join(" · ")}</td>
      <td class="due ${overdue ? "is-overdue" : ""}">${formatDue(item.due)}</td>
    </tr>`;
}

async function main() {
  const res = await fetch("data/work-items.json");
const data = await res.json();
const today = data.today;
const state = new URLSearchParams(location.search).get("state");
let items = data.items;
if (state === "empty") items = [];
if (state === "5x") items = Array(5).fill(data.items).flat();

  const clients = [...new Set(items.map((i) => i.client))];
  document.getElementById("subtitle").textContent = `${items.length} items across ${clients.length} clients`;
  document.getElementById("client-links").innerHTML = clients
    .map((c) => `<a class="nav-link" href="#">${escapeHtml(c)}</a>`)
    .join("");

  const open = items.filter((i) => i.status !== "done");
  const groups = {
    "Late": open.filter((i) => i.due < today),
    "Blocked": open.filter((i) => i.status === "blocked"),
    "Due today": open.filter((i) => i.due === today),
  };
  let selected = null;

  function render() {
    document.getElementById("cards").innerHTML = Object.entries(groups)
      .map(([name, list]) => `
        <button class="card ${selected === name ? "is-selected" : ""}" data-name="${name}">
          <strong>${list.length}</strong> ${name}
        </button>`)
      .join("");
    const shown = selected ? groups[selected] : items;
    document.getElementById("rows").innerHTML =
  shown.map((i) => renderRow(i, today)).join("") ||
  `<tr><td colspan="9">No work here. New jobs will show up in this list.</td></tr>`;
  }

  document.getElementById("cards").addEventListener("click", (e) => {
    const card = e.target.closest(".card");
    if (!card) return;
    selected = selected === card.dataset.name ? null : card.dataset.name;
    render();
  });

  render();
}

main();