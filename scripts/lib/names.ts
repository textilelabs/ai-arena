// Matching the same model across sources that each spell it differently:
//   Arena       "Claude Fable 5.2 (xHigh)"
//   Epoch       "Claude Fable 5.2"
//   OpenRouter  "Anthropic: Claude Fable 5.2"
//   Hugging Face "deepseek-ai/DeepSeek-V4.1-Flash-20260910"

const VENDOR = new Set(["nvidia", "tencent", "amazon", "google", "openai", "anthropic", "xiaomi", "microsoft"]);
const FILLER = new Set([
  "preview", "latest", "instruct", "chat", "exp", "experimental", "beta", "hf", "it", "model",
  "nvfp4", "fp8", "bf16", "free", "official", "base",
]);

// Spellings no rule would catch.
const ALIASES: Record<string, string> = {
  "dola seed 2.0 pro": "doubao seed 2.0 pro",
  "dola seed 2.1 pro": "doubao seed 2.1 pro",
  "grok 4.20 1": "grok 4.20",
  "grok 4.20 multi agent": "grok 4.20",
  "hunyuan 4": "hy 4",
  "hunyuan 3": "hy 3",
};

export interface Key {
  /** Name plus size, e.g. "qwen 3.8" + "27b". */
  full: string;
  /** Name alone. */
  loose: string;
  size: string;
}

export function keyOf(raw: string): Key {
  let s = raw
    .toLowerCase()
    .normalize("NFKD")
    .replace(/^[a-z0-9 .\-/&]+:\s+/, "") // "Anthropic: Claude…"
    .replace(/^[^/\s]+\//, "") // "org/model"
    .replace(/[([].*?[)\]]/g, " ")
    .replace(/(\d)-(\d)(?!\d)(?=[-_\s]|$)/g, "$1.$2"); // claude-opus-4-5 → 4.5
  const sizes: string[] = [];
  s = s.replace(/(?<![a-z0-9.])(a?e?\d+(?:\.\d+)?[bm]|\d+(?:\.\d+)?t|\d+e)(?![a-z0-9])/g, (m) => {
    sizes.push(m);
    return " ";
  });
  const words = (s.match(/[a-z]+|\d+(?:\.\d+)*/g) ?? []).filter((w, i, all) => {
    if (FILLER.has(w)) return false;
    if (i === 0 && VENDOR.has(w) && all.length > 1) return false;
    if (/^20\d{6}$/.test(w)) return false; // 20260910
    if (/^(0[1-9]|1[0-2])([0-2]\d|3[01])$/.test(w)) return false; // 0813
    if (/^2[3-7](0[1-9]|1[0-2])$/.test(w)) return false; // 2507
    return true;
  });
  let loose = words.join(" ");
  loose = ALIASES[loose] ?? loose;
  // "235B-A22B" is sometimes written just "235B", so only the main size counts.
  const size = sizes.find((x) => /^\d.*[bmt]$/.test(x)) ?? sizes[0] ?? "";
  return { full: size ? `${loose} | ${size}` : loose, loose, size };
}

/** What people see: "Kimi K2 (Sep 2025)" and "Kimi K2 Preview" are both just "Kimi K2". */
export const plainName = (s: string) =>
  s.replace(/\s*\([^)]*\)/g, "").replace(/[\s-]+preview$/i, "").replace(/\s+/g, " ").trim() || s;

/** "Muse Glimmer 1.5 INT4" is a compressed copy, not another model. */
export const isCopy = (s: string) => /[-_ (](int|fp|nvfp|mxfp)\d+\b/i.test(s);

export const slug = (s: string) =>
  s.toLowerCase().normalize("NFKD").replace(/[^a-z0-9.]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 80);

// ---------------------------------------------------------------------------
// Labs
// ---------------------------------------------------------------------------

const LABS: [key: string, name: string, match: RegExp][] = [
  ["openai", "OpenAI", /^~?openai/],
  ["anthropic", "Anthropic", /^~?anthropic/],
  ["google", "Google", /^~?google|deepmind/],
  ["meta", "Meta", /^~?(meta|facebook)/],
  ["xai", "xAI", /^~?x-?ai\b|spacexsi|spacexai/],
  ["deepseek", "DeepSeek", /^~?deepseek/],
  ["alibaba", "Alibaba (Qwen)", /^~?(alibaba|qwen)/],
  ["moonshot", "Moonshot (Kimi)", /^~?moonshot/],
  ["zhipu", "Z.ai (GLM)", /^~?(z-?\.?ai|zhipu|thudm)/],
  ["mistral", "Mistral", /^~?mistral/],
  ["minimax", "MiniMax", /^~?minimax/],
  ["microsoft", "Microsoft", /^~?microsoft/],
  ["amazon", "Amazon", /^~?amazon/],
  ["nvidia", "NVIDIA", /^~?nvidia/],
  ["cohere", "Cohere", /^~?cohere/],
  ["bytedance", "ByteDance", /^~?bytedance|^seed\b/],
  ["tencent", "Tencent", /^~?tencent/],
  ["baidu", "Baidu", /^~?baidu/],
  ["xiaomi", "Xiaomi", /^~?xiaomi/],
  ["meituan", "Meituan", /^~?meituan/],
  ["stepfun", "StepFun", /^~?stepfun/],
  ["ibm", "IBM", /^~?ibm/],
  ["ai2", "Ai2", /^~?(allenai|ai2|allen inst)/],
  ["ai21", "AI21 Labs", /^~?ai21/],
  ["nous", "Nous Research", /^~?nous/],
  ["inclusionai", "InclusionAI", /^~?(inclusionai|ant[- ]?(group|ling))/],
  ["thinkingmachines", "Thinking Machines", /^~?thinking ?machines/],
  ["primeintellect", "Prime Intellect", /^~?prime-? ?intellect/],
  ["reka", "Reka AI", /^~?reka/],
  ["liquid", "Liquid AI", /^~?liquid/],
  ["huggingface", "Hugging Face", /^~?hugging ?face/],
  ["blackforest", "Black Forest Labs", /^~?(bfl|black-? ?forest)/],
  ["kuaishou", "Kuaishou (Kling)", /^~?(kuaishou|kling|klingai|kwai)/],
];

const names = new Map(LABS.map(([k, n]) => [k, n]));

/** Fold a source's organisation label onto one lab key. */
export function labKey(raw: string | null | undefined): string {
  const first = (raw ?? "").split(/[,;]/)[0].trim().toLowerCase();
  if (!first) return "independent";
  for (const [key, , re] of LABS) if (re.test(first)) return key;
  return slug(first) || "independent";
}

export function labName(key: string, raw?: string | null): string {
  if (names.has(key)) return names.get(key)!;
  if (key === "independent") return "Independent";
  const label = (raw ?? key).split(/[,;]/)[0].trim();
  if (/[A-Z]/.test(label)) return label;
  return label.replace(/[-_]+/g, " ").replace(/\b\w/g, (c) => c.toUpperCase()).replace(/\bAi\b/g, "AI");
}
