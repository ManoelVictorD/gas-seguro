/**
 * gas-seguro — máquina de estados (TypeScript).
 *
 * Estados: normal → atencao → alerta → emergencia, mais `falha` (fail-safe).
 *
 * Regras de segurança (não negociáveis):
 * - O MQ-2 trabalha com LIMIARES RELATIVOS (razão sobre a baseline calibrada
 *   na instalação), nunca com ppm absoluto. Ver docs/calibracao-mq2.md.
 * - `emergencia` é travada: só sai com `rearm()` manual, e só se o gás já
 *   voltou abaixo do limiar. O servo só FECHA; nunca abre sozinho.
 * - Sensor fora da faixa → `falha` imediatamente. Nunca fingir "normal".
 * - Histerese: a descida de nível exige cair 20% abaixo do limiar de subida.
 */

export type GasState = "normal" | "atencao" | "alerta" | "emergencia" | "falha";

/** Limiares relativos (razão leitura / baseline). */
export const THRESHOLDS = {
  /** Razão a partir da qual há atenção (gás moderado). */
  ATENCAO_RATIO: 1.5,
  /** Razão sustentada por ALERTA_SUSTAIN_MS que vira alerta. */
  ALERTA_RATIO: 2.5,
  /** Razão crítica: emergência imediata. */
  EMERGENCIA_RATIO: 4.0,
  /** Tempo (ms) com gás alto sustentado antes de virar alerta. */
  ALERTA_SUSTAIN_MS: 30_000,
  /** % de gás restante abaixo da qual há atenção (botijão acabando). */
  PESO_ATENCAO_PCT: 15,
  /** Fator de histerese na descida: limiar de descida = limiar × 0,8. */
  HYSTERESIS_FACTOR: 0.8,
  /** Subida rápida (razão por segundo) que dispara emergência. */
  RAPID_RISE_PER_SECOND: 0.5,
} as const;

export interface Reading {
  /** Razão entre a leitura atual do MQ-2 e a baseline calibrada (>= 0). */
  gasRatio: number;
  /** % de GLP restante no botijão (0–100). */
  weightPct: number;
  /** false quando a leitura está fora da faixa física (sensor falhou). */
  sensorOk: boolean;
  /** Instante da leitura, em ms (monotônico; use Date.now() ou millis()). */
  nowMs: number;
}

export interface MachineContext {
  state: GasState;
  /** Quando o estado atual começou (ms). */
  sinceMs: number;
  /** Quando a razão passou de ALERTA_RATIO (ms) ou null. */
  aboveAlertSinceMs: number | null;
  /** Última razão observada (para detectar subida rápida). */
  lastRatio: number;
  /** Instante da última razão observada (ms). */
  lastRatioMs: number;
  /** Já houve uma leitura anterior? (a subida rápida exige comparação). */
  hasPrevRatio: boolean;
  /** Até quando o buzzer está silenciado (ms) — silenciar nunca rearma. */
  silencedUntilMs: number;
}

export function createMachine(nowMs = 0): MachineContext {
  return {
    state: "normal",
    sinceMs: nowMs,
    aboveAlertSinceMs: null,
    lastRatio: 1,
    lastRatioMs: nowMs,
    hasPrevRatio: false,
    silencedUntilMs: 0,
  };
}

export interface Transition {
  from: GasState;
  to: GasState;
  reason: string;
}

/**
 * Avalia uma leitura e avança a máquina. Pura e determinística: mesma
 * sequência de leituras, mesma sequência de estados — por isso é testável
 * sem hardware e é a mesma lógica portada para o firmware C++.
 */
export function step(ctx: MachineContext, r: Reading): Transition | null {
  const prev = ctx.state;
  let next: GasState = ctx.state;
  let reason = "";

  // Fail-safe: sensor fora da faixa → falha imediata, de qualquer estado.
  // Vale também para leitura fora do contrato (razão não-finita/negativa
  // ou peso fora de 0..100): um NaN aqui envenenava `lastRatio` e a
  // detecção de subida rápida nunca mais funcionava. Achado do teste
  // adversário (A21, 2026-12-07). Nunca fingir "normal".
  const readingValid =
    Number.isFinite(r.gasRatio) && r.gasRatio >= 0 &&
    Number.isFinite(r.weightPct) && r.weightPct >= 0 && r.weightPct <= 100 &&
    Number.isFinite(r.nowMs);
  if (!r.sensorOk || !readingValid) {
    next = "falha";
    reason = "leitura do sensor fora da faixa física";
  } else if (ctx.state === "falha") {
    // Sensor voltou: reavalia a leitura ATUAL no mesmo passo (auditoria
    // 12/12: voltar para "normal" com gás em emergência abria a válvula
    // por um ciclo). Nunca assume que está tudo bem.
    ctx.aboveAlertSinceMs = null;
    if (r.gasRatio >= THRESHOLDS.EMERGENCIA_RATIO) {
      next = "emergencia";
      reason = "sensor recuperado com gás crítico";
    } else if (r.gasRatio >= THRESHOLDS.ALERTA_RATIO) {
      next = "atencao";
      ctx.aboveAlertSinceMs = r.nowMs;
      reason = "sensor recuperado com gás alto";
    } else if (r.gasRatio >= THRESHOLDS.ATENCAO_RATIO || r.weightPct < THRESHOLDS.PESO_ATENCAO_PCT) {
      next = "atencao";
      reason = "sensor recuperado; gás moderado ou botijão acabando";
    } else {
      next = "normal";
      reason = "sensor recuperado; reavaliando";
    }
  } else if (ctx.state === "emergencia") {
    // Travada: só sai por rearm() manual (ver rearm()).
    next = "emergencia";
  } else {
    // Subida rápida: emergência imediata, sem esperar os 30 s.
    // Exige uma leitura anterior para comparar (a 1ª leitura não dispara)
    // E um intervalo válido (dtMs > 0): se o relógio voltar para trás, o
    // dt não pode virar 0,001 s e inventar uma subida de milhares por
    // segundo — emergência falsa. Achado do teste adversário (A21).
    const dtMs = r.nowMs - ctx.lastRatioMs;
    const dtS = dtMs / 1000;
    const risePerSecond = dtMs > 0 ? (r.gasRatio - ctx.lastRatio) / dtS : 0;
    const rapidRise =
      ctx.hasPrevRatio &&
      dtMs > 0 &&
      risePerSecond >= THRESHOLDS.RAPID_RISE_PER_SECOND &&
      r.gasRatio >= THRESHOLDS.ALERTA_RATIO;

    if (r.gasRatio >= THRESHOLDS.EMERGENCIA_RATIO || rapidRise) {
      next = "emergencia";
      reason = rapidRise
        ? "subida rápida de gás (possível vazamento súbito)"
        : "concentração crítica de gás";
    } else if (r.gasRatio >= THRESHOLDS.ALERTA_RATIO) {
      if (ctx.aboveAlertSinceMs === null) {
        ctx.aboveAlertSinceMs = r.nowMs;
      }
      const sustained = r.nowMs - ctx.aboveAlertSinceMs;
      if (sustained >= THRESHOLDS.ALERTA_SUSTAIN_MS) {
        next = "alerta";
        reason = `gás alto sustentado por ${Math.round(sustained / 1000)} s`;
      } else {
        // Ainda sustentando: não desce de nível por enquanto.
        next = ctx.state === "normal" ? "atencao" : ctx.state;
        if (next === "atencao" && prev === "normal") {
          reason = "gás moderado";
        }
      }
    } else {
      ctx.aboveAlertSinceMs = null;
      const downAlert = THRESHOLDS.ALERTA_RATIO * THRESHOLDS.HYSTERESIS_FACTOR;
      const downAtencao =
        THRESHOLDS.ATENCAO_RATIO * THRESHOLDS.HYSTERESIS_FACTOR;
      const lowGas = r.weightPct < THRESHOLDS.PESO_ATENCAO_PCT;

      if (ctx.state === "alerta") {
        next = r.gasRatio < downAlert ? "atencao" : "alerta";
        reason = next === "atencao" ? "gás caiu abaixo do limiar (histerese)" : "";
      } else if (r.gasRatio >= THRESHOLDS.ATENCAO_RATIO || lowGas) {
        next = "atencao";
        reason = lowGas ? "gás do botijão abaixo de 15%" : "gás moderado";
      } else if (r.gasRatio < downAtencao && !lowGas) {
        next = "normal";
        reason = prev !== "normal" ? "gás voltou ao normal (histerese)" : "";
      } else {
        next = ctx.state;
      }
    }
  }

  // Leitura inválida não envenena lastRatio (auditoria 12/12).
  if (readingValid && r.sensorOk) {
    ctx.lastRatio = r.gasRatio;
    ctx.lastRatioMs = r.nowMs;
    ctx.hasPrevRatio = true;
  }

  if (next !== prev) {
    ctx.state = next;
    ctx.sinceMs = r.nowMs;
    // Não zerar aboveAlertSinceMs aqui: o temporizador de sustentação só
    // é limpo quando a razão cai abaixo do limiar (ramo else) ou no rearme.
    return { from: prev, to: next, reason };
  }
  return null;
}

/**
 * Rearme manual (físico ou pelo painel). Só funciona quando o gás já voltou
 * abaixo do limiar de alerta; nunca reabre a válvula sozinho — o servo só
 * fecha. Retorna true se o rearme foi aceito.
 */
export function rearm(ctx: MachineContext, r: Reading): boolean {
  if (ctx.state !== "emergencia" && ctx.state !== "alerta") return false;
  if (!r.sensorOk) return false;
  // Razão inválida (NaN etc.) nunca autoriza o rearme: NaN >= 2,5 é falso
  // e o rearme passaria com uma leitura sem sentido. Achado do teste
  // adversário (A21, 2026-12-07).
  if (!Number.isFinite(r.gasRatio) || r.gasRatio < 0) return false;
  if (r.gasRatio >= THRESHOLDS.ALERTA_RATIO) return false;
  ctx.state = r.gasRatio >= THRESHOLDS.ATENCAO_RATIO ? "atencao" : "normal";
  ctx.sinceMs = r.nowMs;
  ctx.aboveAlertSinceMs = null;
  return true;
}

/** Silencia o buzzer por `durationMs` (padrão 5 min). Não muda o estado. */
export function silence(ctx: MachineContext, nowMs: number, durationMs = 300_000): void {
  ctx.silencedUntilMs = nowMs + durationMs;
}

export function isSilenced(ctx: MachineContext, nowMs: number): boolean {
  return nowMs < ctx.silencedUntilMs;
}

/** O buzzer deve tocar neste estado (respeitando o silêncio temporário). */
export function buzzerOn(ctx: MachineContext, nowMs: number): boolean {
  if (isSilenced(ctx, nowMs)) return false;
  return ctx.state === "alerta" || ctx.state === "emergencia" || ctx.state === "falha";
}

/** A válvula deve estar FECHADA (servo acionado) neste estado. */
export function valveClosed(ctx: MachineContext): boolean {
  return ctx.state === "emergencia";
}
