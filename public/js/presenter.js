(() => {
  const els = {
    peopleCount: document.getElementById("peopleCount"),
    qNav: document.getElementById("qNav"),
    btnLobby: document.getElementById("btnLobby"),
    btnOpen: document.getElementById("btnOpen"),
    btnClose: document.getElementById("btnClose"),
    btnReset: document.getElementById("btnReset"),
    lobbyView: document.getElementById("lobbyView"),
    questionView: document.getElementById("questionView"),
    lobbyPeople: document.getElementById("lobbyPeople"),
    qrImage: document.getElementById("qrImage"),
    joinUrl: document.getElementById("joinUrl"),
    stageQNumber: document.getElementById("stageQNumber"),
    stageStatus: document.getElementById("stageStatus"),
    stageTitle: document.getElementById("stageTitle"),
    statAnswered: document.getElementById("statAnswered"),
    statPeople: document.getElementById("statPeople"),
    statAvgHours: document.getElementById("statAvgHours"),
    avgCard: document.getElementById("avgCard"),
    choiceCharts: document.getElementById("choiceCharts"),
    openCharts: document.getElementById("openCharts"),
    bars: document.getElementById("bars"),
    hoursChart: document.getElementById("hoursChart"),
    hoursChartBlock: document.getElementById("hoursChartBlock"),
    textsFeed: document.getElementById("textsFeed"),
  };

  const OPTION_LABELS = {
    a: "Sempre",
    b: "Às vezes",
    c: "Nunca",
    d: "Nem sei o que é",
  };

  let meta = [];

  async function api(path, body) {
    const res = await fetch(path, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body || {}),
      cache: "no-store",
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.error || "Falha");
    return data;
  }

  function shortTitle(_title, id) {
    if (id === 1) return "Agente ITS";
    if (id === 2) return "Agente MAESTRO";
    if (id === 3) return "Agente CURSOR";
    if (id === 4) return "Próximo do cliente";
    return `Pergunta ${id}`;
  }

  function renderNav(state) {
    els.qNav.innerHTML = "";
    for (const q of state.questionsMeta || meta) {
      const btn = document.createElement("button");
      btn.type = "button";
      const answered = state.stats?.[q.id]?.answered || 0;
      btn.className = state.activeQuestionId === q.id ? "active" : "";
      btn.innerHTML = `<strong>Pergunta ${q.id}</strong><small>${shortTitle(q.title, q.id)} · ${answered} resp.</small>`;
      btn.addEventListener("click", async () => {
        try {
          await api("/api/presenter/set-question", { id: q.id });
          await pullState();
        } catch (err) {
          alert(err.message);
        }
      });
      els.qNav.appendChild(btn);
    }
  }

  function avg(arr) {
    if (!arr.length) return null;
    const sum = arr.reduce((a, b) => a + b, 0);
    return Math.round((sum / arr.length) * 10) / 10;
  }

  function renderBars(choices, total) {
    els.bars.innerHTML = "";
    for (const key of ["a", "b", "c", "d"]) {
      const count = choices[key] || 0;
      const pct = total ? Math.round((count / total) * 100) : 0;
      const row = document.createElement("div");
      row.className = "bar-row";
      row.innerHTML = `
        <div class="bar-label">${OPTION_LABELS[key]}</div>
        <div class="bar-track"><div class="bar-fill ${key}" style="width:${pct}%"></div></div>
        <div class="bar-count">${count}</div>
      `;
      els.bars.appendChild(row);
    }
  }

  function renderHours(hours) {
    const buckets = Array.from({ length: 20 }, () => 0);
    for (const h of hours) {
      const idx = Math.min(20, Math.max(1, Math.round(h))) - 1;
      buckets[idx] += 1;
    }
    const max = Math.max(1, ...buckets);
    els.hoursChart.innerHTML = "";
    buckets.forEach((count, i) => {
      const col = document.createElement("div");
      col.className = "hour-col";
      const height = count ? Math.max(8, Math.round((count / max) * 110)) : 2;
      col.innerHTML = `
        <div class="hour-bar" style="height:${height}px" title="${i + 1}h: ${count}"></div>
        <div class="hour-tick">${i + 1}</div>
      `;
      els.hoursChart.appendChild(col);
    });
  }

  function escapeHtml(str) {
    return String(str)
      .replaceAll("&", "&amp;")
      .replaceAll("<", "&lt;")
      .replaceAll(">", "&gt;")
      .replaceAll('"', "&quot;");
  }

  function renderTexts(texts) {
    els.textsFeed.innerHTML = "";
    if (!texts.length) {
      els.textsFeed.innerHTML = `<p class="status">Aguardando respostas abertas…</p>`;
      return;
    }
    for (const item of texts) {
      const card = document.createElement("div");
      card.className = "text-card";
      card.innerHTML = `<p>${escapeHtml(item.text)}</p>`;
      els.textsFeed.appendChild(card);
    }
  }

  function applyState(state) {
    if (!state) return;
    meta = state.questionsMeta || meta;
    els.peopleCount.textContent = String(state.participants || 0);
    els.lobbyPeople.textContent = String(state.participants || 0);
    els.statPeople.textContent = String(state.participants || 0);
    renderNav(state);

    const showLobby = state.phase === "lobby" || !state.activeQuestionId;
    els.lobbyView.classList.toggle("hidden", !showLobby);
    els.questionView.classList.toggle("hidden", showLobby);
    if (showLobby || !state.question) return;

    const q = state.question;
    const stats = state.stats[q.id];
    els.stageQNumber.textContent = String(q.id);
    els.stageTitle.textContent = q.title;
    els.stageStatus.textContent = state.acceptingAnswers ? "Aberta" : "Fechada";
    els.statAnswered.textContent = String(stats.answered || 0);

    if (q.type === "choice_hours") {
      els.choiceCharts.classList.remove("hidden");
      els.openCharts.classList.add("hidden");
      els.avgCard.classList.remove("hidden");
      const average = avg(stats.hours || []);
      els.statAvgHours.textContent = average == null ? "—" : `${average}h`;
      renderBars(stats.choices || {}, stats.answered || 0);
      renderHours(stats.hours || []);
      els.hoursChartBlock.classList.toggle("hidden", !(stats.hours || []).length);
    } else {
      els.choiceCharts.classList.add("hidden");
      els.openCharts.classList.remove("hidden");
      els.avgCard.classList.add("hidden");
      renderTexts(stats.texts || []);
    }
  }

  async function pullState() {
    try {
      const res = await fetch("/api/state", { cache: "no-store" });
      const state = await res.json();
      applyState(state);
    } catch (_) {}
  }

  els.btnLobby.addEventListener("click", async () => {
    await api("/api/presenter/lobby").catch(alert);
    await pullState();
  });
  els.btnOpen.addEventListener("click", async () => {
    await api("/api/presenter/open").catch(alert);
    await pullState();
  });
  els.btnClose.addEventListener("click", async () => {
    await api("/api/presenter/close").catch(alert);
    await pullState();
  });
  els.btnReset.addEventListener("click", async () => {
    if (!confirm("Zerar todas as respostas e voltar à entrada?")) return;
    await api("/api/presenter/reset").catch(alert);
    await pullState();
  });

  try {
    const es = new EventSource("/api/events");
    es.addEventListener("state", (ev) => {
      try {
        applyState(JSON.parse(ev.data));
      } catch (_) {}
    });
  } catch (_) {}

  setInterval(pullState, 1200);
  pullState();

  function setJoinLink(url) {
    const clean = url.endsWith("/") ? url : url + "/";
    els.joinUrl.textContent = clean;
    els.qrImage.style.display = "";
    els.qrImage.src =
      "https://api.qrserver.com/v1/create-qr-code/?size=280x280&margin=8&data=" +
      encodeURIComponent(clean);
    els.qrImage.onerror = () => {
      els.qrImage.alt = "QR indisponível — use o link abaixo";
      els.qrImage.style.display = "none";
    };
  }

  // Em local: preferir localhost (mesmo PC). Celular: use o IP da rede / hotspot.
  const pageOrigin = window.location.origin + "/";
  setJoinLink(pageOrigin);
  fetch("/api/info")
    .then((r) => r.json())
    .then((info) => {
      const tip = document.createElement("div");
      tip.className = "footer-note";
      tip.style.marginTop = "0.75rem";
      tip.innerHTML = `Mesmo PC: <strong>${info.localUrl}</strong><br/>Celular (mesma Wi‑Fi/hotspot): <strong>${info.joinUrl}</strong>`;
      els.joinUrl.parentElement.appendChild(tip);
    })
    .catch(() => {});
})();
