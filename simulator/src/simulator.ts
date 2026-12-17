/**
 * gas-seguro — simulador (sensores virtuais).
 *
 * Roda o pipeline inteiro sem hardware: sensores virtuais → mesma máquina de
 * estados do firmware → mesmos tópicos MQTT, mesmos formatos. O painel não
 * sabe a diferença entre o simulador e o ESP32 real.
 *
 * Cenários: `normal` (cozinha tranquila), `leak` (vazamento progressivo),
 * `low-gas` (botijão acabando), `sensor-fault` (sensor desconectado).
 *
 * Sem broker MQTT configurado, roda em modo seco: imprime a telemetria no
 * stdout (útil para demonstração e para os testes de pipeline).
 */
import { calibrateBaseline, gasRatio, sensorOk } from "./calibration";
import { daysRemaining, remainingPct } from "./gasMath";
import {
  createMachine,
  rearm,
  silence,
  step,
  type GasState,
  type MachineContext,
} from "./stateMachine";

export type Scenario = "normal" | "leak" | "low-gas" | "sensor-fault";

export interface Telemetry {
  gas_ppm: number | null;
  gas_ratio: number;
  peso_kg: number;
  pct_restante: number;
  dias_restantes: number | null;
  estado: GasState;
  ts: string;
}

export interface GasEvent {
  tipo: string;
  detalhe: string;
  ts: string;
}

export type PublishFn = (topic: string, payload: string, retain?: boolean) => void;

export const TOPICS = {
  telemetry: "gas-seguro/telemetria",
  events: "gas-seguro/eventos",
  command: "gas-seguro/comando",
} as const;

export type CommandAction = "teste_buzzer" | "simular_vazamento" | "rearmar" | "silenciar";

export interface SimulatorOptions {
  scenario?: Scenario;
  /** Peso inicial do botijão, em kg (padrão: 24 kg ≈ 80%). */
  startWeightKg?: number;
  /** Intervalo entre leituras, em ms (padrão: 2000). */
  intervalMs?: number;
  publish?: PublishFn;
  /** relógio injetável (testes usam tempo virtual). */
  now?: () => number;
}

/** Estimativa educativa de "ppm equivalente" — NUNCA uma medição certificada. */
export function estimatePpm(ratio: number): number | null {
  if (ratio <= 1) return null;
  return Math.round((ratio - 1) * 1000);
}

export class Simulator {
  private machine: MachineContext;
  private baseline: number;
  private weightKg: number;
  private leak = false;
  private leakLevel = 1;
  private sensorFault = false;
  private tick = 0;
  private timer: ReturnType<typeof setInterval> | null = null;
  readonly events: GasEvent[] = [];
  readonly telemetryLog: Telemetry[] = [];
  lastTelemetry: Telemetry | null = null;
  private lastSensorOk = false;
  private lastReadingMs = 0;

  constructor(private opts: SimulatorOptions = {}) {
    this.machine = createMachine(this.nowMs());
    // Baseline calibrada em "ar limpo" virtual (20 amostras estáveis).
    this.baseline = calibrateBaseline(
      Array.from({ length: 20 }, (_, i) => 300 + (i % 3)),
    ).baselineAdc;
    this.weightKg = Number.isFinite(opts.startWeightKg) ? Math.min(60, Math.max(0, opts.startWeightKg as number)) : 24;
    if (opts.scenario === "low-gas") this.weightKg = 15.2; // ~13% restante
    if (opts.scenario === "leak") this.leak = true;
    if (opts.scenario === "sensor-fault") this.sensorFault = true;
  }

  private nowMs(): number {
    return this.opts.now ? this.opts.now() : Date.now();
  }

  private publish(topic: string, payload: unknown, retain = false): void {
    const text = JSON.stringify(payload);
    if (this.opts.publish) this.opts.publish(topic, text, retain);
  }

  private emitEvent(tipo: string, detalhe: string): void {
    const ev: GasEvent = { tipo, detalhe, ts: new Date(this.nowMs()).toISOString() };
    this.events.push(ev);
    if (this.events.length > 500) this.events.splice(0, this.events.length - 500);
    this.publish(TOPICS.events, ev);
  }

  /** Uma leitura do ciclo (pública para os testes usarem tempo virtual). */
  readOnce(): Telemetry {
    this.tick++;
    const now = this.nowMs();

    // --- sensores virtuais ---
    let adc: number;
    if (this.sensorFault) {
      adc = 0; // sensor desconectado: fora da faixa → fail-safe
    } else {
      const noise = Math.sin(this.tick / 3) * 8 + (this.tick % 7) - 3;
      const ratio = this.leak
        ? Math.min(5, this.leakLevel + this.tick * 0.35)
        : 1 + Math.max(0, noise) / 300;
      adc = Math.round(this.baseline * ratio + noise);
    }
    const ok = sensorOk(adc);
    this.lastSensorOk = ok;
    this.lastReadingMs = now;
    const ratio = ok ? gasRatio(adc, this.baseline) : 0;

    // O vazamento consome gás mais rápido (o botijão esvazia).
    if (this.leak && this.machine.state !== "normal") {
      this.weightKg = Math.max(13.5, this.weightKg - 0.01);
    }

    const pct = remainingPct(this.weightKg);
    const transition = step(this.machine, {
      gasRatio: ratio,
      weightPct: pct,
      sensorOk: ok,
      nowMs: now,
    });
    if (transition) {
      this.emitEvent(
        "estado",
        `${transition.from} → ${transition.to}${transition.reason ? ` — ${transition.reason}` : ""}`,
      );
      if (transition.to === "emergencia") {
        this.emitEvent("emergencia", "válvula FECHADA (servo), buzzer ligado, alerta enviado");
      }
      if (transition.to === "falha") {
        this.emitEvent("falha", "sensor fora da faixa — verifique a fiação do MQ-2");
      }
    }

    const telemetry: Telemetry = {
      gas_ppm: estimatePpm(ratio),
      gas_ratio: Math.round(ratio * 100) / 100,
      peso_kg: Math.round(this.weightKg * 100) / 100,
      pct_restante: Math.round(pct * 10) / 10,
      dias_restantes: daysRemaining(this.weightKg),
      estado: this.machine.state,
      ts: new Date(now).toISOString(),
    };
    this.lastTelemetry = telemetry;
    this.telemetryLog.push(telemetry);
    if (this.telemetryLog.length > 1000) this.telemetryLog.splice(0, this.telemetryLog.length - 1000);
    this.publish(TOPICS.telemetry, telemetry, true);
    return telemetry;
  }

  /** Trata um comando MQTT (mesmo formato do firmware). */
  handleCommand(action: CommandAction): string {
    const now = this.nowMs();
    switch (action) {
      case "teste_buzzer":
        this.emitEvent("comando", "teste de buzzer executado (2 s)");
        return "buzzer testado por 2 s";
      case "simular_vazamento":
        this.leak = true;
        this.leakLevel = 3;
        this.emitEvent("comando", "vazamento simulado pelo painel");
        return "vazamento simulado: gás subindo";
      case "rearmar": {
        // Rearme julga a última leitura real e fresca (auditoria 12/12).
        const fresh = this.lastTelemetry !== null && now - this.lastReadingMs <= 10_000;
        const ok = fresh && rearm(this.machine, {
          gasRatio: this.lastTelemetry?.gas_ratio ?? 1,
          weightPct: this.lastTelemetry?.pct_restante ?? 80,
          sensorOk: this.lastSensorOk,
          nowMs: now,
        });
        if (ok) {
          this.leak = false;
          this.leakLevel = 1;
          this.emitEvent("comando", "sistema rearmado manualmente");
          return "sistema rearmado";
        }
        this.emitEvent("comando", "rearme recusado: gás ainda alto");
        return "rearme recusado: gás ainda alto";
      }
      case "silenciar":
        silence(this.machine, now);
        this.emitEvent("comando", "buzzer silenciado por 5 min");
        return "buzzer silenciado por 5 min";
      default:
        return `ação desconhecida: ${String(action)}`;
    }
  }

  start(): void {
    if (this.timer) return;
    this.timer = setInterval(() => this.readOnce(), this.opts.intervalMs ?? 2000);
  }

  stop(): void {
    if (this.timer) clearInterval(this.timer);
    this.timer = null;
  }
}
