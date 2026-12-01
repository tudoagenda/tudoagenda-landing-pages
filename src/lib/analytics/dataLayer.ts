import { captureFirstTouch } from "@/lib/signup-attribution";
/**
 * Helper centralizado pra push de eventos no dataLayer do GTM.
 *
 * Schema padrão (todos os eventos de landing carregam product/landing_type/landing_slug
 * pra distinguir entre produtos da Tudo Agenda e tipos de landing).
 *
 * Convenções:
 * - Naming por intenção, não por visual (resiste a redesign).
 * - Type-safe: TS bloqueia evento desconhecido ou parâmetro faltando.
 *
 * Doc: produtos/agenda-bela/medicao.md no companion-os.
 */

import type { LandingLojasSlug } from "@/config/landing-lojas";
import { detectInAppBrowser } from "@/lib/device";
import {
  fbclidSeenAt,
  newEventId,
  sendStoreClickBeacon,
} from "./storeClickBeacon";

declare global {
  interface Window {
    dataLayer?: Record<string, unknown>[];
  }
}

type CtaIntent = "primary" | "secondary";

/** Telas do cadastro sem cartão (Opção B) na landing principal. */
export type SignupStep =
  | "cadastro"
  | "ja_tem_conta"
  | "escolha"
  | "sem_cartao"
  | "cartao"
  | "aprovado"
  | "desistiu";

/** Links da landing automatize para o simulador (/agendabela/experimente?ref=...). */
export type SimulatorCtaLocation =
  | "automatize_hero_link"
  | "automatize_secao_simulador"
  | "automatize_avaliacoes";

type LandingEvent =
  | {
      event: "lp_cta_clicked";
      cta_position: string;
      cta_intent: CtaIntent;
    }
  | {
      event: "lp_form_submitted";
      form_name: string;
    }
  | {
      event: "lp_signup_completed";
      /** O mesmo event_id do CompleteRegistration da CAPI (backend
       * `signupEventId`), para a Meta deduplicar Pixel e servidor (A14). */
      event_id?: string;
    }
  | {
      event: "paywall_viewed";
      flow: "reactivation" | "manage";
      alert_kind?: string;
      landing_slug: string;
    }
  | {
      event: "checkout_opened";
      flow: "reactivation" | "new_signup";
      source: string;
    }
  /* Cadastro sem cartão (Opção B). Nada de e-mail/telefone nos eventos. */
  | {
      /** Cada tela do cadastro que aparece (cadastro = cadastro iniciado). */
      event: "signup_step_viewed";
      signup_step: SignupStep;
    }
  | {
      /** Backend respondeu 409 EMAIL_ALREADY_REGISTERED no "Criar minha conta". */
      event: "signup_email_exists";
    }
  | {
      /** 409 logo depois de um timeout/5xx desta aba: a conta foi criada. */
      event: "signup_recovered";
    }
  | {
      /** Falha de servidor/rede ao criar a conta ou abrir o checkout. */
      event: "signup_failed";
      signup_step: "cadastro" | "cartao";
      failure_reason: "invalid_data" | "rate_limited" | "already_active" | "server" | "network";
    }
  | {
      /** Escolheu cartão ou sem cartão (na Escolha, no Cartão ou no Desistiu). */
      event: "signup_path_chosen";
      signup_path: "cartao" | "sem_cartao";
      signup_step: "escolha" | "cartao" | "desistiu";
    }
  | {
      /** Voltou do checkout AbacatePay (ou o backend disse que o cartão já entrou). */
      event: "checkout_returned";
      checkout_result: "concluido" | "desistiu" | "ja_cadastrado";
    }
  | {
      /** "Reenviar link" (sem_cartao/aprovado) ou "Esqueci a senha" (ja_tem_conta). */
      event: "access_link_requested";
      signup_step: "sem_cartao" | "aprovado" | "ja_tem_conta";
    }
  | {
      /** Link da landing para o simulador (/agendabela/experimente?ref=...). */
      event: "cta_click";
      cta_location: SimulatorCtaLocation;
    }
  | {
      /** Selo de loja. Mesmo nome e parâmetros do store_click do Experimente. */
      event: "store_click";
      store: "app_store" | "google_play";
      cta_location: string;
      device_os: DeviceOs;
    };

/**
 * Eventos do "Experimente o Agenda Bela" (/agendabela/experimente).
 * São eventos de engajamento da landing: não mapear para Lead/CompleteRegistration
 * da Meta nem ocupar vagas da lista de 8 eventos de iOS (medicao.md).
 * Parâmetro que não se aplica vai como undefined explícito, nunca omitido: o GTM
 * mescla cada push ao modelo anterior e uma chave omitida herdaria o valor velho.
 */
type JourneyNumber = 1 | 2 | 3 | 4 | 5;
export type DeviceOs = "ios" | "android" | "desktop";

export type ExperimenteEvent =
  | {
      event: "lp_view";
      device_os: DeviceOs;
      /** Origem interna vinda de ?ref= (ex.: automatize_secao); undefined quando não veio. */
      ref: string | undefined;
    }
  | {
      event: "cta_click";
      cta_location: string;
    }
  | {
      event: "simulator_start";
      journey_number: JourneyNumber | null;
    }
  | {
      event: "journey_start";
      journey_number: JourneyNumber;
      /** "deep_link" quando aberta por link direto (#sinal-pix etc.); senão undefined explícito. */
      entry: "deep_link" | undefined;
    }
  | {
      event: "journey_complete";
      journey_number: JourneyNumber;
      journeys_completed: number;
    }
  | {
      /** Passo do tour concluído (ação que avança o destaque da Bela). */
      event: "journey_step";
      journey_number: JourneyNumber;
      step: number;
      step_name: string;
      step_total: number;
      duration_ms: number;
      /** Passo pulado (ação de um passo seguinte feita antes): sai com duration_ms 0. */
      skipped: true | undefined;
      entry: "deep_link" | undefined;
    }
  | {
      /** Saiu do simulador ou trocou de jornada sem concluir a atual. */
      event: "journey_exit";
      journey_number: JourneyNumber;
      last_step: number;
      last_step_name: string;
      step_total: number;
      exit_reason:
        | "sair"
        | "voltar"
        | "menu"
        | "trocar_jornada"
        | "loja"
        | "pagina_fechada";
      entry: "deep_link" | undefined;
    }
  | {
      event: "store_click";
      store: "app_store" | "google_play";
      cta_location: string;
      device_os: DeviceOs;
    };

/** Navegador interno de onde a visita veio (anúncio da Meta), pelo User-Agent. */
export type InAppBrowser = "instagram" | "facebook" | "none";

/**
 * Eventos das landings de loja (/agendabela/app-para-salao-de-beleza,
 * /agendabela/black-friday e /agendabela/oferta): sem cadastro na web, a conversão da página é o
 * clique na loja. Mesmos nomes e parâmetros do Experimente, mais in_app_browser.
 * section_view e faq_open são engajamento (o que a pessoa viu antes de decidir).
 */
export type LojasEvent =
  | {
      event: "lp_view";
      device_os: DeviceOs;
      /** Origem interna vinda de ?ref= (ex.: qr_desktop); undefined quando não veio. */
      ref: string | undefined;
      in_app_browser: InAppBrowser;
    }
  | {
      event: "store_click";
      store: "app_store" | "google_play";
      cta_location: LojasStoreCtaLocation;
      device_os: DeviceOs;
      in_app_browser: InAppBrowser;
    }
  | {
      /**
       * Link interno: simulador (?ref=...) ou os dois links do rodapé. Na
       * oferta, também o toque no cupom copiável (topo e bloco de preço).
       */
      event: "cta_click";
      cta_location:
        | "simulador_hero"
        | "simulador_avaliacoes"
        | "rodape_conheca_agenda_bela"
        | "rodape_tudo_agenda"
        | "cupom_copiar_hero"
        | "cupom_copiar_preco"
        /* Oferta: trocou de aba no "Como usar o cupom" (uma vez por aba por carga). */
        | "cupom_aba_iphone"
        | "cupom_aba_android";
    }
  | {
      /**
       * A seção entrou de fato na tela (não só encostou na borda). Uma vez por
       * seção por carga de página. Engajamento: não mapear para conversão.
       */
      event: "section_view";
      section: LojasSection;
      device_os: DeviceOs;
      in_app_browser: InAppBrowser;
    }
  | {
      /** Abriu uma pergunta das "Perguntas rápidas". Uma vez por pergunta por carga. */
      event: "faq_open";
      faq_id: LojasFaqId;
      device_os: DeviceOs;
      in_app_browser: InAppBrowser;
    };

/** Seção medida pelo section_view (data-sec no HTML de markup.ts). */
/** "cupom" só na oferta: o título do "Como usar o cupom". */
export type LojasSection = "preco" | "faq" | "cupom";

/**
 * Pergunta das landings de loja (data-faq no HTML; id em faq.ts e
 * faq-oferta.ts). Fixo e em ASCII: não acompanha a redação da pergunta.
 */
export type LojasFaqId =
  | "o_que_e"
  | "precisa_cartao"
  | "quanto_custa_depois"
  | "iphone_android"
  | "whatsapp_numero"
  | "cliente_baixar"
  /* Só na oferta. */
  | "cupom_como_funciona"
  | "cupom_onde_colocar"
  | "cupom_ja_assinou"
  | "cupom_com_teste"
  | "sem_cupom"
  | "depois_da_oferta"
  | "cancelar_antes";

/** Lugar do selo de loja na página (data-loc no HTML de markup.ts). */
export type LojasStoreCtaLocation =
  | "hero"
  | "preco"
  | "final"
  | "sticky_mobile"
  | "rodape_selo"
  /* No computador, os dois selos + QR de cada seção. */
  | "hero_selo"
  | "preco_selo"
  | "final_selo";

type LandingContext = {
  product: string;
  landing_type: "main" | "campaign";
  landing_slug: string;
};

const ATTRIBUTION_KEYS = [
  "utm_source",
  "utm_medium",
  "utm_campaign",
  "utm_content",
  "utm_term",
  "gclid",
  "fbclid",
] as const;

type AttributionKey = (typeof ATTRIBUTION_KEYS)[number];
type AttributionContext = Partial<Record<AttributionKey, string>>;

const ATTRIBUTION_STORAGE_KEY = "agendabela_landing_attribution";

/**
 * Faz push de um evento da landing principal do Agenda Bela.
 * Componentes da landing principal usam `pushAgendaBelaMainEvent`.
 * Outras landings/produtos no futuro: criar wrapper análogo.
 */
export function pushAgendaBelaMainEvent(eventData: LandingEvent): void {
  pushLandingEvent(
    eventData,
    {
      product: "agendabela",
      landing_type: "main",
      landing_slug: "automatize-seu-atendimento",
    },
    MAIN_RESET_KEYS,
  );
}

/**
 * Todo parâmetro de evento da landing principal (LandingEvent), zerado a cada
 * push para um evento não herdar o valor do anterior no modelo do GTM (ex.:
 * store/device_os de um store_click grudando no cta_click seguinte). Mesmo
 * motivo de EXPERIMENTE_RESET_KEYS. Parâmetro novo em LandingEvent entra aqui.
 * landing_slug fica de fora: vem do contexto da landing em todo push.
 */
export const MAIN_RESET_KEYS = [
  "event_id",
  "in_app_browser",
  "cta_position",
  "cta_intent",
  "form_name",
  "flow",
  "source",
  "alert_kind",
  "cta_location",
  "store",
  "device_os",
  "signup_step",
  "signup_path",
  "checkout_result",
  "failure_reason",
] as const;

/**
 * Faz push de um evento da LP de reativação do Agenda Bela.
 * Contexto: campaign, slug = reativacao. Os eventos são os mesmos da landing
 * principal (LandingEvent), então a lista de reset também é: sem ela, o
 * store/cta_location de um store_click grudaria no evento seguinte no modelo
 * do GTM.
 */
export function pushAgendaBelaReativacaoEvent(eventData: LandingEvent): void {
  pushLandingEvent(
    eventData,
    {
      product: "agendabela",
      landing_type: "campaign",
      landing_slug: "reativacao",
    },
    MAIN_RESET_KEYS,
  );
}

/**
 * Faz push de um evento da LP de lista de espera (pré-lançamento) do Agenda Bela.
 * Contexto: campaign, slug = lista-de-espera.
 */
export function pushAgendaBelaListaEsperaEvent(eventData: LandingEvent): void {
  pushLandingEvent(eventData, {
    product: "agendabela",
    landing_type: "campaign",
    landing_slug: "lista-de-espera",
  });
}

/**
 * Faz push de um evento do "Experimente o Agenda Bela" (simulador do app).
 * Contexto: campaign, slug = experimente.
 */
export function pushAgendaBelaExperimenteEvent(eventData: ExperimenteEvent): void {
  pushLandingEvent(
    eventData,
    {
      product: "agendabela",
      landing_type: "campaign",
      landing_slug: "experimente",
    },
    EXPERIMENTE_RESET_KEYS,
  );
}

/**
 * Todo parâmetro que algum evento do Experimente usa. Cada push zera todos eles
 * (undefined explícito) antes de aplicar os do evento: o GTM mescla cada push ao
 * modelo anterior, e uma chave omitida herdaria o valor do evento anterior
 * (ex.: entry=deep_link grudando na jornada seguinte). Parâmetro novo entra aqui.
 */
const EXPERIMENTE_RESET_KEYS = [
  "event_id",
  "in_app_browser",
  "journey_number",
  "journeys_completed",
  "entry",
  "step",
  "step_name",
  "step_total",
  "duration_ms",
  "skipped",
  "last_step",
  "last_step_name",
  "exit_reason",
  "cta_location",
  "store",
  "device_os",
  "ref",
] as const;

/**
 * Faz push de um evento de uma landing de loja. O landing_slug é o da rota
 * (app-para-salao-de-beleza, black-friday ou oferta), nunca o da landing
 * principal: as páginas da campanha são separadas por ele no GA4.
 */
export function pushAgendaBelaLojasEvent(
  landingSlug: LandingLojasSlug,
  eventData: LojasEvent,
): void {
  pushLandingEvent(
    eventData,
    {
      product: "agendabela",
      landing_type: "campaign",
      landing_slug: landingSlug,
    },
    LOJAS_RESET_KEYS,
  );
}

/**
 * Todo parâmetro de LojasEvent, zerado a cada push (mesmo motivo de
 * MAIN_RESET_KEYS). Parâmetro novo em LojasEvent entra aqui.
 */
export const LOJAS_RESET_KEYS = [
  "event_id",
  "cta_location",
  "store",
  "device_os",
  "ref",
  "in_app_browser",
  "section",
  "faq_id",
] as const;

/**
 * Push genérico — só usar em componentes que sabem o contexto deles.
 * Componentes da landing principal devem usar pushAgendaBelaMainEvent.
 *
 * Todo store_click, de qualquer landing, ganha aqui um event_id e é enviado
 * também ao servidor (contrato em storeClickBeacon.ts).
 */
export function pushLandingEvent(
  eventData: LandingEvent | ExperimenteEvent | LojasEvent,
  context: LandingContext,
  resetKeys: readonly string[] = [],
): void {
  if (typeof window === "undefined") return;
  window.dataLayer = window.dataLayer || [];
  // Com resetKeys, a atribuição também é zerada antes: UTM ausente nesta visita
  // não herda a da anterior no modelo do GTM.
  const reset = resetKeys.length
    ? Object.fromEntries(
        [...resetKeys, ...ATTRIBUTION_KEYS].map((k) => [k, undefined]),
      )
    : {};
  const attribution = getAttributionContext();
  const fbclidSeen = fbclidSeenAt(attribution.fbclid);
  // Só o store_click leva event_id (um UUID por clique): é o que deduplica o
  // Pixel com a API de Conversões (storeClickBeacon.ts). Em todo outro push
  // ele vai undefined explícito, para nenhum evento herdar o id do clique
  // anterior no modelo do GTM: está nas listas de reset e, para os pushes sem
  // lista, é zerado aqui também.
  if (eventData.event !== "store_click") {
    window.dataLayer.push({
      ...context,
      ...reset,
      ...attribution,
      ...eventData,
      // A14: o cadastro concluído leva o event_id que o backend usou na CAPI.
      event_id:
        eventData.event === "lp_signup_completed" ? eventData.event_id : undefined,
    });
    return;
  }
  // O que vai ao Pixel (dataLayer) e ao servidor (beacon) sai do mesmo objeto:
  // os dois caminhos mandam o mesmo custom_data. Página que não detecta o
  // navegador interno (Experimente, principal, reativação) ganha o valor aqui.
  const click = {
    store: eventData.store,
    cta_location: eventData.cta_location,
    device_os: eventData.device_os,
    in_app_browser:
      ("in_app_browser" in eventData && eventData.in_app_browser) ||
      detectInAppBrowser(),
    landing_slug: context.landing_slug,
    event_id: newEventId(),
  };
  window.dataLayer.push({
    ...context,
    ...reset,
    ...attribution,
    ...eventData,
    ...click,
  });
  sendStoreClickBeacon({
    ...click,
    fbclid: attribution.fbclid,
    fbclid_seen_at: fbclidSeen,
  });
}

/**
 * Atribuição da sessão (UTMs, gclid, fbclid), a mesma que vai em todo evento.
 * Usada pelo Experimente para repassar a origem ao link da Google Play.
 */
export function getLandingAttribution(): AttributionContext {
  if (typeof window === "undefined") return {};
  return getAttributionContext();
}

function getAttributionContext(): AttributionContext {
  const currentAttribution = readAttributionFromUrl();

  if (Object.keys(currentAttribution).length > 0) {
    persistAttribution(currentAttribution);
    // A1: primeiro toque de 30 dias para o cadastro (lib/signup-attribution).
    captureFirstTouch();
    return currentAttribution;
  }

  return readPersistedAttribution();
}

function readAttributionFromUrl(): AttributionContext {
  const params = new URLSearchParams(window.location.search);

  return ATTRIBUTION_KEYS.reduce<AttributionContext>((acc, key) => {
    const value = params.get(key);
    if (value) acc[key] = value;
    return acc;
  }, {});
}

function persistAttribution(attribution: AttributionContext): void {
  try {
    window.sessionStorage.setItem(
      ATTRIBUTION_STORAGE_KEY,
      JSON.stringify(attribution),
    );
  } catch {
    // Storage can be unavailable in restricted browsers; analytics should keep working.
  }
}

function readPersistedAttribution(): AttributionContext {
  try {
    const raw = window.sessionStorage.getItem(ATTRIBUTION_STORAGE_KEY);
    if (!raw) return {};

    const parsed = JSON.parse(raw) as AttributionContext;
    return ATTRIBUTION_KEYS.reduce<AttributionContext>((acc, key) => {
      const value = parsed[key];
      if (typeof value === "string" && value) acc[key] = value;
      return acc;
    }, {});
  } catch {
    return {};
  }
}
