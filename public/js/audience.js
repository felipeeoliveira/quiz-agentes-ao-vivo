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
  let joined = Boolean(participantId);
  let selectedChoice = null;
  let lastAnsweredId = Number(sessionStorage.getItem("quizLastAnswered") || 0) || null;
  let currentQuestion = null;
  let serverState = null;

  async function api(path, options = {}) {
    const headers = { "Content-Type": "application/json", ...(options.headers || {}) };
    if (participantId) headers["X-Participant-Id"] = participantId;
    const res = await fetch(path, { ...options, headers });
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

    show("questionPanel");
    els.qNumber.textContent = String(q.id);
    els.qTitle.textContent = q.title;
    els.answerStatus.textContent = "";
    els.answerStatus.className = "status";
    els.sendBtn.disabled = !state.acceptingAnswers;

    if (q.type === "choice_hours") {
      els.choiceBlock.classList.remove("hidden");
      els.openBlock.classList.add("hidden");
      els.hoursLabel.textContent = q.hoursLabel;
      els.hoursRange.min = q.hoursMin;
      els.hoursRange.max = q.hoursMax;
      renderChoices(q);
    } else {
      els.choiceBlock.classList.add("hidden");
      els.openBlock.classList.remove("hidden");
      els.openText.value = "";
      els.openCount.textContent = "0";
    }
  }

  function applyState(state) {
    serverState = state;
    els.peopleCount.textContent = String(state.participants || 0);

    if (!joined) {
      show("joinPanel");
      return;
    }

    if (state.phase === "lobby" || !state.question) {
      if (state.phase === "lobby") {
        lastAnsweredId = null;
        sessionStorage.removeItem("quizLastAnswered");
      }
      show("waitPanel");
      return;
    }

    renderQuestion(state);
  }

  async function joinSession() {
    els.joinStatus.textContent = "Entrando…";
    els.joinStatus.className = "status";
    els.joinBtn.disabled = true;
    try {
      const data = await api("/api/join", {
        method: "POST",
        body: "{}",
      });
      participantId = data.id;
      sessionStorage.setItem("quizParticipantId", participantId);
      joined = true;
      els.joinStatus.textContent = "Você entrou!";
      els.joinStatus.className = "status ok";
      if (serverState) applyState(serverState);
      else show("waitPanel");
    } catch (err) {
      els.joinStatus.textContent = err.message;
      els.joinStatus.className = "status error";
    } finally {
      els.joinBtn.disabled = false;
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

  function connectEvents() {
    const es = new EventSource("/api/events");
    es.addEventListener("state", (ev) => {
      try {
        applyState(JSON.parse(ev.data));
      } catch (_) {}
    });
  }

  setInterval(() => {
    if (!participantId) return;
    api("/api/ping", { method: "POST", body: "{}" }).catch(() => {});
  }, 15000);

  if (joined) show("waitPanel");
  connectEvents();
})();
