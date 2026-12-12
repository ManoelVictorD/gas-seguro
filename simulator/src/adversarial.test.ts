import { describe, expect, it } from "vitest";
import {
  createMachine,
  rearm,
  silence,
  step,
  buzzerOn,
  valveClosed,
  type Reading,
} from "./stateMachine";
import { daysRemaining, gasRemainingKg, movingAverage, remainingPct } from "./gasMath";
import { calibrateBaseline, gasRatio, sensorOk } from "./calibration";

/**
 * Teste adversário — gas-seguro, simulador (A21, baseline v2.3, 2026-12-07).
 *
 * Vetores contra a máquina de estados (o coração de segurança: o servo só
 * fecha, a emergência é travada) e a matemática do botijão/sensor.
 * Achados reais corrigidos na mesma passada (regra 23) — ver
 * docs/TESTE-ADVERSARIO.md.
 */
function reading(over: Partial<Reading> = {}): Reading {
  return { gasRatio: 1, weightPct: 80, sensorOk: true, nowMs: 1000, ...over };
}

describe("máquina de estados — leituras hostis", () => {
  it("gasRatio NaN/Infinity/negativo → falha (fail-safe), nunca 'normal' fingido", () => {
    for (const ratio of [Number.NaN, Number.POSITIVE_INFINITY, -1, -0.5]) {
      const m = createMachine(0);
      const t = step(m, reading({ gasRatio: ratio }));
      expect(t?.to).toBe("falha");
      expect(m.state).toBe("falha");
      expect(valveClosed(m)).toBe(false);
    }
  });

  it("NaN não envenena a máquina: depois da falha, sensor bom reavalia do zero", () => {
    const m = createMachine(0);
    step(m, reading({ gasRatio: Number.NaN }));
    expect(m.state).toBe("falha");
    const t = step(m, reading({ gasRatio: 1, nowMs: 2000 }));
    expect(t?.to).toBe("normal");
    // E a subida rápida volta a funcionar (lastRatio não ficou NaN).
    step(m, reading({ gasRatio: 1, nowMs: 3000 }));
    const fast = step(m, reading({ gasRatio: 4.5, nowMs: 4000 }));
    expect(fast?.to).toBe("emergencia");
  });

  it("weightPct fora de 0..100 → falha (balança com defeito não finge normal)", () => {
    for (const weightPct of [-5, 101, Number.NaN, Number.POSITIVE_INFINITY]) {
      const m = createMachine(0);
      step(m, reading({ weightPct }));
      expect(m.state).toBe("falha");
    }
  });

  it("relógio voltando para trás não dispara emergência falsa por subida rápida", () => {
    const m = createMachine(0);
    step(m, reading({ gasRatio: 1, nowMs: 1000 }));
    // O relógio voltou 500 ms (ajuste de NTP / millis enrolado) e a razão subiu.
    const t = step(m, reading({ gasRatio: 2.6, nowMs: 500 }));
    expect(m.state).not.toBe("emergencia");
    expect(t?.to).toBe("atencao");
  });

  it("subida rápida real continua disparando emergência imediata", () => {
    const m = createMachine(0);
    step(m, reading({ gasRatio: 1, nowMs: 1000 }));
    const t = step(m, reading({ gasRatio: 2.6, nowMs: 2000 }));
    expect(t?.to).toBe("emergencia");
  });

  it("sensor falhando DURANTE a emergência → falha (não fica preso em emergência muda)", () => {
    const m = createMachine(0);
    step(m, reading({ gasRatio: 4.5, nowMs: 1000 }));
    expect(m.state).toBe("emergencia");
    step(m, reading({ gasRatio: 4.5, sensorOk: false, nowMs: 2000 }));
    expect(m.state).toBe("falha");
    expect(buzzerOn(m, 2000)).toBe(true);
  });

  it("rearmar com gás ainda alto (2.5) → recusado; com gás baixo → aceito", () => {
    const m = createMachine(0);
    step(m, reading({ gasRatio: 4.5, nowMs: 1000 }));
    expect(rearm(m, reading({ gasRatio: 2.5, nowMs: 2000 }))).toBe(false);
    expect(m.state).toBe("emergencia");
    expect(rearm(m, reading({ gasRatio: 1.1, nowMs: 3000 }))).toBe(true);
    expect(m.state).toBe("normal");
  });

  it("rearmar fora de emergência/alerta → recusado; rearmar com sensor falho → recusado", () => {
    const m = createMachine(0);
    expect(rearm(m, reading())).toBe(false);
    step(m, reading({ gasRatio: 4.5, nowMs: 1000 }));
    expect(rearm(m, reading({ gasRatio: 1, sensorOk: false, nowMs: 2000 }))).toBe(false);
  });

  it("silenciar não muda o estado nem rearma; a válvula continua fechada", () => {
    const m = createMachine(0);
    step(m, reading({ gasRatio: 4.5, nowMs: 1000 }));
    silence(m, 2000);
    expect(m.state).toBe("emergencia");
    expect(valveClosed(m)).toBe(true);
    expect(buzzerOn(m, 2000)).toBe(false); // silenciado
    expect(buzzerOn(m, 400_000)).toBe(true); // silêncio de 5 min expirou
  });

  it("limiares exatos: 1.5 → atenção; 2.5 sustentado 30 s → alerta; 4.0 → emergência", () => {
    const m = createMachine(0);
    expect(step(m, reading({ gasRatio: 1.5, nowMs: 1000 }))?.to).toBe("atencao");
    const m2 = createMachine(0);
    step(m2, reading({ gasRatio: 2.5, nowMs: 1000 }));
    expect(m2.state).toBe("atencao"); // ainda sustentando
    expect(step(m2, reading({ gasRatio: 2.5, nowMs: 31000 }))?.to).toBe("alerta");
    const m3 = createMachine(0);
    expect(step(m3, reading({ gasRatio: 4.0, nowMs: 1000 }))?.to).toBe("emergencia");
  });

  it("histerese: alerta só desce para atenção abaixo de 2.0 (2.5 × 0,8)", () => {
    const m = createMachine(0);
    step(m, reading({ gasRatio: 2.5, nowMs: 1000 }));
    step(m, reading({ gasRatio: 2.5, nowMs: 31000 }));
    expect(m.state).toBe("alerta");
    expect(step(m, reading({ gasRatio: 2.1, nowMs: 32000 }))).toBeNull();
    expect(m.state).toBe("alerta");
    expect(step(m, reading({ gasRatio: 1.9, nowMs: 33000 }))?.to).toBe("atencao");
  });

  it("botijão acabando (peso < 15%) → atenção mesmo com gás normal", () => {
    const m = createMachine(0);
    expect(step(m, reading({ weightPct: 14.9, nowMs: 1000 }))?.to).toBe("atencao");
    const m2 = createMachine(0);
    expect(step(m2, reading({ weightPct: 15, nowMs: 1000 }))).toBeNull();
  });
});

describe("matemática do botijão — entradas hostis", () => {
  it("peso negativo ou abaixo da tara → 0 kg / 0% / 0 dias, nunca negativo", () => {
    expect(gasRemainingKg(-5)).toBe(0);
    expect(gasRemainingKg(10)).toBe(0); // abaixo da tara 13,5 kg
    expect(remainingPct(-5)).toBe(0);
    expect(daysRemaining(-5)).toBe(0);
  });

  it("consumo zero ou negativo → sem estimativa (null), nunca divisão por zero", () => {
    expect(daysRemaining(24, { tareKg: 13.5, fullGasKg: 13, dailyUseKg: 0 })).toBeNull();
    expect(daysRemaining(24, { tareKg: 13.5, fullGasKg: 13, dailyUseKg: -1 })).toBeNull();
  });

  it("movingAverage com janela 0/negativa devolve as amostras; com NaN, documenta a propagação", () => {
    expect(movingAverage([1, 2, 3], 0)).toEqual([1, 2, 3]);
    expect(movingAverage([1, 2, 3], -5)).toEqual([1, 2, 3]);
    // NaN numa amostra contamina a média da janela — as amostras vêm do ADC
    // (inteiros finitos) e o painel sanitiza a telemetria; documentado aqui.
    expect(movingAverage([1, Number.NaN, 3], 2)[1]).toBeNaN();
  });

  it("peso acima do cheio trava em 100%", () => {
    expect(remainingPct(40)).toBe(100);
  });
});

describe("calibração — entradas hostis", () => {
  it("baseline zero ou negativa → razão 0 (nunca divisão por zero)", () => {
    expect(gasRatio(300, 0)).toBe(0);
    expect(gasRatio(300, -10)).toBe(0);
  });

  it("sensorOk rejeita NaN, Infinity e fora da faixa", () => {
    expect(sensorOk(Number.NaN)).toBe(false);
    expect(sensorOk(Number.POSITIVE_INFINITY)).toBe(false);
    expect(sensorOk(49)).toBe(false);
    expect(sensorOk(4001)).toBe(false);
  });

  it("calibração com amostras insuficientes, inválidas ou instáveis lança erro", () => {
    expect(() => calibrateBaseline([300, 301, 302])).toThrow(/10 amostras/);
    expect(() => calibrateBaseline(Array(20).fill(0))).toThrow(/faixa física/);
    expect(() => calibrateBaseline(Array(20).fill(Number.NaN))).toThrow(/faixa física/);
    const unstable = [...Array(7).fill(300), ...Array(7).fill(500), ...Array(6).fill(900)];
    expect(() => calibrateBaseline(unstable)).toThrow(/instáveis/);
  });
});

// Auditoria quíntupla 12/12/2026 — recuperação de falha reavalia a leitura.
describe("auditoria 12/12 — recuperação de falha", () => {
  it("falha → sensor volta com gás crítico → emergência, nunca normal", () => {
    const m = createMachine(0);
    step(m, reading({ sensorOk: false, nowMs: 1000 }));
    expect(m.state).toBe("falha");
    const t = step(m, reading({ gasRatio: 5, nowMs: 2000 }));
    expect(t?.to).toBe("emergencia");
    expect(valveClosed(m)).toBe(true);
  });
  it("falha → sensor volta com gás alto → atenção com temporizador", () => {
    const m = createMachine(0);
    step(m, reading({ sensorOk: false, nowMs: 1000 }));
    step(m, reading({ gasRatio: 3, nowMs: 2000 }));
    expect(m.state).toBe("atencao");
    expect(m.aboveAlertSinceMs).toBe(2000);
  });
});
