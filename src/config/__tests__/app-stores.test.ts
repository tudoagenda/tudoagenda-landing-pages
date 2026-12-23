import {
  APP_STORE_PROVIDER_TOKEN,
  APP_STORE_URL,
  appStoreUrl,
  appStoreUrlForSession,
} from "../app-stores";

describe("appStoreUrl", () => {
  it("sem campanha: link puro", () => {
    expect(appStoreUrl()).toBe(APP_STORE_URL);
  });

  it("com campanha e pt: os dois no link, ct cortado em 40", () => {
    expect(appStoreUrl("a".repeat(50), "123456")).toBe(
      `${APP_STORE_URL}?ct=${"a".repeat(40)}&pt=123456`,
    );
  });

  it("sem pt: só o ct", () => {
    expect(appStoreUrl("oferta", "")).toBe(`${APP_STORE_URL}?ct=oferta`);
  });
});

describe("appStoreUrlForSession", () => {
  it("leva a utm_campaign da sessão como ct, com o pt", () => {
    expect(
      appStoreUrlForSession({
        utm_source: "booking_link",
        utm_campaign: "feito_com_agenda_bela",
      }),
    ).toBe(
      `${APP_STORE_URL}?ct=feito_com_agenda_bela&pt=${APP_STORE_PROVIDER_TOKEN}`,
    );
  });

  it("troca caractere fora do permitido por _", () => {
    expect(appStoreUrlForSession({ utm_campaign: "natal 2026!" })).toBe(
      `${APP_STORE_URL}?ct=natal_2026_&pt=${APP_STORE_PROVIDER_TOKEN}`,
    );
  });

  it("sem campanha utilizável: link puro", () => {
    expect(appStoreUrlForSession()).toBe(APP_STORE_URL);
    expect(appStoreUrlForSession({ fbclid: "x" })).toBe(APP_STORE_URL);
    expect(appStoreUrlForSession({ utm_campaign: "!!" })).toBe(APP_STORE_URL);
  });
});
