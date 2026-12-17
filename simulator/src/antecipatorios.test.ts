// Testes antecipatórios (A109): metamórfico + golden + combinatorial.
import { describe, expect, it } from "vitest";
import { daysRemaining, gasRemainingKg, remainingPct } from "./gasMath.js";

describe("antecipatórios gás", () => {
  it("metamórfico: botijão mais pesado nunca tem menos GLP restante", () => {
    let anterior = -Infinity;
    for (const peso of [13, 15, 18, 22, 26]) {
      const restante = gasRemainingKg(peso);
      expect(restante).toBeGreaterThanOrEqual(anterior);
      anterior = restante;
    }
  });
  it("golden: percentual restante fica entre 0 e 100", () => {
    for (const peso of [0, 13, 20, 26, 40]) {
      expect(remainingPct(peso)).toBeGreaterThanOrEqual(0);
      expect(remainingPct(peso)).toBeLessThanOrEqual(100);
    }
  });
  it("combinatorial: grade de pesos gera dias restantes válidos ou null", () => {
    for (const peso of [13, 16, 20, 24, 26]) {
      const dias = daysRemaining(peso);
      expect(dias === null || (Number.isFinite(dias) && dias >= 0)).toBe(true);
    }
  });
});
