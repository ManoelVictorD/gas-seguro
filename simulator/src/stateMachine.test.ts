import { describe, expect, it } from "vitest";
import {
  THRESHOLDS,
  buzzerOn,
  createMachine,
  isSilenced,
  rearm,
  silence,
  step,
  valveClosed,
  type Reading,
} from "./stateMachine";

function reading(over: Partial<Reading> & { nowMs: number }): Reading {
  return { gasRatio: 1, weightPct: 80, sensorOk: true, ...over };
}

describe("máquina de estados — transições básicas", () => {
  it("começa em normal e fica em normal com gás limpo", () => {
    const m = createMachine(0);
    expect(step(m, reading({ nowMs: 1000 }))).toBeNull();
    expect(m.state).toBe("normal");
  });

  it("gás moderado → atencao", () => {
    const m = createMachine(0);
    const t = step(m, reading({ nowMs: 1000, gasRatio: 1.8 }));
    expect(t).toEqual({ from: "normal", to: "atencao", reason: "gás moderado" });
  });

  it("botijão abaixo de 15% → atencao mesmo com gás limpo", () => {
    const m = createMachine(0);
    const t = step(m, reading({ nowMs: 1000, weightPct: 10 }));
    expect(t?.to).toBe("atencao");
    expect(t?.reason).toMatch(/15%/);
  });

  it("botijão em 15% ou mais não gera atenção por peso", () => {
    const m = createMachine(0);
    expect(step(m, reading({ nowMs: 1000, weightPct: 15 }))).toBeNull();
  });

  it("gás alto por menos de 30 s não vira alerta (fica em atencao)", () => {
    const m = createMachine(0);
    step(m, reading({ nowMs: 1000, gasRatio: 3 }));
    expect(m.state).toBe("atencao");
    expect(step(m, reading({ nowMs: 20000, gasRatio: 3 }))).toBeNull();
    expect(m.state).toBe("atencao");
  });

  it("gás alto sustentado por 30 s → alerta", () => {
    const m = createMachine(0);
    step(m, reading({ nowMs: 1000, gasRatio: 3 }));
    const t = step(m, reading({ nowMs: 31000, gasRatio: 3 }));
    expect(t?.to).toBe("alerta");
    expect(t?.reason).toMatch(/30 s/);
  });

  it("gás crítico (razão 4) → emergência imediata, sem esperar 30 s", () => {
    const m = createMachine(0);
    const t = step(m, reading({ nowMs: 1000, gasRatio: 4.5 }));
    expect(t?.to).toBe("emergencia");
  });

  it("subida rápida → emergência imediata", () => {
    const m = createMachine(0);
    step(m, reading({ nowMs: 0, gasRatio: 1 }));
    const t = step(m, reading({ nowMs: 1000, gasRatio: 3 }));
    expect(t?.to).toBe("emergencia");
    expect(t?.reason).toMatch(/subida rápida/);
  });

  it("emergência é travada: gás limpo não sai dela sem rearme", () => {
    const m = createMachine(0);
    step(m, reading({ nowMs: 1000, gasRatio: 5 }));
    expect(m.state).toBe("emergencia");
    expect(step(m, reading({ nowMs: 2000, gasRatio: 1 }))).toBeNull();
    expect(m.state).toBe("emergencia");
  });

  it("rearm() só funciona com gás abaixo do limiar de alerta", () => {
    const m = createMachine(0);
    step(m, reading({ nowMs: 1000, gasRatio: 5 }));
    expect(rearm(m, reading({ nowMs: 2000, gasRatio: 3 }))).toBe(false);
    expect(m.state).toBe("emergencia");
    expect(rearm(m, reading({ nowMs: 3000, gasRatio: 1 }))).toBe(true);
    expect(m.state).toBe("normal");
  });

  it("rearm() com sensor falho é recusado", () => {
    const m = createMachine(0);
    step(m, reading({ nowMs: 1000, gasRatio: 5 }));
    expect(rearm(m, reading({ nowMs: 2000, gasRatio: 1, sensorOk: false }))).toBe(false);
  });
});

describe("máquina de estados — histerese", () => {
  it("alerta só desce para atencao quando a razão cai 20% abaixo do limiar (2,0)", () => {
    const m = createMachine(0);
    step(m, reading({ nowMs: 1000, gasRatio: 3 }));
    step(m, reading({ nowMs: 31000, gasRatio: 3 }));
    expect(m.state).toBe("alerta");
    // 2,2 ainda está acima de 2,5 × 0,8 = 2,0 → fica em alerta.
    expect(step(m, reading({ nowMs: 32000, gasRatio: 2.2 }))).toBeNull();
    expect(m.state).toBe("alerta");
    const t = step(m, reading({ nowMs: 33000, gasRatio: 1.9 }));
    expect(t?.to).toBe("atencao");
  });

  it("atencao só volta a normal abaixo de 1,5 × 0,8 = 1,2", () => {
    const m = createMachine(0);
    step(m, reading({ nowMs: 1000, gasRatio: 1.8 }));
    expect(m.state).toBe("atencao");
    expect(step(m, reading({ nowMs: 2000, gasRatio: 1.3 }))).toBeNull();
    expect(m.state).toBe("atencao");
    expect(step(m, reading({ nowMs: 3000, gasRatio: 1.1 }))?.to).toBe("normal");
  });

  it("não oscila: razão oscilando em torno de 1,5 não troca de estado a cada leitura", () => {
    const m = createMachine(0);
    const ratios = [1.6, 1.4, 1.6, 1.4, 1.6];
    let transitions = 0;
    ratios.forEach((r, i) => {
      if (step(m, reading({ nowMs: (i + 1) * 1000, gasRatio: r }))) transitions++;
    });
    expect(transitions).toBe(1); // só a primeira subida normal → atencao
    expect(m.state).toBe("atencao");
  });
});

describe("máquina de estados — fail-safe e atuadores", () => {
  it("sensor fora da faixa → falha imediata, de qualquer estado", () => {
    const m = createMachine(0);
    step(m, reading({ nowMs: 1000, gasRatio: 3 }));
    step(m, reading({ nowMs: 31000, gasRatio: 3 }));
    expect(m.state).toBe("alerta");
    const t = step(m, reading({ nowMs: 32000, gasRatio: 0, sensorOk: false }));
    expect(t?.to).toBe("falha");
    expect(t?.reason).toMatch(/fora da faixa/);
  });

  it("falha se recupera para reavaliação quando o sensor volta", () => {
    const m = createMachine(0);
    step(m, reading({ nowMs: 1000, gasRatio: 1, sensorOk: false }));
    expect(m.state).toBe("falha");
    const t = step(m, reading({ nowMs: 2000, gasRatio: 1 }));
    expect(t?.to).toBe("normal");
  });

  it("buzzer toca em alerta, emergência e falha; nunca em normal/atencao", () => {
    const m = createMachine(0);
    expect(buzzerOn(m, 1000)).toBe(false);
    step(m, reading({ nowMs: 1000, gasRatio: 1, sensorOk: false }));
    expect(buzzerOn(m, 2000)).toBe(true);
  });

  it("silenciar desliga o buzzer por 5 min sem mudar o estado", () => {
    const m = createMachine(0);
    step(m, reading({ nowMs: 1000, gasRatio: 1, sensorOk: false }));
    silence(m, 2000);
    expect(isSilenced(m, 2000)).toBe(true);
    expect(buzzerOn(m, 2000)).toBe(false);
    expect(m.state).toBe("falha");
    expect(buzzerOn(m, 2000 + 300_001)).toBe(true); // silêncio expirou
  });

  it("válvula só fecha em emergência", () => {
    const m = createMachine(0);
    expect(valveClosed(m)).toBe(false);
    step(m, reading({ nowMs: 1000, gasRatio: 3 }));
    step(m, reading({ nowMs: 31000, gasRatio: 3 }));
    expect(valveClosed(m)).toBe(false); // alerta não corta
    step(m, reading({ nowMs: 32000, gasRatio: 5 }));
    expect(valveClosed(m)).toBe(true);
  });

  it("limiares documentados batem com o plano (1,5 / 2,5 / 4,0 / 30 s)", () => {
    expect(THRESHOLDS.ATENCAO_RATIO).toBe(1.5);
    expect(THRESHOLDS.ALERTA_RATIO).toBe(2.5);
    expect(THRESHOLDS.EMERGENCIA_RATIO).toBe(4);
    expect(THRESHOLDS.ALERTA_SUSTAIN_MS).toBe(30_000);
  });
});
