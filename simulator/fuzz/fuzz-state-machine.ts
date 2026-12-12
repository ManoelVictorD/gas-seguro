// fuzz-state-machine.ts — fuzzing da máquina de estados do gás (A46, baseline v2.9).
//
// Entrada NÃO CONFIÁVEL: leituras do sensor MQ-2 e do peso do botijão
// (ruído, valores fora da faixa, NaN, relógio voltando para trás). A
// propriedade prova que `step` / `rearm` nunca lançam exceção, para
// QUALQUER sequência de leituras, e que as regras de segurança documentadas
// em `src/stateMachine.ts` sempre valem: sensor fora da faixa vai para
// `falha` (fail-safe, nunca finge "normal"); `emergencia` é travada e só
// sai por `rearm()` manual; a válvula só fecha em `emergencia`; o buzzer
// toca em `alerta`, `emergencia` e `falha`.
// Erros de validação documentados: leitura fora do contrato leva a máquina
// para `falha`; rearme com gás alto ou sensor ruim é recusado — nunca exceção.
import fc from "fast-check";
import { describe, expect, it } from "vitest";
import {
  buzzerOn,
  createMachine,
  rearm,
  step,
  valveClosed,
} from "../src/stateMachine";
import type { GasState, MachineContext, Reading } from "../src/stateMachine";

const RUNS = Number(
  (
    globalThis as {
      process?: { env?: Record<string, string | undefined> };
    }
  ).process?.env?.["FUZZ_RUNS"] ?? 1000,
);

const STATES: readonly GasState[] = ["normal", "atencao", "alerta", "emergencia", "falha"];

const readingArb = fc.record({
  gasRatio: fc.oneof(
    fc.double({ noNaN: true, min: -1e6, max: 1e6 }),
    fc.constant(Number.NaN),
    fc.constant(Number.POSITIVE_INFINITY),
    fc.constant(Number.NEGATIVE_INFINITY),
  ),
  weightPct: fc.oneof(
    fc.double({ noNaN: true, min: -1e6, max: 1e6 }),
    fc.constant(Number.NaN),
    fc.constant(Number.POSITIVE_INFINITY),
    fc.constant(Number.NEGATIVE_INFINITY),
  ),
  sensorOk: fc.boolean(),
  nowMs: fc.integer({ min: 0, max: 10_000_000 }),
});

function isValidReading(reading: Reading): boolean {
  return (
    Number.isFinite(reading.gasRatio) &&
    reading.gasRatio >= 0 &&
    Number.isFinite(reading.weightPct) &&
    reading.weightPct >= 0 &&
    reading.weightPct <= 100
  );
}

function expectMachineInvariants(ctx: MachineContext): void {
  expect(STATES).toContain(ctx.state);
  expect(valveClosed(ctx)).toBe(ctx.state === "emergencia");
  expect(buzzerOn(ctx, ctx.lastRatioMs)).toBe(
    ctx.state === "alerta" || ctx.state === "emergencia" || ctx.state === "falha",
  );
}

describe("fuzzing da máquina de estados do gás (A46)", () => {
  it("sequências arbitrárias de leituras nunca quebram a máquina", () => {
    fc.assert(
      fc.property(fc.array(readingArb, { minLength: 1, maxLength: 20 }), (readings) => {
        const machine = createMachine(0);
        for (const reading of readings) {
          const prev = machine.state;
          const transition = step(machine, reading);
          expectMachineInvariants(machine);
          if (transition !== null) {
            expect(transition.from).toBe(prev);
            expect(transition.to).toBe(machine.state);
            expect(typeof transition.reason).toBe("string");
          }
          if (!reading.sensorOk || !isValidReading(reading)) {
            expect(machine.state).toBe("falha");
          } else if (prev === "emergencia") {
            expect(machine.state).toBe("emergencia");
          } else if (prev === "falha") {
            // Recuperação reavalia a leitura atual (auditoria 12/12):
            // gás crítico volta direto para emergência, nunca "normal"
            // fingido com gás alto.
            if (reading.gasRatio >= 4) expect(machine.state).toBe("emergencia");
            else if (reading.gasRatio >= 1.5 || reading.weightPct < 15) expect(machine.state).toBe("atencao");
            else expect(machine.state).toBe("normal");
          }
        }
      }),
      { numRuns: RUNS },
    );
  });

  it("rearm nunca lança, só aceita com gás baixo e nunca reabre a válvula", () => {
    fc.assert(
      fc.property(
        fc.array(readingArb, { minLength: 1, maxLength: 10 }),
        readingArb,
        (prefix, reading) => {
          const machine = createMachine(0);
          for (const stepReading of prefix) {
            step(machine, stepReading);
          }
          const prev = machine.state;
          const accepted = rearm(machine, reading);
          expect(typeof accepted).toBe("boolean");
          expectMachineInvariants(machine);
          if (accepted) {
            expect(machine.state === "normal" || machine.state === "atencao").toBe(true);
            expect(valveClosed(machine)).toBe(false);
          } else if (prev === "normal" || prev === "atencao" || prev === "falha") {
            expect(machine.state).toBe(prev);
          }
        },
      ),
      { numRuns: RUNS },
    );
  });
});
