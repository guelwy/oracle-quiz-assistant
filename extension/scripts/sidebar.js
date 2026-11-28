const API_BASE = "http://localhost:8787";
const $ = (selector) => document.querySelector(selector);
const questionInput = $("#question");
const alternativesEl = $("#alternatives");
const modelSelect = $("#model");
const compareToggle = $("#compare-models");
const analyzeButton = $("#analyze");
let lastAnswer = "";

function addAlternative(value = "") {
  const row = document.createElement("div");
  row.className = "option-row";
  const input = document.createElement("input");
  input.className = "option-input";
  input.maxLength = 1000;
  input.placeholder = `Alternativa ${alternativesEl.children.length + 1}`;
  input.value = value;
  input.setAttribute("aria-label", input.placeholder);
  const remove = document.createElement("button");
  remove.className = "remove-option";
  remove.type = "button";
  remove.textContent = "×";
  remove.title = "Remover alternativa";
  remove.addEventListener("click", () => row.remove());
  row.append(input, remove);
  alternativesEl.append(row);
}

async function loadModels() {
  try {
    const response = await fetch(`${API_BASE}/api/analyze/models`);
    if (!response.ok) throw new Error("API indisponível");
    const data = await response.json();
    modelSelect.replaceChildren();
    for (const model of data.models || []) {
      const option = document.createElement("option");
      option.value = model;
      option.textContent = model;
      modelSelect.append(option);
    }
    if (!modelSelect.options.length) throw new Error("Nenhum modelo configurado");
  } catch {
    modelSelect.innerHTML = '<option value="">Inicie o servidor para carregar modelos</option>';
  }
}

function showAnswer(answer) {
  lastAnswer = answer;
  $("#result").textContent = answer;
  $("#result-panel").hidden = false;
}

async function renderHistory() {
  const { history = [] } = await chrome.storage.local.get("history");
  const container = $("#history");
  container.replaceChildren();
  if (!history.length) {
    const empty = document.createElement("p");
    empty.className = "muted";
    empty.textContent = "Suas análises aparecerão aqui.";
    container.append(empty);
    return;
  }
  for (const item of history.slice(0, 8)) {
    const button = document.createElement("button");
    button.className = "history-item";
    button.type = "button";
    button.textContent = item.question.slice(0, 95);
    const meta = document.createElement("small");
    meta.textContent = `${item.model} · ${new Date(item.createdAt).toLocaleString("pt-BR")}`;
    button.append(meta);
    button.addEventListener("click", () => {
      questionInput.value = item.question;
      alternativesEl.replaceChildren();
      (item.alternatives || []).forEach(addAlternative);
      showAnswer(item.answer);
    });
    container.append(button);
  }
}

analyzeButton.addEventListener("click", async () => {
  const question = questionInput.value.trim();
  const alternatives = [...alternativesEl.querySelectorAll("input")].map((input) => input.value.trim()).filter(Boolean);
  if (question.length < 8) {
    showAnswer("Escreva um enunciado um pouco mais completo para começar a análise.");
    return;
  }
  analyzeButton.disabled = true;
  analyzeButton.querySelector("span").textContent = compareToggle.checked ? "COMPARANDO MODELOS..." : "ANALISANDO...";
  $("#result-panel").hidden = false;
  $("#result").textContent = "Lendo o enunciado e organizando o raciocínio...";
  try {
    const response = await fetch(`${API_BASE}/api/analyze`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        question,
        alternatives,
        model: modelSelect.value,
        mode: compareToggle.checked ? "compare" : "single"
      })
    });
    const data = await response.json();
    if (!response.ok) throw new Error(data.error || "Falha na análise.");
    const answer = data.mode === "compare"
      ? data.analyses.map((item) => `MODELO: ${item.model}\n\n${item.error || item.answer}`).join("\n\n────────────────────────\n\n")
      : data.answer;
    showAnswer(answer);
    const historyModel = data.mode === "compare" ? "Comparação de modelos" : data.model;
    const { history = [] } = await chrome.storage.local.get("history");
    history.unshift({ question, alternatives, answer, model: historyModel, createdAt: Date.now() });
    await chrome.storage.local.set({ history: history.slice(0, 30) });
    await renderHistory();
  } catch (error) {
    showAnswer(`Não foi possível analisar: ${error.message}\n\nConfira se o servidor está iniciado e se a chave do OpenRouter está configurada.`);
  } finally {
    analyzeButton.disabled = false;
    analyzeButton.querySelector("span").textContent = "ANALISAR QUESTÃO";
  }
});

$("#add-option").addEventListener("click", () => {
  if (alternativesEl.children.length < 8) addAlternative();
});
$("#copy-result").addEventListener("click", async () => {
  if (lastAnswer) await navigator.clipboard.writeText(lastAnswer);
});
$("#clear-history").addEventListener("click", async () => {
  await chrome.storage.local.remove("history");
  renderHistory();
});

addAlternative();
loadModels();
renderHistory();
