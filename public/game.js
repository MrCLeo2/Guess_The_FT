import { signals } from "./signals.js";
import { drawPlot } from "./plot.js";

const letters = ["A", "B", "C", "D"];
const roundCount = 5;
const byId = (id) => document.getElementById(id);
const ui = {
  round: byId("round"),
  roundLabel: byId("round-label"),
  track: byId("round-track"),
  score: byId("score"),
  signal: byId("signal"),
  signalTitle: byId("signal-title"),
  answers: byId("answers"),
  shortcut: byId("shortcut"),
  footer: byId("round-footer"),
  feedbackTitle: byId("feedback-title"),
  feedbackBody: byId("feedback-body"),
  next: byId("next-button"),
  results: byId("results"),
  resultsTitle: byId("results-title"),
  finalScore: byId("final-score"),
  review: byId("review"),
  restart: byId("restart-button"),
  help: byId("help-button"),
  dialog: byId("help-dialog"),
};

let rounds = signals.slice(0, roundCount);
let history = [];
let roundIndex = 0;
let options = [];
let buttons = [];
let score = 0;

function shuffle(items) {
  const copy = [...items];
  for (let i = copy.length - 1; i > 0; i -= 1) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

function renderStatus() {
  const complete = history.length === roundCount && !ui.results.hidden;
  ui.roundLabel.textContent = complete ? "COMPLETE" : `ROUND ${roundIndex + 1} / ${roundCount}`;
  ui.score.textContent = score;
  ui.track.replaceChildren(...rounds.map((_, index) => {
    const item = document.createElement("li");
    const result = history[index];
    if (result) item.dataset.result = result.correct ? "correct" : "missed";
    if (index === roundIndex && !result) item.setAttribute("aria-current", "step");
    const status = result ? (result.correct ? "correct" : "missed") : index === roundIndex ? "current" : "upcoming";
    item.setAttribute("aria-label", `Round ${index + 1}, ${status}`);
    return item;
  }));
}

function renderPlots() {
  if (ui.round.hidden) return;
  drawPlot(ui.signal, { isSignal: true, trace: rounds[roundIndex].time });
  for (const [index, button] of buttons.entries()) {
    const { magnitude, impulses } = options[index];
    drawPlot(button.querySelector("canvas"), { trace: magnitude, impulses });
  }
}

function renderRound(focusTitle = false) {
  const signal = rounds[roundIndex];
  const distractors = shuffle(signals.filter((candidate) => candidate !== signal)).slice(0, 3);
  options = shuffle([signal, ...distractors]);
  ui.signal.setAttribute("aria-label", signal.signalDescription);
  ui.round.hidden = false;
  ui.footer.hidden = false;
  ui.results.hidden = true;
  ui.next.hidden = true;
  ui.shortcut.hidden = false;
  ui.feedbackTitle.parentElement.classList.remove("missed");
  ui.feedbackTitle.textContent = "";
  ui.feedbackBody.textContent = "";

  buttons = options.map((option, index) => {
    const button = document.createElement("button");
    button.className = "answer";
    button.type = "button";
    button.setAttribute("aria-label", `${letters[index]}. ${option.spectrumDescription}`);
    button.setAttribute("aria-keyshortcuts", letters[index]);

    const top = document.createElement("span");
    top.className = "answer-top";
    top.setAttribute("aria-hidden", "true");

    const letter = document.createElement("span");
    letter.className = "answer-letter";
    letter.textContent = letters[index];

    const mark = document.createElement("span");
    mark.className = "answer-mark";
    top.append(letter, mark);

    const canvas = document.createElement("canvas");
    canvas.setAttribute("aria-hidden", "true");
    button.append(top, canvas);
    button.addEventListener("click", () => answer(index));
    return button;
  });
  ui.answers.replaceChildren(...buttons);
  renderStatus();
  renderPlots();
  if (focusTitle) ui.signalTitle.focus();
}

function answer(index) {
  if (history.length > roundIndex || ui.round.hidden) return;
  const signal = rounds[roundIndex];
  const correctIndex = options.indexOf(signal);
  const correct = index === correctIndex;
  history.push({ signal, correct });
  if (correct) score += 1;

  for (const [choice, button] of buttons.entries()) {
    button.setAttribute("aria-disabled", "true");
    const label = button.getAttribute("aria-label");
    if (choice === correctIndex) {
      button.classList.add("correct");
      button.querySelector(".answer-mark").textContent = "Correct";
      button.setAttribute("aria-label", `${label} Correct answer.`);
    } else if (choice === index) {
      button.classList.add("wrong");
      button.querySelector(".answer-mark").textContent = "Your guess";
      button.setAttribute("aria-label", `${label} Your guess.`);
    }
  }

  ui.shortcut.hidden = true;
  ui.feedbackTitle.parentElement.classList.toggle("missed", !correct);
  ui.feedbackTitle.textContent = correct
    ? `Correct · ${signal.name}`
    : `Answer ${letters[correctIndex]} · ${signal.name}`;
  ui.feedbackBody.textContent = signal.explanation;
  ui.next.replaceChildren(
    history.length === roundCount ? "See results " : "Next round ",
    Object.assign(document.createElement("span"), { textContent: "→", ariaHidden: "true" }),
  );
  ui.next.hidden = false;
  renderStatus();
  ui.next.focus({ preventScroll: true });
}

function nextRound() {
  if (history.length === roundCount) {
    ui.round.hidden = true;
    ui.footer.hidden = true;
    ui.results.hidden = false;
    ui.finalScore.textContent = `${score} / ${roundCount} correct`;
    ui.review.replaceChildren(...history.map(({ signal, correct }) => {
      const item = document.createElement("li");
      const status = document.createElement("span");
      status.className = correct ? "" : "missed";
      status.textContent = correct ? "Correct" : "Missed";
      item.append(signal.name, status);
      return item;
    }));
    renderStatus();
    ui.resultsTitle.focus();
    return;
  }
  roundIndex += 1;
  renderRound(true);
}

ui.next.addEventListener("click", nextRound);
ui.restart.addEventListener("click", () => {
  rounds = shuffle(signals).slice(0, roundCount);
  history = [];
  roundIndex = 0;
  score = 0;
  renderRound(true);
});
ui.help.addEventListener("click", () => ui.dialog.showModal());

document.addEventListener("keydown", (event) => {
  if (event.ctrlKey || event.metaKey || event.altKey || event.repeat || ui.dialog.open) return;
  const index = letters.indexOf(event.key.toUpperCase());
  if (index !== -1) answer(index);
});

new ResizeObserver(renderPlots).observe(ui.round);
renderRound();
