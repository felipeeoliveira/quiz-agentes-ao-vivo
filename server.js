const http = require("http");
const fs = require("fs");
const path = require("path");
const os = require("os");
const { URL } = require("url");
const crypto = require("crypto");
const { buildWordCloud, analyzeTexts } = require("./wordCloud");

const PORT = Number(process.env.PORT) || 3000;
const PUBLIC_DIR = path.join(__dirname, "public");
const DATA_DIR = path.join(__dirname, "data");
const STATE_FILE = path.join(DATA_DIR, "session-state.json");
const CSV_FILE = path.join(DATA_DIR, "respostas-latest.csv");

const QUESTIONS = [
  {
    id: 1,
    type: "choice_hours",
    title: "Você utiliza o agente do ITS?",
    options: [
      { id: "a", label: "Sempre" },
      { id: "b", label: "Às vezes" },
      { id: "c", label: "Nunca" },
      { id: "d", label: "Nem sei o que é" },
    ],
    followUpIf: ["a", "b"],
    hoursLabel: "Quantas horas por semana ele alivia?",
    hoursMin: 0,
    hoursMax: 10,
  },
  {
    id: 2,
    type: "choice_hours",
    title: "Você utiliza o agente MAESTRO do advisor?",
    options: [
      { id: "a", label: "Sempre" },
      { id: "b", label: "Às vezes" },
      { id: "c", label: "Nunca" },
      { id: "d", label: "Nem sei o que é" },
    ],
    followUpIf: ["a", "b"],
    hoursLabel: "Quantas horas por semana ele alivia?",
    hoursMin: 0,
    hoursMax: 10,
  },
  {
    id: 3,
    type: "choice_hours",
    title: "Você utiliza o agente CURSOR?",
    options: [
      { id: "a", label: "Sempre" },
      { id: "b", label: "Às vezes" },
      { id: "c", label: "Nunca" },
      { id: "d", label: "Nem sei o que é" },
    ],
    followUpIf: ["a", "b"],
    hoursLabel: "Quantas horas por semana ele alivia?",
    hoursMin: 0,
    hoursMax: 10,
  },
  {
    id: 4,
    type: "open",
    title:
      "O que hoje mais te dificulta de estar próximo do cliente no campo? Como acredita que devemos te ajudar?",
    maxLength: 400,
  },
];

const MIME = {
  ".html": "text/html; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".js": "application/javascript; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".png": "image/png",
  ".svg": "image/svg+xml",
  ".ico": "image/x-icon",
};

const state = {
  phase: "lobby",
  activeQuestionId: null,
  acceptingAnswers: false,
  participants: new Map(),
  wordCloudCache: null,
  responses: {
    1: new Map(),
    2: new Map(),
    3: new Map(),
    4: new Map(),
  },
};

const sseClients = new Set();

const CHOICE_LABELS = {
  a: "Sempre",
  b: "Às vezes",
  c: "Nunca",
  d: "Nem sei o que é",
};

function ensureDataDir() {
  if (!fs.existsSync(DATA_DIR)) fs.mkdirSync(DATA_DIR, { recursive: true });
}

function serializeResponses() {
  const out = {};
  for (const qid of [1, 2, 3, 4]) {
    out[qid] = [...state.responses[qid].entries()].map(([pid, res]) => ({
      participantId: pid,
      ...res,
    }));
  }
  return out;
}

function csvEscape(value) {
  const s = String(value ?? "");
  if (/[",\n\r]/.test(s)) return `"${s.replace(/"/g, '""')}"`;
  return s;
}

function buildCsv() {
  const rows = [
    [
      "pergunta_id",
      "pergunta",
      "participante_id",
      "opcao_id",
      "opcao_label",
      "horas_semana",
      "resposta_aberta",
      "respondido_em",
    ].join(","),
  ];

  for (const q of QUESTIONS) {
    for (const [pid, res] of state.responses[q.id].entries()) {
      const when = res.at ? new Date(res.at).toISOString() : "";
      if (q.type === "choice_hours") {
        rows.push(
          [
            q.id,
            csvEscape(q.title),
            csvEscape(pid),
            csvEscape(res.choice || ""),
            csvEscape(CHOICE_LABELS[res.choice] || ""),
            res.hours == null ? "" : res.hours,
            "",
            when,
          ].join(",")
        );
      } else {
        rows.push(
          [
            q.id,
            csvEscape(q.title),
            csvEscape(pid),
            "",
            "",
            "",
            csvEscape(res.text || ""),
            when,
          ].join(",")
        );
      }
    }
  }
  return rows.join("\n") + "\n";
}

function persistSession() {
  try {
    ensureDataDir();
    const payload = {
      savedAt: new Date().toISOString(),
      phase: state.phase,
      activeQuestionId: state.activeQuestionId,
      acceptingAnswers: state.acceptingAnswers,
      responses: serializeResponses(),
    };
    fs.writeFileSync(STATE_FILE, JSON.stringify(payload, null, 2), "utf8");
    fs.writeFileSync(CSV_FILE, buildCsv(), "utf8");
  } catch (err) {
    console.error("Falha ao persistir sessão:", err.message);
  }
}

function loadSession() {
  try {
    if (!fs.existsSync(STATE_FILE)) return;
    const raw = JSON.parse(fs.readFileSync(STATE_FILE, "utf8"));
    if (!raw || !raw.responses) return;
    for (const qid of [1, 2, 3, 4]) {
      state.responses[qid] = new Map();
      for (const row of raw.responses[qid] || []) {
        const { participantId, ...rest } = row;
        if (participantId) state.responses[qid].set(participantId, rest);
      }
    }
    if (raw.phase) state.phase = raw.phase;
    if (raw.activeQuestionId != null) state.activeQuestionId = raw.activeQuestionId;
    if (typeof raw.acceptingAnswers === "boolean") {
      state.acceptingAnswers = raw.acceptingAnswers;
    }
    console.log("Sessão restaurada de", STATE_FILE);
  } catch (err) {
    console.error("Falha ao carregar sessão:", err.message);
  }
}

function getLocalIPs() {
  const nets = os.networkInterfaces();
  const results = [];
  for (const name of Object.keys(nets)) {
    for (const net of nets[name] || []) {
      if (net.family === "IPv4" && !net.internal) results.push(net.address);
    }
  }
  return results;
}

function buildStats() {
  const stats = {
    1: { choices: { a: 0, b: 0, c: 0, d: 0 }, hours: [], answered: 0 },
    2: { choices: { a: 0, b: 0, c: 0, d: 0 }, hours: [], answered: 0 },
    3: { choices: { a: 0, b: 0, c: 0, d: 0 }, hours: [], answered: 0 },
    4: { texts: [], answered: 0 },
  };

  for (const qid of [1, 2, 3]) {
    for (const res of state.responses[qid].values()) {
      stats[qid].answered += 1;
      if (res.choice && stats[qid].choices[res.choice] !== undefined) {
        stats[qid].choices[res.choice] += 1;
      }
      if (typeof res.hours === "number") stats[qid].hours.push(res.hours);
    }
  }

  for (const res of state.responses[4].values()) {
    stats[4].answered += 1;
    stats[4].texts.push({ text: res.text, at: res.at });
  }
  stats[4].texts.sort((a, b) => b.at - a.at);
  // NLP local imediato; IA (se houver chave) enriquece em background
  stats[4].wordCloud =
    state.wordCloudCache ||
    analyzeTexts(stats[4].texts);
  return stats;
}

async function refreshWordCloud() {
  const texts = [...state.responses[4].values()].map((r) => ({
    text: r.text,
    at: r.at,
  }));
  state.wordCloudCache = await buildWordCloud(texts);
  broadcast();
}

function publicState() {
  return {
    phase: state.phase,
    activeQuestionId: state.activeQuestionId,
    acceptingAnswers: state.acceptingAnswers,
    question:
      state.activeQuestionId != null
        ? QUESTIONS.find((q) => q.id === state.activeQuestionId)
        : null,
    participants: state.participants.size,
    stats: buildStats(),
    questionsMeta: QUESTIONS.map((q) => ({
      id: q.id,
      type: q.type,
      title: q.title,
    })),
  };
}

function broadcast() {
  const payload = `event: state\ndata: ${JSON.stringify(publicState())}\n\n`;
  for (const res of sseClients) {
    try {
      res.write(payload);
    } catch (_) {
      sseClients.delete(res);
    }
  }
}

function sendJson(res, status, data) {
  const body = JSON.stringify(data);
  res.writeHead(status, {
    "Content-Type": "application/json; charset=utf-8",
    "Cache-Control": "no-store",
    "Access-Control-Allow-Origin": "*",
  });
  res.end(body);
}

function readBody(req) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    req.on("data", (c) => chunks.push(c));
    req.on("end", () => {
      const raw = Buffer.concat(chunks).toString("utf8");
      if (!raw) return resolve({});
      try {
        resolve(JSON.parse(raw));
      } catch (err) {
        reject(err);
      }
    });
    req.on("error", reject);
  });
}

function serveStatic(req, res, pathname) {
  let filePath = pathname === "/" ? "/index.html" : pathname;
  filePath = path.normalize(filePath).replace(/^(\.\.[/\\])+/, "");
  const absolute = path.join(PUBLIC_DIR, filePath);

  if (!absolute.startsWith(PUBLIC_DIR)) {
    res.writeHead(403);
    return res.end("Forbidden");
  }

  fs.readFile(absolute, (err, data) => {
    if (err) {
      res.writeHead(404, { "Content-Type": "text/plain; charset=utf-8" });
      return res.end("Not found");
    }
    const ext = path.extname(absolute).toLowerCase();
    res.writeHead(200, {
      "Content-Type": MIME[ext] || "application/octet-stream",
      "Cache-Control": "no-cache",
    });
    res.end(data);
  });
}

function handleJoin() {
  const id = crypto.randomUUID();
  state.participants.set(id, {
    id,
    answered: new Set(),
    lastSeen: Date.now(),
  });
  broadcast();
  return { id };
}

function handleAnswer(participantId, payload) {
  if (!state.acceptingAnswers || state.activeQuestionId == null) {
    return { error: "Respostas fechadas no momento." };
  }

  const qid = Number(payload.questionId);
  if (qid !== state.activeQuestionId) {
    return { error: "Esta pergunta não está ativa." };
  }

  const question = QUESTIONS.find((q) => q.id === qid);
  if (!question) return { error: "Pergunta inválida." };

  const participant = state.participants.get(participantId);
  if (!participant) return { error: "Entre na sessão primeiro." };

  participant.lastSeen = Date.now();

  if (question.type === "choice_hours") {
    const choice = String(payload.choice || "");
    if (!question.options.some((o) => o.id === choice)) {
      return { error: "Opção inválida." };
    }
    let hours = null;
    if (question.followUpIf.includes(choice)) {
      hours = Number(payload.hours);
      if (
        !Number.isFinite(hours) ||
        hours < question.hoursMin ||
        hours > question.hoursMax
      ) {
        return {
          error: `Informe as horas entre ${question.hoursMin} e ${question.hoursMax}.`,
        };
      }
      hours = Math.round(hours);
    }
    state.responses[qid].set(participantId, {
      choice,
      hours,
      at: Date.now(),
    });
  } else {
    const text = String(payload.text || "").trim();
    if (!text) return { error: "Escreva sua resposta." };
    state.responses[qid].set(participantId, {
      text: text.slice(0, question.maxLength || 400),
      at: Date.now(),
    });
  }

  participant.answered.add(qid);
  persistSession();
  broadcast();
  if (qid === 4) {
    refreshWordCloud().catch(() => {});
  }
  return { ok: true, questionId: qid };
}

async function handleApi(req, res, pathname) {
  if (req.method === "OPTIONS") {
    res.writeHead(204, {
      "Access-Control-Allow-Origin": "*",
      "Access-Control-Allow-Methods": "GET,POST,OPTIONS",
      "Access-Control-Allow-Headers": "Content-Type, X-Participant-Id",
    });
    return res.end();
  }

  if (pathname === "/api/info" && req.method === "GET") {
    const ips = getLocalIPs();
    const xfProto = String(req.headers["x-forwarded-proto"] || "").split(",")[0].trim();
    const xfHost = String(req.headers["x-forwarded-host"] || "").split(",")[0].trim();
    const hostHeader = String(req.headers.host || "").trim();
    const publicHost = xfHost || hostHeader;
    const isLocalHost =
      !publicHost ||
      publicHost.startsWith("localhost") ||
      publicHost.startsWith("127.0.0.1");

    let joinUrl;
    if (publicHost && !isLocalHost) {
      const proto = xfProto || (publicHost.includes("localhost") ? "http" : "https");
      // Se veio com porta local via Host, manter; túneis públicos já vêm sem porta
      const scheme = proto === "http" ? "http" : "https";
      joinUrl = `${scheme}://${publicHost}/`;
    } else if (ips[0]) {
      joinUrl = `http://${ips[0]}:${PORT}/`;
    } else {
      joinUrl = `http://localhost:${PORT}/`;
    }

    return sendJson(res, 200, {
      port: PORT,
      ips,
      joinUrl,
      presenterUrl: joinUrl.replace(/\/$/, "") + "/presenter.html",
      localUrl: `http://localhost:${PORT}/`,
    });
  }

  if (pathname === "/api/state" && req.method === "GET") {
    return sendJson(res, 200, publicState());
  }

  if (pathname === "/api/events" && req.method === "GET") {
    res.writeHead(200, {
      "Content-Type": "text/event-stream; charset=utf-8",
      "Cache-Control": "no-cache, no-transform",
      Connection: "keep-alive",
      "Access-Control-Allow-Origin": "*",
    });
    res.write(`event: state\ndata: ${JSON.stringify(publicState())}\n\n`);
    sseClients.add(res);
    const keepAlive = setInterval(() => {
      try {
        res.write(": ping\n\n");
      } catch (_) {
        clearInterval(keepAlive);
        sseClients.delete(res);
      }
    }, 20000);
    req.on("close", () => {
      clearInterval(keepAlive);
      sseClients.delete(res);
    });
    return;
  }

  let body = {};
  if (req.method === "POST") {
    try {
      body = await readBody(req);
    } catch (_) {
      return sendJson(res, 400, { error: "JSON inválido." });
    }
  }

  if (pathname === "/api/join" && req.method === "POST") {
    return sendJson(res, 200, handleJoin());
  }

  if (pathname === "/api/answer" && req.method === "POST") {
    const participantId = req.headers["x-participant-id"] || body.participantId;
    const result = handleAnswer(String(participantId || ""), body);
    if (result.error) return sendJson(res, 400, result);
    return sendJson(res, 200, result);
  }

  if (pathname === "/api/ping" && req.method === "POST") {
    const id = String(req.headers["x-participant-id"] || body.participantId || "");
    const p = state.participants.get(id);
    if (p) {
      p.lastSeen = Date.now();
      return sendJson(res, 200, {
        ok: true,
        known: true,
        participants: state.participants.size,
      });
    }
    return sendJson(res, 200, {
      ok: true,
      known: false,
      participants: state.participants.size,
    });
  }

  if (pathname === "/api/presenter/set-question" && req.method === "POST") {
    const id = Number(body.id);
    if (![1, 2, 3, 4].includes(id)) return sendJson(res, 400, { error: "id inválido" });
    state.phase = "question";
    state.activeQuestionId = id;
    state.acceptingAnswers = true;
    broadcast();
    return sendJson(res, 200, { ok: true });
  }

  if (pathname === "/api/presenter/close" && req.method === "POST") {
    state.acceptingAnswers = false;
    if (state.phase === "question") state.phase = "closed";
    broadcast();
    return sendJson(res, 200, { ok: true });
  }

  if (pathname === "/api/presenter/open" && req.method === "POST") {
    if (state.activeQuestionId != null) {
      state.acceptingAnswers = true;
      state.phase = "question";
      broadcast();
    }
    return sendJson(res, 200, { ok: true });
  }

  if (pathname === "/api/presenter/lobby" && req.method === "POST") {
    state.phase = "lobby";
    state.activeQuestionId = null;
    state.acceptingAnswers = false;
    broadcast();
    return sendJson(res, 200, { ok: true });
  }

  if (pathname === "/api/presenter/reset" && req.method === "POST") {
    // Arquiva CSV atual antes de zerar
    try {
      if (fs.existsSync(CSV_FILE)) {
        const stamp = new Date().toISOString().replace(/[:.]/g, "-");
        fs.copyFileSync(CSV_FILE, path.join(DATA_DIR, `respostas-${stamp}.csv`));
      }
    } catch (_) {}
    state.phase = "lobby";
    state.activeQuestionId = null;
    state.acceptingAnswers = false;
    state.wordCloudCache = null;
    state.responses = {
      1: new Map(),
      2: new Map(),
      3: new Map(),
      4: new Map(),
    };
    for (const p of state.participants.values()) p.answered = new Set();
    persistSession();
    broadcast();
    return sendJson(res, 200, { ok: true });
  }

  if (pathname === "/api/export.csv" && req.method === "GET") {
    const csv = buildCsv();
    persistSession();
    res.writeHead(200, {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": 'attachment; filename="respostas-quiz-agentes.csv"',
      "Cache-Control": "no-store",
      "Access-Control-Allow-Origin": "*",
    });
    res.end("\uFEFF" + csv);
    return;
  }

  sendJson(res, 404, { error: "Not found" });
}

const server = http.createServer(async (req, res) => {
  const url = new URL(req.url, `http://${req.headers.host || "localhost"}`);
  const pathname = url.pathname;

  try {
    if (pathname.startsWith("/api/")) {
      await handleApi(req, res, pathname);
      return;
    }
    serveStatic(req, res, pathname);
  } catch (err) {
    console.error(err);
    if (!res.headersSent) sendJson(res, 500, { error: "Erro interno" });
  }
});

// Remove participantes inativos (aba fechada) — 3 min
setInterval(() => {
  const cutoff = Date.now() - 180000;
  let changed = false;
  for (const [id, p] of state.participants) {
    if (p.lastSeen < cutoff) {
      state.participants.delete(id);
      changed = true;
    }
  }
  if (changed) broadcast();
}, 30000);

ensureDataDir();
loadSession();
persistSession();

server.listen(PORT, "0.0.0.0", () => {
  const ips = getLocalIPs();
  console.log("");
  console.log("========================================");
  console.log("  Quiz ao vivo — pronto");
  console.log("========================================");
  console.log(`  Apresentador: http://localhost:${PORT}/presenter.html`);
  console.log(`  Plateia:      http://localhost:${PORT}/`);
  console.log(`  Export CSV:   http://localhost:${PORT}/api/export.csv`);
  if (ips.length) console.log(`  Na rede:      http://${ips[0]}:${PORT}/`);
  console.log("========================================");
  console.log("");
});
