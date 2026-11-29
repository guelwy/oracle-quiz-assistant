const API_BASE = "http://127.0.0.1:8787";
const $ = (selector) => document.querySelector(selector);
const video = $("#capture-video");
const canvas = $("#capture-canvas");
const context = canvas.getContext("2d", { willReadFrequently: true });

const state = {
  stream: null,
  timer: null,
  paused: false,
  busy: false,
  lastImage: null,
  lastSample: null,
  lastAnalyzedImage: null,
  pendingAutoAnalysis: false,
  lastAnswer: "",
  modelsAvailable: false
};

function setServerStatus(status) {
  const element = $("#server-status");
  element.textContent = status.message || (status.ready ? "Servidor conectado" : "Servidor indisponível");
  element.className = `server-status ${status.ready ? "ready" : "error"}`;
  if (status.ready) loadModels();
}

async function loadModels() {
  const select = $("#model");
  let lastError;
  for (let attempt = 0; attempt < 12; attempt += 1) {
    try {
      const response = await fetch(`${API_BASE}/api/analyze/models`);
      if (!response.ok) throw new Error("API indisponível");
      const data = await response.json();
      const models = data.visionModels || [];
      state.modelsAvailable = models.length > 0;
      select.replaceChildren();
      for (const model of models) {
        const option = document.createElement("option");
        option.value = model;
        option.textContent = model;
        select.append(option);
      }
      if (!models.length) {
        const option = document.createElement("option");
        option.value = "";
        option.textContent = "Configure OPENROUTER_VISION_MODELS";
        select.append(option);
        $("#analyze").disabled = true;
      }
      updateAnalyzeButton();
      requestAutoAnalysis();

      // Update the connection indicator even if Electron's initial IPC status
      // event arrived before the renderer registered its listener.
      const status = $("#server-status");
      status.textContent = "Servidor conectado";
      status.className = "server-status ready";
      return;
    } catch (error) {
      lastError = error;
      await new Promise((resolve) => setTimeout(resolve, 500));
    }
  }
  state.modelsAvailable = false;
  select.replaceChildren();
  const option = document.createElement("option");
  option.value = "";
  option.textContent = "Servidor indisponível";
  select.append(option);
  setServerStatus({ ready: false, message: lastError?.message || "API não encontrada" });
}

async function refreshSources() {
  const select = $("#capture-source");
  select.replaceChildren();
  try {
    const sources = await window.oracleDesktop.listCaptureSources();
    if (!sources.length) throw new Error("Nenhuma janela ou monitor disponível.");
    for (const source of sources) {
      const option = document.createElement("option");
      option.value = source.id;
      option.textContent = source.name;
      select.append(option);
    }
  } catch (error) {
    const option = document.createElement("option");
    option.value = "";
    option.textContent = error.message || "Não foi possível listar as fontes";
    select.append(option);
  }
}

function setCaptureStatus(active, label = "") {
  const indicator = $("#capture-indicator");
  indicator.classList.toggle("active", active);
  indicator.textContent = active ? "● CAPTURANDO" : "● INATIVO";
  if (label) $("#frame-status").textContent = label;
}

function setCaptureButtons(active, paused = false) {
  $("#start-capture").disabled = active;
  $("#pause-capture").disabled = !active;
  $("#stop-capture").disabled = !active;
  $("#pause-capture").textContent = paused ? "RETOMAR" : "PAUSAR";
  $("#capture-source").disabled = active;
  $("#capture-interval").disabled = active;
}

function updateAnalyzeButton() {
  const hasConfirmation = $("#practice-confirm").checked;
  const hasCapture = Boolean(state.lastImage);
  const hasModel = state.modelsAvailable && Boolean($("#model").value);
  const ready = hasConfirmation && hasCapture && hasModel && !state.busy;
  const button = $("#analyze");
  button.disabled = !ready;

  const status = $("#analyze-status");
  if (status) {
    status.textContent = state.busy
      ? "Análise em andamento..."
      : !state.modelsAvailable
        ? "Nenhum modelo de visão disponível. Confira OPENROUTER_VISION_MODELS em server/.env e reinicie o servidor."
        : !hasModel
          ? "Aguardando a seleção de um modelo de visão."
          : !hasConfirmation
            ? "Confirme o uso de material de estudo ou prática."
            : !hasCapture
              ? "Inicie a captura e aguarde a prévia da imagem."
              : $("#auto-analyze").checked
        ? "Análise automática ativa: novas mudanças relevantes serão analisadas em material de prática."
        : "Pronto para analisar a captura.";
  }
  button.title = ready ? "Analisar a captura selecionada" : (status?.textContent || "Aguardando condições para análise");
}

function sampleFrame() {
  const sample = document.createElement("canvas");
  sample.width = 32;
  sample.height = 32;
  const sampleContext = sample.getContext("2d", { willReadFrequently: true });
  sampleContext.drawImage(video, 0, 0, 32, 32);
  return sampleContext.getImageData(0, 0, 32, 32).data;
}

function hasMeaningfulChange(sample) {
  if (!state.lastSample) {
    state.lastSample = sample;
    return true;
  }
  let totalDifference = 0;
  for (let index = 0; index < sample.length; index += 16) {
    totalDifference += Math.abs(sample[index] - state.lastSample[index]);
    totalDifference += Math.abs(sample[index + 1] - state.lastSample[index + 1]);
    totalDifference += Math.abs(sample[index + 2] - state.lastSample[index + 2]);
  }
  const averageDifference = totalDifference / (sample.length / 16 * 3);
  if (averageDifference < 5) return false;
  state.lastSample = sample;
  return true;
}

function captureFrame() {
  if (!state.stream || state.paused || video.readyState < 2 || !video.videoWidth) return;
  const scale = Math.min(1, 1280 / video.videoWidth);
  canvas.width = Math.max(1, Math.round(video.videoWidth * scale));
  canvas.height = Math.max(1, Math.round(video.videoHeight * scale));
  context.drawImage(video, 0, 0, canvas.width, canvas.height);

  const sample = sampleFrame();
  if (!hasMeaningfulChange(sample) && state.lastImage) {
    $("#frame-status").textContent = "Sem mudanças relevantes";
    return;
  }

  state.lastImage = canvas.toDataURL("image/jpeg", 0.72);
  $("#capture-preview").src = state.lastImage;
  $("#capture-preview").hidden = false;
  $("#preview-placeholder").hidden = true;
  $("#frame-status").textContent = `Atualizada às ${new Date().toLocaleTimeString("pt-BR")}`;
  updateAnalyzeButton();
  requestAutoAnalysis();
}

video.addEventListener("loadeddata", () => {
  if (state.stream && !state.paused) captureFrame();
});

function beginTimer() {
  clearInterval(state.timer);
  const intervalMs = Number($("#capture-interval").value) * 1000;
  captureFrame();
  state.timer = setInterval(captureFrame, intervalMs);
}

async function startCapture() {
  if (!$("#practice-confirm").checked) {
    alert("Confirme que o conteúdo é material de estudo ou prática antes de iniciar.");
    return;
  }
  const sourceId = $("#capture-source").value;
  if (!sourceId) {
    alert("Escolha uma janela ou monitor para capturar.");
    return;
  }

  try {
    await window.oracleDesktop.selectCaptureSource(sourceId);
    state.stream = await navigator.mediaDevices.getDisplayMedia({
      video: { frameRate: 5 },
      audio: false
    });
    video.srcObject = state.stream;
    await video.play();
    state.paused = false;
    state.lastImage = null;
    state.lastSample = null;
    state.lastAnalyzedImage = null;
    state.pendingAutoAnalysis = false;
    state.stream.getVideoTracks()[0].addEventListener("ended", stopCapture, { once: true });
    setCaptureButtons(true, false);
    setCaptureStatus(true, "Captura iniciada");
    beginTimer();
  } catch (error) {
    stopCapture();
    $("#frame-status").textContent = error.message || "Captura cancelada";
  }
}

function pauseCapture() {
  if (!state.stream) return;
  state.paused = !state.paused;
  if (state.paused) {
    clearInterval(state.timer);
    state.timer = null;
    setCaptureButtons(true, true);
    setCaptureStatus(false, "Captura pausada");
    $("#capture-indicator").textContent = "Ⅱ PAUSADO";
  } else {
    setCaptureButtons(true, false);
    setCaptureStatus(true, "Captura retomada");
    beginTimer();
  }
}

function stopCapture() {
  clearInterval(state.timer);
  state.timer = null;
  if (state.stream) {
    for (const track of state.stream.getTracks()) track.stop();
  }
  state.stream = null;
  video.srcObject = null;
  state.paused = false;
  setCaptureButtons(false, false);
  setCaptureStatus(false, "Captura encerrada");
}

function showAnswer(answer) {
  state.lastAnswer = answer;
  $("#result").textContent = answer;
  $("#result-panel").hidden = false;
}

async function getHistory() {
  try {
    return JSON.parse(localStorage.getItem("oracle-history") || "[]");
  } catch {
    return [];
  }
}

async function renderHistory() {
  const container = $("#history");
  const history = await getHistory();
  container.replaceChildren();
  if (!history.length) {
    const empty = document.createElement("p");
    empty.className = "empty-state";
    empty.textContent = "Suas análises ficarão salvas neste dispositivo.";
    container.append(empty);
    return;
  }
  for (const item of history.slice(0, 10)) {
    const button = document.createElement("button");
    button.className = "history-item";
    button.type = "button";
    button.textContent = item.question || "Análise de captura";
    const meta = document.createElement("small");
    meta.textContent = `${item.model} · ${new Date(item.createdAt).toLocaleString("pt-BR")}`;
    button.append(meta);
    button.addEventListener("click", () => showAnswer(item.answer));
    container.append(button);
  }
}

function requestAutoAnalysis() {
  if (!$("#auto-analyze").checked || !$("#practice-confirm").checked || !state.lastImage) return;
  if (!state.modelsAvailable || !$("#model").value) return;
  if (state.lastImage === state.lastAnalyzedImage) return;
  if (state.busy) {
    state.pendingAutoAnalysis = true;
    return;
  }
  state.pendingAutoAnalysis = false;
  analyzeCapture();
}

async function analyzeCapture() {
  if (!$("#practice-confirm").checked) {
    alert("Confirme que o material é de estudo ou prática.");
    return;
  }
  if (!state.lastImage || state.busy) return;

  const imageToAnalyze = state.lastImage;
  const automatic = $("#auto-analyze").checked;
  if (automatic && imageToAnalyze === state.lastAnalyzedImage) return;
  state.lastAnalyzedImage = imageToAnalyze;
  state.busy = true;
  updateAnalyzeButton();
  $("#analyze").textContent = "ANALISANDO...";
  $("#result-panel").hidden = false;
  $("#result").textContent = "Enviando somente a captura selecionada para o modelo de visão...";
  const question = $("#question").value.trim() ||
    "Leia o material de estudo exibido na captura e explique os conceitos e o raciocínio passo a passo.";
  const base64 = imageToAnalyze.split(",")[1];

  try {
    const response = await fetch(`${API_BASE}/api/analyze`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        question,
        alternatives: [],
        model: $("#model").value,
        mode: $("#compare-models").checked ? "compare" : "single",
        practiceModeConfirmed: true,
        images: [{ mimeType: "image/jpeg", data: base64 }]
      })
    });
    const data = await response.json();
    if (!response.ok) throw new Error(data.error || "Falha na análise.");

    const answer = data.mode === "compare"
      ? data.analyses.map((item) => `MODELO: ${item.model}\n\n${item.error || item.answer}`).join("\n\n────────────────────────\n\n")
      : data.answer;
    showAnswer(answer);

    const history = await getHistory();
    history.unshift({
      question,
      answer,
      model: data.mode === "compare" ? "Comparação de modelos" : data.model,
      createdAt: Date.now()
    });
    localStorage.setItem("oracle-history", JSON.stringify(history.slice(0, 30)));
    await renderHistory();
  } catch (error) {
    showAnswer(`Não foi possível analisar: ${error.message}\n\nConfira o servidor, os créditos da conta OpenRouter e a lista de modelos com visão.`);
  } finally {
    state.busy = false;
    $("#analyze").textContent = "ANALISAR CAPTURA ✦";
    updateAnalyzeButton();
    if ($("#auto-analyze").checked && state.lastImage !== imageToAnalyze) {
      state.pendingAutoAnalysis = false;
      requestAutoAnalysis();
    } else {
      state.pendingAutoAnalysis = false;
    }
  }
}

$("#start-capture").addEventListener("click", startCapture);
$("#pause-capture").addEventListener("click", pauseCapture);
$("#stop-capture").addEventListener("click", stopCapture);
$("#refresh-sources").addEventListener("click", refreshSources);
$("#capture-interval").addEventListener("change", () => {
  if (state.stream && !state.paused) beginTimer();
});
$("#practice-confirm").addEventListener("change", () => {
  if (!$("#practice-confirm").checked && state.stream) stopCapture();
  updateAnalyzeButton();
});
$("#model").addEventListener("change", updateAnalyzeButton);
$("#analyze").addEventListener("click", analyzeCapture);
$("#auto-analyze").addEventListener("change", () => {
  state.pendingAutoAnalysis = false;
  if ($( "#auto-analyze" ).checked) requestAutoAnalysis();
});
$("#minimize").addEventListener("click", () => window.oracleDesktop.minimize());
$("#close").addEventListener("click", () => window.oracleDesktop.close());
$("#copy-result").addEventListener("click", async () => {
  if (state.lastAnswer) await navigator.clipboard.writeText(state.lastAnswer);
});
$("#clear-history").addEventListener("click", async () => {
  localStorage.removeItem("oracle-history");
  await renderHistory();
});

window.oracleDesktop.onServerStatus(setServerStatus);
window.addEventListener("beforeunload", stopCapture);

setCaptureButtons(false, false);
refreshSources();
loadModels();
renderHistory();
