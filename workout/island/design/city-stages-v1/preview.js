"use strict";

const stages = [
  { id: "01-village", title: "כפר קטן", stars: 0,
    atmosphere: "בוקר שקט, גגות חרס ושבילים בין חלקות ירוקות." },
  { id: "02-town", title: "עיירה", stars: 6,
    atmosphere: "אור בוקר, תריסים צבעוניים ומגדלור מול רציף העץ." },
  { id: "03-city", title: "עיר", stars: 12,
    atmosphere: "צהריים בהירים, רחובות סלולים ובית ספר ליד הטיילת." },
  { id: "04-large-city", title: "עיר גדולה", stars: 18,
    atmosphere: "שעת זהב, קו רקיע מדורג ותחנת רכבת לצד המפרץ." },
  { id: "05-metropolis", title: "מטרופולין", stars: 30,
    atmosphere: "לילה סגול, מגדלים מוארים ותיאטרון מול המים." }
];

const featured = document.querySelector("#featured");
const title = document.querySelector("#stage-title");
const condition = document.querySelector("#stage-condition");
const atmosphere = document.querySelector("#stage-atmosphere");
const background = document.querySelector("#stage-background");
const building = document.querySelector("#stage-building");
const sign = document.querySelector("#stage-sign");
const list = document.querySelector("#stage-list");
const template = document.querySelector("#stage-card");
let celebrationTimer;

const asset = (stage, suffix = "") => `assets/${stage.id}${suffix}.png`;
const starText = stage => stage.stars === 0 ? "שלב פתיחה" : `${stage.stars} כוכבים ומעלה`;

function stopCelebration() {
  clearTimeout(celebrationTimer);
  featured.classList.remove("celebrating");
}

function showStage(index) {
  const stage = stages[index];
  stopCelebration();
  featured.dataset.stage = index;
  featured.setAttribute("aria-label", `תצוגת ${stage.title}`);
  title.textContent = stage.title;
  condition.textContent = starText(stage);
  atmosphere.textContent = stage.atmosphere;
  background.src = asset(stage);
  building.src = asset(stage, "-build");
  sign.src = asset(stage, "-sign");
  for (const [position, card] of list.querySelectorAll("button").entries()) {
    card.setAttribute("aria-pressed", String(position === index));
  }
}

for (const [index, stage] of stages.entries()) {
  const entry = template.content.cloneNode(true);
  const card = entry.querySelector("button");
  card.querySelector(".scene-background").src = asset(stage);
  card.querySelector(".scene-building").src = asset(stage, "-build");
  card.querySelector(".card-name").textContent = stage.title;
  card.querySelector(".card-stars").textContent = starText(stage);
  card.setAttribute("aria-pressed", String(index === 0));
  card.addEventListener("click", event => {
    showStage(index);
    const bounds = featured.getBoundingClientRect();
    if (event.detail > 0 && bounds.bottom < 64) {
      featured.closest(".stage").scrollIntoView({ block: "start" });
    }
  });
  list.append(entry);
}

document.querySelector("#replay").addEventListener("click", () => {
  stopCelebration();
  // Commit the resting frame so another press starts every CSS track at zero.
  void featured.offsetWidth;
  featured.classList.add("celebrating");
  // The fallback also clears the static ring when CSS skips the animation.
  celebrationTimer = setTimeout(stopCelebration, 1900);
});

featured.addEventListener("animationend", event => {
  if (event.animationName === "build") stopCelebration();
});
