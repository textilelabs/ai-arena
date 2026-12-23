// Where new models are first spotted: OpenRouter's public catalogue (which
// lists closed models too) and Hugging Face's trending open-weight releases.
import { getJson, getText } from "./http";
import { labKey } from "./names";

export interface Listing {
  name: string;
  lab: string;
  labRaw: string;
  released: string | null;
  open: boolean | null;
  about: string | null;
  context: number | null;
  priceIn: number | null;
  priceOut: number | null;
  sees: boolean;
  makes: Makes;
  link: { label: string; url: string };
  hf: string | null;
}
export type Makes = "text" | "image" | "video" | "audio";

interface ORModel {
  id: string;
  hugging_face_id?: string | null;
  name?: string;
  created?: number;
  description?: string;
  context_length?: number;
  architecture?: { modality?: string; input_modalities?: string[]; output_modalities?: string[] };
  pricing?: Record<string, string>;
}

/** Flatten markdown and keep the first couple of sentences. */
export function brief(s: string | null | undefined, max = 280): string | null {
  const flat = (s ?? "")
    .replace(/!?\[([^\]]*)\]\([^)]*\)/g, "$1")
    .replace(/<[^>]+>/g, " ")
    .replace(/[*_`#]+/g, "")
    .replace(/\s+/g, " ")
    .trim();
  if (flat.length < 25) return null;
  if (flat.length <= max) {
    // OpenRouter cuts long blurbs off mid-sentence: end on the last whole one.
    const whole = /(\.\.\.|…)$/.test(flat) ? flat.replace(/(\.\.\.|…)$/, "").lastIndexOf(". ") : -1;
    return whole > 60 ? flat.slice(0, whole + 1) : flat;
  }
  const cut = flat.slice(0, max);
  const stop = Math.max(cut.lastIndexOf(". "), cut.lastIndexOf("! "));
  return stop > 80 ? cut.slice(0, stop + 1) : cut.replace(/\s+\S*$/, "") + "…";
}

const perMillion = (v?: string): number | null => {
  const x = Number(v);
  return v != null && Number.isFinite(x) && x > 0 ? Math.round(x * 1e6 * 1e4) / 1e4 : null;
};

export async function fetchOpenRouter(): Promise<Listing[]> {
  const { data } = await getJson<{ data?: ORModel[] }>("https://openrouter.ai/api/v1/models");
  if (!data?.length) throw new Error("empty catalogue");
  const out: Listing[] = [];
  for (const m of data) {
    const [ns, id] = (m.id ?? "").split("/");
    // "openrouter/auto" is a router, "~lab/x-latest" is a moving alias, ":free" is a routing variant.
    if (!id || ns === "openrouter" || ns.startsWith("~") || id.includes(":") || REPACK.test(id)) continue;
    const makes = m.architecture?.output_modalities ?? (m.architecture?.modality?.split("->")[1] ?? "text").split("+");
    out.push({
      name: (m.name || id).replace(/^[^:]{2,30}:\s+/, "").replace(/\s*\(free\)$/i, "").trim(),
      lab: labKey(ns),
      labRaw: (m.name?.match(/^([^:]{2,30}):\s/) ?? [])[1] ?? ns,
      released: m.created ? new Date(m.created * 1000).toISOString().slice(0, 10) : null,
      open: Boolean(m.hugging_face_id),
      about: brief(m.description),
      context: m.context_length ?? null,
      priceIn: perMillion(m.pricing?.prompt),
      priceOut: perMillion(m.pricing?.completion),
      sees: (m.architecture?.input_modalities ?? []).some((x) => x === "image" || x === "video"),
      makes: makes.includes("text") ? "text" : makes.includes("video") ? "video" : makes.includes("image") ? "image" : "audio",
      link: { label: "OpenRouter", url: `https://openrouter.ai/${m.id}` },
      hf: m.hugging_face_id || null,
    });
  }
  return out;
}

interface HFModel {
  id: string;
  downloads?: number;
  likes?: number;
  pipeline_tag?: string;
  tags?: string[];
  createdAt?: string;
}

// Repackagings and hobby edits of someone else's model, not releases.
const REPACK = /(^|[-_.])(gguf|awq|gptq|mlx|exl\d|bnb|onnx|openvino|quantized|quant|imatrix|int[248]|fp(4|8|16)|bf16|nvfp\d|w\d+a\d+|\d+bit|abliterated|uncensored|heretic|merged?|lora|qlora|finetuned?|roleplay|nsfw|draft|speculator|eagle\d?|dspark|dflash)([-_.]|$)/i;
const NOT_A_CHATBOT = /\b(tts|asr|whisper|ocr|embedding|embed|rerank(er)?|clip|vae|controlnet|reward|guard)\b/i;

export async function fetchHuggingFace(): Promise<Listing[]> {
  const q = "https://huggingface.co/api/models?sort=trendingScore&direction=-1&full=false&limit=";
  const list = await getJson<HFModel[]>(`${q}100&filter=text-generation`);
  const multi = await getJson<HFModel[]>(`${q}60&filter=image-text-to-text`).catch(() => [] as HFModel[]);
  const out: Listing[] = [];
  const seen = new Set<string>();
  for (const m of [...list, ...multi]) {
    const [ns, repo] = (m.id ?? "").split("/");
    if (!repo || seen.has(m.id)) continue;
    seen.add(m.id);
    if (REPACK.test(repo) || NOT_A_CHATBOT.test(repo.replace(/[-_.]/g, " "))) continue;
    // Known labs get in early; anyone else needs real use behind them.
    const known = KNOWN_ON_HF.has(labKey(ns));
    const likes = m.likes ?? 0;
    const downloads = m.downloads ?? 0;
    if (known ? likes < 20 && downloads < 1000 : likes < 300 || downloads < 20_000) continue;
    out.push({
      name: repo.replace(/_/g, " "),
      lab: labKey(ns),
      labRaw: ns,
      released: (m.createdAt ?? "").slice(0, 10) || null,
      open: true,
      about: null,
      context: null,
      priceIn: null,
      priceOut: null,
      sees: m.pipeline_tag === "image-text-to-text",
      makes: "text",
      link: { label: "Hugging Face", url: `https://huggingface.co/${m.id}` },
      hf: m.id,
    });
  }
  if (!list.length) throw new Error("empty list");
  return out;
}

const KNOWN_ON_HF = new Set([
  "openai", "google", "meta", "deepseek", "alibaba", "moonshot", "zhipu", "mistral", "minimax", "microsoft",
  "amazon", "nvidia", "cohere", "bytedance", "tencent", "baidu", "xiaomi", "meituan", "stepfun", "ibm", "ai2",
  "ai21", "nous", "inclusionai", "thinkingmachines", "primeintellect", "reka", "liquid", "huggingface", "xai",
]);

/** First real paragraph of a model card, for models with no description yet. */
export async function fetchCardIntro(hfId: string): Promise<string | null> {
  try {
    const md = (await getText(`https://huggingface.co/${hfId}/raw/main/README.md`)).slice(0, 60_000);
    const body = md.replace(/^---[\s\S]*?\n---/, "").split("\n").map((l) => l.trim());
    const para = body.find((l) => l.length > 80 && /^[A-Za-z*]/.test(l) && !/^[-*+]\s/.test(l) && !/https?:\/\/\S+$/.test(l));
    return brief(para);
  } catch {
    return null;
  }
}
