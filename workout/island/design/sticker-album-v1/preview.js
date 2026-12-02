"use strict";

const { pages, stickers } = window.stickerAlbumPreview;
const pageNav = document.querySelector("#pages");
const workbench = document.querySelector("#workbench");
const board = document.querySelector("#board");
const panel = document.querySelector("#panel");
const tray = document.querySelector("#tray");
const demoButton = document.querySelector("#demo");
const showcaseButton = document.querySelector("#showcase");
const resetButton = document.querySelector("#reset");
const tip = document.querySelector("#tip");
const announcement = document.querySelector("#announcement");

const rowsByPage = new Map(pages.map(page => [page.id, stickers.filter(sticker => sticker.page === page.id)]));
const stickerById = new Map(stickers.map(sticker => [sticker.id, sticker]));
const pastedExamples = [1, 5, 9];
const trayExamples = [2, 4, 8];
const initialPlacements = () => new Set(stickers.filter(row => pastedExamples.includes(row.position.slot)).map(row => row.id));
const pageButtons = new Map();

let currentPage = pages[0];
let pasted = initialPlacements();
let selection = null;
let showcase = false;

function image(src, className = "", label = "") {
  const node = document.createElement("img");
  node.alt = label;
  node.src = src;
  node.className = className;
  node.draggable = false;
  return node;
}

function button(label) {
  const node = document.createElement("button");
  node.type = "button";
  node.setAttribute("aria-label", label);
  return node;
}

function placeOnBoard(node, position) {
  node.className = "slot";
  node.style.setProperty("--slot-left", `${100 * position.cx / currentPage.width}%`);
  node.style.setProperty("--slot-top", `${100 * position.cy / currentPage.height}%`);
  node.style.setProperty("--slot-width", `${100 * position.width / currentPage.width}%`);
  node.style.setProperty("--slot-height", `${100 * position.height / currentPage.height}%`);
}

function paste(sticker, event) {
  if (showcase || selection !== sticker.id || pasted.has(sticker.id)) return;
  const keyboard = event.detail === 0;
  pasted.add(sticker.id);
  selection = null;
  render(sticker.id);
  announcement.textContent = `מדבקת ${sticker.labelHe} הודבקה בעמוד.`;
  if (keyboard) (tray.querySelector("button") || resetButton).focus();
}

function drawSlot(sticker, newPlacement) {
  const { id, labelHe, asset, position } = sticker;
  const placed = pasted.has(id);
  if (showcase || placed) {
    const node = document.createElement("span");
    placeOnBoard(node, position);
    node.dataset.sticker = id;
    node.dataset.state = showcase ? "showcase" : "pasted";
    if (id === newPlacement) node.classList.add("sticking");
    node.append(image(asset, id === newPlacement ? "sticker-press" : "", labelHe));
    return node;
  }

  if (!trayExamples.includes(position.slot)) return null;
  const node = button(`הדבקת מדבקה בעמוד, ${labelHe}`);
  placeOnBoard(node, position);
  node.dataset.sticker = id;
  node.dataset.target = String(selection === id);
  node.disabled = selection !== id;
  node.addEventListener("click", event => paste(sticker, event));
  return node;
}

function selectSticker(sticker, event) {
  selection = selection === sticker.id ? null : sticker.id;
  announcement.textContent = selection ? `המקום למדבקת ${sticker.labelHe} מסומן בעמוד.` : "";
  const keyboard = event.detail === 0;
  render();
  if (keyboard) {
    const focusTarget = selection ? board.querySelector('button[data-target="true"]') :
      [...tray.children].find(node => node.dataset.sticker === sticker.id);
    focusTarget.focus();
  }
}

function render(newPlacement) {
  document.querySelector("#page-title").textContent = currentPage.labelHe;
  for (const [id, node] of pageButtons) {
    if (id === currentPage.id) node.setAttribute("aria-current", "true");
    else node.removeAttribute("aria-current");
  }
  demoButton.setAttribute("aria-pressed", String(!showcase));
  showcaseButton.setAttribute("aria-pressed", String(showcase));
  panel.hidden = showcase;
  workbench.classList.toggle("showcase", showcase);

  const rows = rowsByPage.get(currentPage.id);
  const pageArt = image(currentPage.asset, "page-art");
  pageArt.width = currentPage.width;
  pageArt.height = currentPage.height;
  board.replaceChildren(pageArt, ...rows.map(row => drawSlot(row, newPlacement)).filter(Boolean));
  tray.replaceChildren();
  if (showcase) return;

  const remaining = rows.filter(row => trayExamples.includes(row.position.slot) && !pasted.has(row.id));
  tip.textContent = selection ? "המקום המתאים מסומן בעמוד." :
    remaining.length ? "בוחרים מדבקה ונוגעים במקום שלה בעמוד." : "כל מדבקות הדוגמה הודבקו בעמוד.";
  for (const sticker of remaining) {
    const node = button(`בחירת מדבקה, ${sticker.labelHe}`);
    node.dataset.sticker = sticker.id;
    node.setAttribute("aria-pressed", String(selection === sticker.id));
    node.append(image(sticker.asset));
    node.addEventListener("click", event => selectSticker(sticker, event));
    tray.append(node);
  }
}

for (const page of pages) {
  const node = button(page.labelHe);
  node.append(image(stickerById.get(page.coverStickerId).asset), document.createTextNode(page.labelHe));
  node.addEventListener("click", () => {
    currentPage = page;
    selection = null;
    announcement.textContent = "";
    render();
  });
  pageButtons.set(page.id, node);
  pageNav.append(node);
}

for (const [node, view] of [[demoButton, false], [showcaseButton, true]]) {
  node.addEventListener("click", () => {
    showcase = view;
    selection = null;
    announcement.textContent = "";
    render();
  });
}
resetButton.addEventListener("click", () => {
  pasted = initialPlacements();
  selection = null;
  render();
  announcement.textContent = "מצב ההדבקה לדוגמה אופס.";
});

render();
