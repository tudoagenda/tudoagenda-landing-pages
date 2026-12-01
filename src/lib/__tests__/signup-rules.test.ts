import { isMobileBR, phoneDigitsBR } from "../signup-rules";

describe("isMobileBR (A21)", () => {
  it("aceita celular com DDD", () => {
    expect(isMobileBR(phoneDigitsBR("(11) 98888-7777"))).toBe(true);
    expect(isMobileBR(phoneDigitsBR("+55 21 99999-0000"))).toBe(true);
  });

  it("recusa fixo e número incompleto", () => {
    expect(isMobileBR(phoneDigitsBR("(11) 3333-4444"))).toBe(false);
    expect(isMobileBR(phoneDigitsBR("98888-7777"))).toBe(false);
    expect(isMobileBR("")).toBe(false);
  });
});
