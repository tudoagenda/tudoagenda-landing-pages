import { APP_STORE_URL, appStoreUrl } from "../app-stores";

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
