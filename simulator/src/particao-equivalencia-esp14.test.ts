import { describe, expect, it } from "vitest";
import { DEFAULT_CYLINDER, daysRemaining, remainingPct } from "./gasMath";
import { FreioTelemetria, JANELA_TELEMETRIA_MS } from "./freioTelemetria";

// ESP-14 (A183, ISTQB 4.2.1): partição de equivalência sobre o peso
// do botijão P13. Modelo: sete particoes sem sobreposição sobre o
// peso medido, incluindo as inválidas. Cobertura: 7 de 7 particoes.
const tara = DEFAULT_CYLINDER.tareKg;
const cheio = tara + DEFAULT_CYLINDER.fullGasKg;

describe("partição de equivalência: peso do botijão", () => {
  it("abaixo da tara: zero por cento, nunca negativo", () => {
    expect(remainingPct(tara - 3)).toBe(0);
  });
  it("na tara: botijão vazio", () => {
    expect(remainingPct(tara)).toBe(0);
    expect(daysRemaining(tara)).toBe(0);
  });
  it("parcial: metade da carga perto de 50 por cento", () => {
    const pct = remainingPct(tara + DEFAULT_CYLINDER.fullGasKg / 2);
    expect(pct).toBeGreaterThan(49);
    expect(pct).toBeLessThan(51);
  });
  it("cheio: 100 por cento", () => {
    expect(remainingPct(cheio)).toBe(100);
  });
  it("acima do cheio: trava em 100, sem inventar gás", () => {
    expect(remainingPct(cheio + 10)).toBe(100);
  });
  it("inválida: peso NaN não vira estimativa", () => {
    expect(remainingPct(Number.NaN)).toBe(0);
    expect(daysRemaining(Number.NaN)).toBeNull();
  });
  it("inválida: consumo zerado não estima dias", () => {
    expect(daysRemaining(cheio, { ...DEFAULT_CYLINDER, dailyUseKg: 0 })).toBeNull();
  });
});

// ESP-10 (A183): freio adaptativo da telemetria periódica.
describe("freio da telemetria do gás", () => {
  it("broker recusando gera recusa local; janela nova libera", () => {
    const freio = new FreioTelemetria(0);
    for (let i = 0; i < 40; i += 1) freio.podePublicar(i * 2000, 0.999);
    expect(freio.podePublicar(81000, 0)).toBe(false);
    expect(freio.podePublicar(JANELA_TELEMETRIA_MS + 1, 0)).toBe(true);
  });
});
