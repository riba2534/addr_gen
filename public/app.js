const card = document.querySelector("#card");
const status = document.querySelector("#status");
const fields = {
  name: document.querySelector("#name"),
  street: document.querySelector("#street"),
  zip: document.querySelector("#zip"),
};
const seedNode = document.querySelector("#seed");
const stateSelect = document.querySelector("#state");
const eyebrow = document.querySelector("#eyebrow");
const curlNode = document.querySelector(".api code");
let current = null;

function currentState() {
  return stateSelect.value || "OR";
}

function updateChrome() {
  const option = stateSelect.selectedOptions[0];
  eyebrow.textContent = option ? option.textContent.replace(/ [A-Z]{2}$/, "") : "Oregon";
  const state = currentState();
  curlNode.textContent = state === "OR"
    ? "curl https://addr.option.red/api/address"
    : `curl "https://addr.option.red/api/address?state=${state}"`;
}

function addressLine(address) {
  return `${address.street}, ${address.city}, ${address.state}`;
}

function plain(address) {
  return `${address.name}\n${address.street}\n${address.city}, ${address.state} ${address.zip}\n${address.country}\n`;
}

function show(address) {
  current = address;
  fields.name.textContent = address.name;
  fields.street.textContent = addressLine(address);
  fields.zip.textContent = address.zip;
  seedNode.textContent = address.seed;
  card.hidden = false;
  status.hidden = true;
}

async function load() {
  status.hidden = false;
  status.textContent = "正在生成…";
  card.hidden = true;
  try {
    const response = await fetch(`/api/address?state=${encodeURIComponent(currentState())}`, {
      headers: { Accept: "application/json" },
    });
    if (!response.ok) throw new Error(String(response.status));
    show(await response.json());
  } catch {
    status.hidden = false;
    status.textContent = "暂时取不到地址。";
  }
}

async function copy(text, button) {
  try {
    await navigator.clipboard.writeText(text);
  } catch {
    const area = document.createElement("textarea");
    area.value = text;
    document.body.appendChild(area);
    area.select();
    document.execCommand("copy");
    area.remove();
  }
  const previous = button.textContent;
  button.textContent = "已复制";
  setTimeout(() => {
    button.textContent = previous;
  }, 1200);
}

document.querySelector("#copy-curl").addEventListener("click", (event) => {
  copy(`${curlNode.textContent}\n`, event.currentTarget);
});
stateSelect.addEventListener("change", () => {
  updateChrome();
  load();
});
document.querySelector("#refresh").addEventListener("click", load);
document.querySelector("#copy-all").addEventListener("click", (event) => {
  if (current) copy(plain(current), event.currentTarget);
});
for (const button of document.querySelectorAll("[data-copy]")) {
  button.addEventListener("click", () => {
    const key = button.getAttribute("data-copy");
    if (current) copy(fields[key].textContent, button);
  });
}

async function init() {
  try {
    const rows = await (await fetch("/data/index.json")).json();
    for (const row of rows) {
      const option = document.createElement("option");
      option.value = row.code;
      option.textContent = `${row.name} ${row.code}`;
      option.selected = row.code === "OR";
      stateSelect.append(option);
    }
  } catch {
    const option = document.createElement("option");
    option.value = "OR";
    option.textContent = "Oregon OR";
    option.selected = true;
    stateSelect.append(option);
  }
  updateChrome();
  load();
}

init();
