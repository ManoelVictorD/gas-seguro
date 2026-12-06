import { describe, expect, it } from "vitest";
import { daysRemaining, gasRemainingKg, movingAverage, remainingPct } from "./gasMath";
import { calibrateBaseline, gasRatio, sensorOk } from "./calibration";

describe("peso do botijão → % e dias", () => {
  it("botijão cheio (26,5 kg) → 100%", () => {
    expect(remainingPct(26.5)).toBe(100);
  });

  it("botijão vazio (13,5 kg) → 0%", () => {
    expect(remainingPct(13.5)).toBe(0);
  });

  it("meio botijão (20 kg) → 50%", () => {
    expect(remainingPct(20)).toBe(50);
  });

  it("peso abaixo da tara não dá % negativa", () => {
    expect(remainingPct(10)).toBe(0);
    expect(gasRemainingKg(10)).toBe(0);
  });

  it("peso acima do cheio não passa de 100%", () => {
    expect(remainingPct(30)).toBe(100);
  });

  it("dias estimados: 13 kg a 0,43 kg/dia ≈ 30 dias", () => {
    expect(daysRemaining(26.5)).toBeCloseTo(30.2, 0);
  });

  it("dias estimados: meio botijão ≈ 15 dias", () => {
    expect(daysRemaining(20)).toBeCloseTo(15.1, 0);
  });

  it("botijão vazio → 0 dias", () => {
    expect(daysRemaining(13.5)).toBe(0);
  });

  it("consumo zero → sem estimativa (null), nunca divisão por zero", () => {
    expect(daysRemaining(20, { tareKg: 13.5, fullGasKg: 13, dailyUseKg: 0 })).toBeNull();
  });
});

describe("filtro de média móvel", () => {
  it("janela 1 devolve as amostras intactas", () => {
    expect(movingAverage([1, 2, 3], 1)).toEqual([1, 2, 3]);
  });

  it("suaviza um pico isolado", () => {
    const out = movingAverage([10, 10, 100, 10, 10], 3);
    expect(out[2]).toBeCloseTo(40, 5);
    expect(out[4]).toBeCloseTo(40, 5); // o pico ainda está na janela de 3
  });

  it("lista vazia devolve lista vazia", () => {
    expect(movingAverage([], 3)).toEqual([]);
  });
});

describe("calibração do MQ-2 (limiares relativos)", () => {
  it("razão 1,0 em ar limpo; 2,5 no limiar de alerta", () => {
    expect(gasRatio(300, 300)).toBe(1);
    expect(gasRatio(750, 300)).toBe(2.5);
  });

  it("baseline zero não quebra (razão 0)", () => {
    expect(gasRatio(300, 0)).toBe(0);
  });

  it("sensorOk rejeita leitura fora da faixa física", () => {
    expect(sensorOk(300)).toBe(true);
    expect(sensorOk(0)).toBe(false);
    expect(sensorOk(4095)).toBe(false);
    expect(sensorOk(Number.NaN)).toBe(false);
  });

  it("calibra a baseline a partir de amostras de ar limpo", () => {
    const samples = Array.from({ length: 20 }, (_, i) => 300 + (i % 5));
    const cal = calibrateBaseline(samples);
    expect(cal.baselineAdc).toBeCloseTo(302, 0);
    expect(cal.samples).toBe(20);
    expect(cal.validMinAdc).toBe(50);
  });

  it("exige pelo menos 10 amostras", () => {
    expect(() => calibrateBaseline([300, 301, 302])).toThrow(/10 amostras/);
  });

  it("rejeita amostras fora da faixa (fiação errada)", () => {
    expect(() => calibrateBaseline(Array(20).fill(0))).toThrow(/faixa física/);
  });

  it("rejeita amostras instáveis demais", () => {
    const unstable = [300, 900, 200, 1200, 300, 900, 200, 1200, 300, 900, 200, 1200];
    expect(() => calibrateBaseline(unstable)).toThrow(/instáveis/);
  });
});
