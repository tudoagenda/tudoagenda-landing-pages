/**
 * Origem de aquisição que vai junto do cadastro (A1 do diagnóstico de funil
 * ATLAS, 01/12/2026). O backend grava em `profile_attribution`.
 *
 * Diferente da atribuição dos eventos do GTM (`analytics/dataLayer.ts`, que
 * vive no sessionStorage e some ao trocar de aba ou sair do navegador do
 * Instagram), esta é o PRIMEIRO toque e fica 30 dias no localStorage: a dona
 * que chega pelo anúncio e volta dias depois para se cadastrar continua
 * atribuída à campanha.
 */
export const SIGNUP_ATTRIBUTION_KEY = "agendabela_first_touch";
export const SIGNUP_ATTRIBUTION_TTL_MS = 30 * 24 * 60 * 60 * 1000;

const URL_KEYS = {
  utm_source: "utmSource",
  utm_medium: "utmMedium",
  utm_campaign: "utmCampaign",
  utm_content: "utmContent",
  utm_term: "utmTerm",
  fbclid: "fbclid",
  gclid: "gclid",
} as const;

export interface SignupAttribution {
  utmSource?: string;
  utmMedium?: string;
  utmCampaign?: string;
  utmContent?: string;
  utmTerm?: string;
  fbclid?: string;
  gclid?: string;
  fbp?: string;
  fbc?: string;
  landingPath?: string;
  referrer?: string;
}

interface Stored {
  at: number;
  data: SignupAttribution;
}

/** Lê UTMs e ids de clique de uma query string. Puro, para teste. */
export function attributionFromSearch(search: string): SignupAttribution {
  const params = new URLSearchParams(search);
  const out: SignupAttribution = {};
  for (const [param, field] of Object.entries(URL_KEYS)) {
    const value = params.get(param);
    if (value) out[field] = value;
  }
  return out;
}

/** Valor de um cookie pelo nome, num `document.cookie`. Puro, para teste. */
export function cookieValue(cookies: string, name: string): string | undefined {
  for (const part of cookies.split(";")) {
    const [k, ...v] = part.trim().split("=");
    if (k === name && v.length) return decodeURIComponent(v.join("="));
  }
  return undefined;
}

/**
 * Chamada em toda página de entrada: grava o primeiro toque se a URL traz
 * campanha e ainda não há um válido (menos de 30 dias).
 */
export function captureFirstTouch(now = Date.now()): void {
  if (typeof window === "undefined") return;
  try {
    const fromUrl = attributionFromSearch(window.location.search);
    if (Object.keys(fromUrl).length === 0) return;
    const raw = window.localStorage.getItem(SIGNUP_ATTRIBUTION_KEY);
    const existing = raw ? (JSON.parse(raw) as Stored) : null;
    if (existing && now - existing.at < SIGNUP_ATTRIBUTION_TTL_MS) return;
    const stored: Stored = {
      at: now,
      data: {
        ...fromUrl,
        landingPath: window.location.pathname,
        referrer: document.referrer || undefined,
      },
    };
    window.localStorage.setItem(SIGNUP_ATTRIBUTION_KEY, JSON.stringify(stored));
  } catch {
    // Storage bloqueado: o cadastro segue sem atribuição.
  }
}

/** O que vai no cadastro: primeiro toque válido + cookies da Meta de agora. */
export function getSignupAttribution(now = Date.now()): SignupAttribution | undefined {
  if (typeof window === "undefined") return undefined;
  let data: SignupAttribution = {};
  try {
    const raw = window.localStorage.getItem(SIGNUP_ATTRIBUTION_KEY);
    const stored = raw ? (JSON.parse(raw) as Stored) : null;
    if (stored && now - stored.at < SIGNUP_ATTRIBUTION_TTL_MS) data = { ...stored.data };
  } catch {
    data = {};
  }
  if (Object.keys(data).length === 0) {
    data = { ...attributionFromSearch(window.location.search) };
  }
  const fbp = cookieValue(document.cookie, "_fbp");
  const fbc = cookieValue(document.cookie, "_fbc");
  if (fbp) data.fbp = fbp;
  if (fbc) data.fbc = fbc;
  return Object.keys(data).length > 0 ? data : undefined;
}

const MAX_LEN: Record<keyof SignupAttribution, number> = {
  utmSource: 200,
  utmMedium: 200,
  utmCampaign: 300,
  utmContent: 300,
  utmTerm: 300,
  fbclid: 500,
  gclid: 500,
  fbp: 300,
  fbc: 500,
  landingPath: 300,
  referrer: 500,
};

/**
 * Só as chaves conhecidas, como string, dentro do teto do backend. Usada pela
 * rota do servidor antes de repassar: corpo do navegador não é confiável e um
 * campo fora do DTO daria 400 no backend (forbidNonWhitelisted).
 */
export function sanitizeSignupAttribution(input: unknown): SignupAttribution | undefined {
  if (!input || typeof input !== "object" || Array.isArray(input)) return undefined;
  const out: SignupAttribution = {};
  for (const [key, max] of Object.entries(MAX_LEN) as [keyof SignupAttribution, number][]) {
    const value = (input as Record<string, unknown>)[key];
    if (typeof value === "string" && value.trim()) out[key] = value.trim().slice(0, max);
  }
  return Object.keys(out).length > 0 ? out : undefined;
}
