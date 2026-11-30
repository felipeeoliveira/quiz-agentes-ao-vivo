/**
 * Interpreta respostas abertas → temas com sentido (não bag-of-words).
 * Opcional: OPENAI_API_KEY ou GROQ_API_KEY para enriquecer via LLM.
 */

function stripAccents(s) {
  return String(s || "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase();
}

/** Regras de interpretação: padrão no texto → tema legível */
const THEME_RULES = [
  {
    id: "tempo_agenda",
    label: "Falta de tempo / agenda cheia",
    patterns: [
      /\btempo\b/,
      /\bagenda\b/,
      /\bhor[aá]rio/,
      /\bcorreria\b/,
      /\batarefad/,
      /\b overload\b/,
      /\bsobrecarga\b/,
      /\bn[aã]o d[aá] conta\b/,
      /\bfalta de tempo\b/,
    ],
  },
  {
    id: "deslocamento",
    label: "Deslocamento até o cliente",
    patterns: [
      /\bdesloc/,
      /\bviagem/,
      /\bdist[aâ]ncia/,
      /\bestrada/,
      /\brodovia/,
      /\bkm\b/,
      /\bquil[oô]metr/,
      /\blonge\b/,
      /\blog[ií]stic/,
      /\btransporte\b/,
    ],
  },
  {
    id: "conectividade",
    label: "Internet / sinal no campo",
    patterns: [
      /\binternet\b/,
      /\bsinal\b/,
      /\bconex[aã]o/,
      /\bwifi\b/,
      /\bw[ií]-?fi\b/,
      /\boffline\b/,
      /\bonline\b/,
      /\brede\b/,
      /\b4g\b/,
      /\b5g\b/,
      /\bsem sinal\b/,
      /\bconectividad/,
    ],
  },
  {
    id: "ferramentas",
    label: "Ferramentas e sistemas",
    patterns: [
      /\bferrament/,
      /\bsistema/,
      /\baplicativ/,
      /\b\bapp\b/,
      /\bplataforma/,
      /\btecnolog/,
      /\berp\b/,
      /\bcrm\b/,
      /\blento\b/,
      /\bug\b/,
      /\bfalha (do|no) sistema/,
    ],
  },
  {
    id: "burocracia",
    label: "Burocracia / aprovações",
    patterns: [
      /\bburocr/,
      /\baprova[cç]/,
      /\bprocesso (lento|longo|pesado)/,
      /\bal[cç]ada\b/,
      /\bhierarquia\b/,
      /\bpapelada\b/,
      /\bformul[aá]rio/,
    ],
  },
  {
    id: "autonomia",
    label: "Pouco poder de decisão",
    patterns: [
      /\bautonomia\b/,
      /\bdecidir\b/,
      /\bdecis[aã]o/,
      /\bempoder/,
      /\bliberdade\b/,
      /\bsem al[cç]ada/,
    ],
  },
  {
    id: "capacitacao",
    label: "Capacitação / conhecimento",
    patterns: [
      /\bcapacita/,
      /\btreinamento/,
      /\bconhecimento/,
      /\baprend/,
      /\bhabilidade/,
      /\bskill/,
      /\borienta[cç]/,
    ],
  },
  {
    id: "comunicacao",
    label: "Comunicação / alinhamento",
    patterns: [
      /\bcomunica/,
      /\balinhamento/,
      /\balinhar/,
      /\binforma[cç]/,
      /\bfeedback/,
      /\bescuta\b/,
      /\bclareza\b/,
    ],
  },
  {
    id: "suporte",
    label: "Mais suporte da empresa",
    patterns: [
      /\bsuporte\b/,
      /\bapoio\b/,
      /\bajuda (da|do) (empresa|time|gest)/,
      /\bbackoffice\b/,
      /\bretaguarda\b/,
    ],
  },
  {
    id: "recursos",
    label: "Recursos e orçamento",
    patterns: [
      /\brecurso/,
      /\bor[cç]amento/,
      /\bcusto/,
      /\bdinheiro\b/,
      /\binvestimento/,
      /\bverba\b/,
      /\bcarro\b/,
      /\bfrota\b/,
    ],
  },
  {
    id: "demandas",
    label: "Excesso de demandas internas",
    patterns: [
      /\bdemanda/,
      /\bprioridade/,
      /\bmeta/,
      /\bpress[aã]o/,
      /\breuni[aã]o/,
      /\breunioes\b/,
      /\breuniões\b/,
      /\badminist/,
      /\brelat[oó]rio/,
      /\btarefa interna/,
    ],
  },
  {
    id: "presenca",
    label: "Presença física no campo",
    patterns: [
      /\bpresencial/,
      /\bvisita/,
      /\bfazenda/,
      /\bpropriedade/,
      /\bprodutor/,
      /\bcampo\b/,
      /\brosto a rosto/,
      /\bpessoalmente/,
    ],
  },
  {
    id: "remoto",
    label: "Trabalho remoto demais",
    patterns: [
      /\bremoto/,
      /\bhome office/,
      /\bvirtual/,
      /\bvideoconfer/,
      /\bonline demais/,
      /\bs[oó] por telefone/,
    ],
  },
  {
    id: "equipe",
    label: "Equipe / liderança",
    patterns: [
      /\bequipe\b/,
      /\btime\b/,
      /\blideran/,
      /\bgestor/,
      /\bchefia/,
      /\bpessoas\b/,
      /\bheadcount/,
      /\bfalta de gente/,
    ],
  },
  {
    id: "agentes_ia",
    label: "Agentes / IA como apoio",
    patterns: [
      /\bagente/,
      /\b\bia\b/,
      /\bintelig[eê]ncia artificial/,
      /\bcursor\b/,
      /\bmaestro\b/,
      /\bits\b/,
      /\badvisor\b/,
      /\bautomatiza/,
    ],
  },
  {
    id: "cliente_relacionamento",
    label: "Relacionamento com o cliente",
    patterns: [
      /\brelacionamento/,
      /\bconfian[cç]a/,
      /\bproximidade/,
      /\bescuta (o|do) cliente/,
      /\batendimento/,
      /\bnecessidade do cliente/,
    ],
  },
];

function matchThemes(text) {
  const raw = String(text || "").toLowerCase();
  const norm = stripAccents(raw);
  const hits = [];
  for (const rule of THEME_RULES) {
    const matched = rule.patterns.some((p) => {
      try {
        if (p.test(raw)) return true;
        // compara também versão sem acento
        const src = stripAccents(p.source);
        return new RegExp(src, p.flags || "").test(norm);
      } catch (_) {
        return false;
      }
    });
    if (matched) hits.push(rule);
  }
  return hits;
}

function analyzeTexts(texts) {
  const weights = new Map(); // id -> weight
  const labels = new Map(); // id -> label
  const evidence = new Map(); // id -> example snippet
  const n = texts.length;

  for (const item of texts) {
    const text = String(item.text || item || "").trim();
    if (!text) continue;
    const hits = matchThemes(text);
    // Se vários temas na mesma resposta, cada um conta (interpretação)
    const unique = new Map();
    for (const h of hits) unique.set(h.id, h);
    for (const h of unique.values()) {
      weights.set(h.id, (weights.get(h.id) || 0) + 1);
      labels.set(h.id, h.label);
      if (!evidence.has(h.id)) {
        evidence.set(h.id, text.slice(0, 120));
      }
    }
  }

  const words = [...weights.entries()]
    .map(([id, weight]) => ({
      word: id,
      label: labels.get(id),
      weight,
      share: n ? Math.round((weight / n) * 100) : 0,
      example: evidence.get(id) || "",
    }))
    .sort((a, b) => b.weight - a.weight || a.label.localeCompare(b.label, "pt-BR"))
    .slice(0, 14);

  const themes = words.slice(0, 6).map((w) => w.label);

  let summary = "Aguardando respostas para interpretar os temas…";
  if (words.length && n) {
    const top = words
      .slice(0, 3)
      .map((w) => `${w.label} (${w.share}%)`)
      .join("; ");
    summary = `Com base em ${n} resposta${n > 1 ? "s" : ""}, os principais obstáculos interpretados são: ${top}.`;
  }

  return {
    words,
    themes,
    summary,
    engine: "interpretacao",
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
              "Você é analista de pesquisa qualitativa em português. Interprete o SENTIDO das respostas (não repita palavras soltas). Devolva JSON: {\"summary\":\"frase interpretativa\",\"words\":[{\"label\":\"Tema curto e claro (3 a 6 palavras)\",\"weight\":number}]} com 6 a 12 temas, weight = quantas respostas falam daquilo.",
          },
          {
            role: "user",
            content: `Pergunta: O que hoje mais te dificulta de estar próximo do cliente no campo? Como devemos te ajudar?\n\nRespostas:\n${joined}`,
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
        word: String(w.label || "")
          .toLowerCase()
          .replace(/\s+/g, "_")
          .slice(0, 48),
        label: String(w.label || "").trim(),
        weight: Number(w.weight) || 1,
        share: 0,
        example: "",
      }))
      .filter((w) => w.label.length > 2)
      .sort((a, b) => b.weight - a.weight)
      .slice(0, 14);

    if (!aiWords.length) return base;
    const total = texts.length || 1;
    for (const w of aiWords) {
      w.share = Math.round((w.weight / total) * 100);
    }
    return {
      words: aiWords,
      themes: aiWords.slice(0, 6).map((w) => w.label),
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

  if (cacheValue && cacheKey === key) return cacheValue;
  cacheKey = key;
  cacheValue = base;
  cacheAt = Date.now();
  return base;
}

module.exports = { buildWordCloud, analyzeTexts };
