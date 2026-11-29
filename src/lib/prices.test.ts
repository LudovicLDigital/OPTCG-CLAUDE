import { describe, expect, it } from "vitest";
import { cardPrice, parsePriceInput, type PriceData } from "./prices";

const data = {
  prices: { "OP09-118": [2.28, 1.5, 1], "OP09-118_p1": [40, 35, 2] },
} as unknown as PriceData;

describe("prix manuel", () => {
  it("prend le prix manuel en priorité, et garde l’estimation à côté", () => {
    const p = cardPrice(
      { id: "OP09-118", code: "OP09-118", variant: 0 },
      data,
      { "OP09-118": 10 },
    );
    expect(p).toEqual({ estimate: 2.28, low: 1.5, manual: 10, unit: 10 });
  });
  it("sans prix manuel, utilise la tendance Cardmarket", () => {
    expect(
      cardPrice({ id: "OP09-118_p1", code: "OP09-118", variant: 1 }, data, {
        "OP09-118": 10,
      }).unit,
    ).toBe(40);
  });
  it("prix manuel sans estimation", () => {
    expect(
      cardPrice({ id: "X-001", code: "X-001", variant: 0 }, data, {
        "X-001": 3,
      }),
    ).toEqual({ estimate: null, low: null, manual: 3, unit: 3 });
  });
  it("lit les saisies courantes", () => {
    expect(parsePriceInput("10")).toBe(10);
    expect(parsePriceInput("11,88")).toBe(11.88);
    expect(parsePriceInput(" 11.5 € ")).toBe(11.5);
    expect(parsePriceInput("")).toBeNull();
    expect(parsePriceInput("abc")).toBeUndefined();
    expect(parsePriceInput("1,234")).toBeUndefined();
  });
});
