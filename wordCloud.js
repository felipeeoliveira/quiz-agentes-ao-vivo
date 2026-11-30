/**
 * Análise das respostas abertas → nuvem de palavras.
 * Sem API externa: normaliza PT-BR, remove stopwords, agrupa sinônimos/temas.
 * Se OPENAI_API_KEY (ou GROQ_API_KEY) existir, enriquece com temas via LLM.
 */

const STOPWORDS = new Set(
  `
a à ao aos as àquelas àqueles aquilo as o os um uma uns umas
de da do das dos em no na nos nas por para pra pelo pela pelos pelas
com sem sob sobre entre até contra desde após ante per
e ou mas porém contudo entretanto logo pois que se como quando onde
quem qual quais cujo cujos cuja cujas
eu tu ele ela nós vos eles elas me te lhe nos lhes mim ti
meu minha meus minhas teu tua teus tuas seu sua seus suas nosso nossa
isso isto aquilo este esta estes estas esse essa esses essas aquele aquela
ser estar ter haver ir vir poder dever querer fazer
é são era eram foi foram ser sendo sido está estão estava estavam
tem têm tinha tinham há houve
muito muita muitos muitas pouco pouca poucos poucas mais menos tão tanto
já ainda também só apenas bem mal sim não nao nem nunca jamais
aqui ali aí então entao porque porquê pois
hoje dia dias vez vezes tudo todos todas todo toda outro outra outros outras
algo alguém alguém alguma alguns algumas cada qualquer
vai vou vamos vamos preciso precisa precisam acho acha
cliente clientes campo ajudar ajuda ajudem devemos deve
dificulta dificulta dificuldade dificuldades mais hoje
`.trim().split(/\s+/)
);

/** Agrupa variações em um rótulo canônico (tema) */
const SYNONYMS = {
  tempo: "tempo",
  tempos: "tempo",
  horário: "tempo",
  horario: "tempo",
  agenda: "agenda",
  agendas: "agenda",
  agendamento: "agenda",
  deslocamento: "deslocamento",
  deslocamentos: "deslocamento",
  viagem: "deslocamento",
  viagens: "deslocamento",
  distância: "deslocamento",
  distancia: "deslocamento",
  estrada: "deslocamento",
  estradas: "deslocamento",
  logística: "logística",
  logistica: "logística",
  transporte: "logística",
  ferramenta: "ferramentas",
  ferramentas: "ferramentas",
  sistema: "sistemas",
  sistemas: "sistemas",
  aplicativo: "sistemas",
  app: "sistemas",
  apps: "sistemas",
  tecnologia: "tecnologia",
  internet: "conectividade",
  conexão: "conectividade",
  conexao: "conectividade",
  sinal: "conectividade",
  wifi: "conectividade",
  offline: "conectividade",
  treinamento: "capacitação",
  capacitação: "capacitação",
  capacitacao: "capacitação",
  conhecimento: "capacitação",
  processo: "processos",
  processos: "processos",
  burocracia: "burocracia",
  burocrático: "burocracia",
  burocratico: "burocracia",
  aprovação: "burocracia",
  aprovacao: "burocracia",
  comunicação: "comunicação",
  comunicacao: "comunicação",
  alinhar: "comunicação",
  alinhamento: "comunicação",
  suporte: "suporte",
  apoio: "suporte",
  autonomia: "autonomia",
  prioridade: "prioridades",
  prioridades: "prioridades",
  demanda: "demandas",
  demandas: "demandas",
  pressão: "pressão",
  pressao: "pressão",
  meta: "metas",
  metas: "metas",
  visita: "visitas",
  visitas: "visitas",
  presencial: "presencial",
  remoto: "remoto",
  home: "remoto",
  custo: "custo",
  custos: "custo",
  orçamento: "custo",
  orcamento: "custo",
  recurso: "recursos",
  recursos: "recursos",
  gente: "pessoas",
  pessoas: "pessoas",
  equipe: "equipe",
  times: "equipe",
  time: "equipe",
  líder: "liderança",
  lider: "liderança",
  liderança: "liderança",
  lideranca: "liderança",
  informação: "informação",
  informacao: "informação",
  dados: "informação",
  relatório: "informação",
  relatorio: "informação",
  relatórios: "informação",
  relatorios: "informação",
  agente: "agentes",
  agentes: "agentes",
  ia: "IA",
  inteligência: "IA",
  inteligencia: "IA",
  artificial: "IA",
  its: "ITS",
  maestro: "MAESTRO",
  cursor: "CURSOR",
  advisor: "advisor",
};

const LABELS = {
  tempo: "Tempo",
  agenda: "Agenda",
  deslocamento: "Deslocamento",
  logística: "Logística",
  ferramentas: "Ferramentas",
  sistemas: "Sistemas",
  tecnologia: "Tecnologia",
  conectividade: "Conectividade",
  capacitação: "Capacitação",
  processos: "Processos",
  burocracia: "Burocracia",
  comunicação: "Comunicação",
  suporte: "Suporte",
  autonomia: "Autonomia",
  prioridades: "Prioridades",
  demandas: "Demandas",
  pressão: "Pressão",
  metas: "Metas",
  visitas: "Visitas",
  presencial: "Presencial",
  remoto: "Remoto",
  custo: "Custo",
  recursos: "Recursos",
  pessoas: "Pessoas",
  equipe: "Equipe",
  liderança: "Liderança",
  informação: "Informação",
  agentes: "Agentes",
  IA: "IA",
  ITS: "ITS",
  MAESTRO: "MAESTRO",
  CURSOR: "CURSOR",
  advisor: "Advisor",
};

function stripAccents(s) {
  return s.normalize("NFD").replace(/[\u0300-\u036f]/g, "");
}

function normalizeToken(raw) {
  let t = String(raw || "")
    .toLowerCase()
    .replace(/[^\p{L}\p{N}#+-]/gu, "");
  if (t.length < 3) return null;
  if (/^\d+$/.test(t)) return null;
  if (STOPWORDS.has(t)) return null;

  const key = stripAccents(t);
  if (STOPWORDS.has(key)) return null;

  if (SYNONYMS[t]) return SYNONYMS[t];
  if (SYNONYMS[key]) return SYNONYMS[key];

  // plural simples
  if (t.endsWith("ões")) t = t.slice(0, -3) + "ão";
  else if (t.endsWith("ães")) t = t.slice(0, -3) + "ão";
  else if (t.endsWith("ais")) t = t.slice(0, -2) + "al";
  else if (t.endsWith("ns")) t = t.slice(0, -2) + "m";
  else if (t.endsWith("s") && t.length > 4) t = t.slice(0, -1);

  if (SYNONYMS[t]) return SYNONYMS[t];
  if (STOPWORDS.has(t)) return null;
  return t;
}

function extractBigrams(tokens) {
  const out = [];
  for (let i = 0; i < tokens.length - 1; i++) {
    const a = tokens[i];
    const b = tokens[i + 1];
    if (!a || !b) continue;
    // bigramas úteis curtos
    out.push(`${a} ${b}`);
  }
  return out;
}

function analyzeTexts(texts) {
  const counts = new Map();
  const samples = [];

  for (const item of texts) {
    const text = String(item.text || item || "").trim();
    if (!text) continue;
    samples.push(text);

    const rawTokens = text.toLowerCase().split(/\s+/);
    const tokens = [];
    for (const raw of rawTokens) {
      const n = normalizeToken(raw);
      if (n) {
        tokens.push(n);
        counts.set(n, (counts.get(n) || 0) + 1);
      }
    }
    for (const bg of extractBigrams(tokens)) {
      // bigramas pesam um pouco mais se ambos são temas conhecidos
      const [x, y] = bg.split(" ");
      if (LABELS[x] || LABELS[y] || SYNONYMS[x] || SYNONYMS[y]) {
        counts.set(bg, (counts.get(bg) || 0) + 1.5);
      }
    }
  }

  const words = [...counts.entries()]
    .map(([word, weight]) => ({
      word,
      label: LABELS[word] || word.replace(/\b\w/g, (c) => c.toUpperCase()),
      weight: Math.round(weight * 10) / 10,
    }))
    .filter((w) => w.weight >= 1)
    .sort((a, b) => b.weight - a.weight)
    .slice(0, 40);

  const themes = words
    .filter((w) => LABELS[w.word] || w.word.includes(" "))
    .slice(0, 8)
    .map((w) => w.label);

  return {
    words,
    themes,
    summary:
      themes.length > 0
        ? `Temas mais citados: ${themes.slice(0, 5).join(", ")}.`
        : words.length
          ? "Nuvem gerada a partir das respostas da plateia."
          : "Aguardando respostas para montar a nuvem.",
    engine: "local-nlp",
  };
}

async function enrichWithAI(texts, base) {
  const key = process.env.OPENAI_API_KEY || process.env.GROQ_API_KEY;
  if (!key || texts.length < 2) return base;

  const isGroq = Boolean(process.env.GROQ_API_KEY) && !process.env.OPENAI_API_KEY;
  const endpoint = isGroq
    ? "https://api.groq.com/openai/v1/chat/completions"
    : "https://api.openai.com/v1/chat/completions";
  const model =
    process.env.OPENAI_MODEL ||
    (isGroq ? "llama-3.1-8b-instant" : "gpt-4o-mini");

  const joined = texts
    .slice(0, 60)
    .map((t, i) => `${i + 1}. ${String(t.text || t).slice(0, 280)}`)
    .join("\n");

  try {
    const res = await fetch(endpoint, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${key}`,
      },
      body: JSON.stringify({
        model,
        temperature: 0.2,
        response_format: { type: "json_object" },
        messages: [
          {
            role: "system",
            content:
              "Você analisa respostas de pesquisa em português. Extraia temas e palavras-chave para uma nuvem de palavras. Responda só JSON: {\"summary\":\"...\",\"words\":[{\"label\":\"Tema\",\"weight\":number}]} com 8 a 25 palavras, weight de 1 a 20.",
          },
          {
            role: "user",
            content: `Pergunta: O que dificulta estar próximo do cliente no campo e como ajudar?\n\nRespostas:\n${joined}`,
          },
        ],
      }),
    });
    if (!res.ok) return base;
    const data = await res.json();
    const content = data.choices?.[0]?.message?.content;
    if (!content) return base;
    const parsed = JSON.parse(content);
    const aiWords = (parsed.words || [])
      .map((w) => ({
        word: String(w.label || w.word || "").toLowerCase(),
        label: String(w.label || w.word || ""),
        weight: Number(w.weight) || 1,
      }))
      .filter((w) => w.label)
      .sort((a, b) => b.weight - a.weight)
      .slice(0, 40);
    if (!aiWords.length) return base;
    return {
      words: aiWords,
      themes: aiWords.slice(0, 8).map((w) => w.label),
      summary: parsed.summary || base.summary,
      engine: isGroq ? "groq" : "openai",
    };
  } catch (_) {
    return base;
  }
}

let cacheKey = "";
let cacheValue = null;
let cacheAt = 0;
let pending = null;

async function buildWordCloud(texts) {
  const key = texts.map((t) => t.text || t).join("\n");
  if (key === cacheKey && cacheValue && Date.now() - cacheAt < 8000) {
    return cacheValue;
  }

  const base = analyzeTexts(texts);
  if (!pending) {
    pending = enrichWithAI(texts, base)
      .then((enriched) => {
        cacheKey = key;
        cacheValue = enriched;
        cacheAt = Date.now();
        pending = null;
        return enriched;
      })
      .catch(() => {
        pending = null;
        cacheKey = key;
        cacheValue = base;
        cacheAt = Date.now();
        return base;
      });
  }

  // Resposta imediata com NLP local; AI atualiza no próximo poll
  if (cacheValue && cacheKey === key) return cacheValue;
  cacheKey = key;
  cacheValue = base;
  cacheAt = Date.now();
  return base;
}

module.exports = { buildWordCloud, analyzeTexts };
