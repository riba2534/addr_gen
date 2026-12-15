const card = document.querySelector("#card");
const status = document.querySelector("#status");
const fields = {
  name: document.querySelector("#name"),
  street: document.querySelector("#street"),
  zip: document.querySelector("#zip"),
};
const seedNode = document.querySelector("#seed");
let current = null;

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
    const response = await fetch("/api/address", {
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
  copy("curl https://addr.option.red/api/address\n", event.currentTarget);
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

load();
