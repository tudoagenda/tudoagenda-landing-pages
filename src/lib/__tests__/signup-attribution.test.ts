import {
  attributionFromSearch,
  cookieValue,
  sanitizeSignupAttribution,
} from "../signup-attribution";

describe("signup-attribution (A1)", () => {
  it("lê UTMs e ids de clique da query", () => {
    expect(
      attributionFromSearch("?utm_source=meta&utm_campaign=bf-2026&fbclid=abc&x=1"),
    ).toEqual({ utmSource: "meta", utmCampaign: "bf-2026", fbclid: "abc" });
    expect(attributionFromSearch("")).toEqual({});
  });

  it("lê cookie da Meta", () => {
    expect(cookieValue("a=1; _fbp=fb.1.123.456; _fbc=fb.1.9.xyz", "_fbp")).toBe("fb.1.123.456");
    expect(cookieValue("a=1", "_fbc")).toBeUndefined();
  });

  it("sanitiza: só chaves conhecidas, string, com teto", () => {
    expect(
      sanitizeSignupAttribution({
        utmSource: " meta ",
        utmCampaign: "x".repeat(400),
        evil: "drop",
        fbclid: 42,
      }),
    ).toEqual({ utmSource: "meta", utmCampaign: "x".repeat(300) });
    expect(sanitizeSignupAttribution(null)).toBeUndefined();
    expect(sanitizeSignupAttribution({ evil: "x" })).toBeUndefined();
  });
});
