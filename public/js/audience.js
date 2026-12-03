(() => {
  const els = {
    peopleCount: document.getElementById("peopleCount"),
    joinPanel: document.getElementById("joinPanel"),
    waitPanel: document.getElementById("waitPanel"),
    questionPanel: document.getElementById("questionPanel"),
    donePanel: document.getElementById("donePanel"),
    joinBtn: document.getElementById("joinBtn"),
    joinStatus: document.getElementById("joinStatus"),
    qNumber: document.getElementById("qNumber"),
    qTitle: document.getElementById("qTitle"),
    choiceBlock: document.getElementById("choiceBlock"),
    choiceGrid: document.getElementById("choiceGrid"),
    hoursBlock: document.getElementById("hoursBlock"),
    hoursLabel: document.getElementById("hoursLabel"),
    hoursRange: document.getElementById("hoursRange"),
    hoursValue: document.getElementById("hoursValue"),
    openBlock: document.getElementById("openBlock"),
    openText: document.getElementById("openText"),
    openCount: document.getElementById("openCount"),
    sendBtn: document.getElementById("sendBtn"),
    answerStatus: document.getElementById("answerStatus"),
  };

  let participantId = sessionStorage.getItem("quizParticipantId") || null;
  let joined = false;
  let joining = false;
  let selectedChoice = null;
  let lastAnsweredId = Number(sessionStorage.getItem("quizLastAnswered") || 0) || null;
  let currentQuestion = null;
  let serverState = null;
  let lastRenderedQ = null;

  async function api(path, options = {}) {
    const headers = { "Content-Type": "application/json", ...(options.headers || {}) };
    if (participantId) headers["X-Participant-Id"] = participantId;
    const res = await fetch(path, { ...options, headers, cache: "no-store" });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.error || "Falha na requisição");
    return data;
  }

  function show(panel) {
    for (const key of ["joinPanel", "waitPanel", "questionPanel", "donePanel"]) {
      els[key].classList.toggle("hidden", key !== panel);
    }
  }

  function updateHoursUI() {
    els.hoursValue.textContent = els.hoursRange.value;
    const needsHours =
      currentQuestion &&
      currentQuestion.type === "choice_hours" &&
      selectedChoice &&
      currentQuestion.followUpIf.includes(selectedChoice);
    els.hoursBlock.classList.toggle("hidden", !needsHours);
  }

  function renderChoices(question) {
    els.choiceGrid.innerHTML = "";
    selectedChoice = null;
    updateHoursUI();

    for (const opt of question.options) {
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "choice";
      btn.dataset.id = opt.id;
      btn.innerHTML = `<span class="choice-key">${opt.id.toUpperCase()}</span><span>${opt.label}</span>`;
      btn.addEventListener("click", () => {
        selectedChoice = opt.id;
        for (const child of els.choiceGrid.children) {
          child.classList.toggle("selected", child.dataset.id === opt.id);
        }
        updateHoursUI();
        els.answerStatus.textContent = "";
        els.answerStatus.className = "status";
      });
      els.choiceGrid.appendChild(btn);
    }
  }

  function renderQuestion(state) {
    const q = state.question;
    currentQuestion = q;
    if (!q) {
      show(joined ? "waitPanel" : "joinPanel");
      return;
    }

    if (lastAnsweredId === q.id) {
      show("donePanel");
      return;
    }

    const questionChanged = lastRenderedQ !== q.id;
    show("questionPanel");
    els.qNumber.textContent = String(q.id);
    els.qTitle.textContent = q.title;
    els.sendBtn.disabled = !state.acceptingAnswers;

    if (questionChanged) {
      lastRenderedQ = q.id;
      els.answerStatus.textContent = "";
      els.answerStatus.className = "status";
      if (q.type === "choice_hours") {
        els.choiceBlock.classList.remove("hidden");
        els.openBlock.classList.add("hidden");
      els.hoursLabel.textContent = q.hoursLabel;
      els.hoursRange.min = q.hoursMin;
      els.hoursRange.max = q.hoursMax;
      const mid = Math.round((Number(q.hoursMin) + Number(q.hoursMax)) / 2);
      els.hoursRange.value = String(mid);
      const minLbl = document.getElementById("hoursMinLabel");
      const maxLbl = document.getElementById("hoursMaxLabel");
      if (minLbl) minLbl.textContent = `${q.hoursMin}h`;
      if (maxLbl) maxLbl.textContent = `${q.hoursMax}h`;
      updateHoursUI();
      renderChoices(q);
      } else {
        els.choiceBlock.classList.add("hidden");
        els.openBlock.classList.remove("hidden");
        els.openText.value = "";
        els.openCount.textContent = "0";
      }
    } else {
      els.sendBtn.disabled = !state.acceptingAnswers;
    }
  }

  function applyState(state) {
    if (!state) return;
    serverState = state;
    els.peopleCount.textContent = String(state.participants || 0);

    if (!joined) {
      show("joinPanel");
      return;
    }

    if (state.phase === "lobby" || !state.question) {
      if (state.phase === "lobby") {
        lastAnsweredId = null;
        lastRenderedQ = null;
        sessionStorage.removeItem("quizLastAnswered");
      }
      show("waitPanel");
      return;
    }

    renderQuestion(state);
  }

  async function joinSession() {
    if (joining) return;
    joining = true;
    els.joinStatus.textContent = "Entrando…";
    els.joinStatus.className = "status";
    els.joinBtn.disabled = true;
    try {
      const data = await api("/api/join", { method: "POST", body: "{}" });
      participantId = data.id;
      sessionStorage.setItem("quizParticipantId", participantId);
      joined = true;
      els.joinStatus.textContent = "Você entrou!";
      els.joinStatus.className = "status ok";
      const state = await api("/api/state", { method: "GET" }).catch(() => serverState);
      applyState(state || serverState);
    } catch (err) {
      joined = false;
      els.joinStatus.textContent = err.message;
      els.joinStatus.className = "status error";
    } finally {
      joining = false;
      els.joinBtn.disabled = false;
    }
  }

  async function ensureJoined() {
    if (joining) return;
    if (!participantId) {
      await joinSession();
      return;
    }
    try {
      const ping = await api("/api/ping", { method: "POST", body: "{}" });
      if (ping.known === false) {
        participantId = null;
        sessionStorage.removeItem("quizParticipantId");
        joined = false;
        await joinSession();
      } else {
        joined = true;
      }
    } catch (_) {
      // servidor offline — tenta de novo no próximo ciclo
    }
  }

  els.joinBtn.addEventListener("click", joinSession);
  els.hoursRange.addEventListener("input", updateHoursUI);
  els.openText.addEventListener("input", () => {
    els.openCount.textContent = String(els.openText.value.length);
  });

  els.sendBtn.addEventListener("click", async () => {
    if (!currentQuestion || !serverState?.acceptingAnswers) {
      els.answerStatus.textContent = "Respostas fechadas no momento.";
      els.answerStatus.className = "status error";
      return;
    }

    els.sendBtn.disabled = true;
    try {
      await ensureJoined();
      let body;
      if (currentQuestion.type === "choice_hours") {
        if (!selectedChoice) throw new Error("Escolha uma opção.");
        body = { questionId: currentQuestion.id, choice: selectedChoice };
        if (currentQuestion.followUpIf.includes(selectedChoice)) {
          body.hours = Number(els.hoursRange.value);
        }
      } else {
        body = { questionId: currentQuestion.id, text: els.openText.value };
      }

      await api("/api/answer", { method: "POST", body: JSON.stringify(body) });
      lastAnsweredId = currentQuestion.id;
      sessionStorage.setItem("quizLastAnswered", String(lastAnsweredId));
      els.answerStatus.textContent = "Enviado!";
      els.answerStatus.className = "status ok";
      show("donePanel");
    } catch (err) {
      els.answerStatus.textContent = err.message;
      els.answerStatus.className = "status error";
      els.sendBtn.disabled = false;
    }
  });

  async function pullState() {
    try {
      const state = await api("/api/state", { method: "GET" });
      applyState(state);
    } catch (_) {}
  }

  function connectEvents() {
    try {
      const es = new EventSource("/api/events");
      es.addEventListener("state", (ev) => {
        try {
          applyState(JSON.parse(ev.data));
        } catch (_) {}
      });
    } catch (_) {}
  }

  // Polling forte — funciona mesmo se SSE cair na rede corporativa
  setInterval(pullState, 1200);
  setInterval(() => {
    if (joined) ensureJoined();
  }, 10000);

  show("joinPanel");
  connectEvents();
  pullState();
  // entra sozinho assim que a página carrega
  joinSession();
})();
