/**
 * gas-seguro — matemática do botijão e do sensor (funções puras).
 *
 * Botijão P13 brasileiro: 13 kg de GLP + tara do botijão. A % restante e os
 * dias estimados vêm do PESO (célula de carga + HX711), não do "cheiro".
 * Os dias são uma ESTIMATIVA baseada no consumo médio configurado — o
 * painel mostra isso como estimativa, nunca como certeza.
 */

/** Configuração do botijão (editável na instalação). */
export interface CylinderConfig {
  /** Tara do botijão vazio, em kg (pesa o botijão vazio na instalação). */
  tareKg: number;
  /** Carga de GLP de um botijão cheio, em kg (P13 = 13). */
  fullGasKg: number;
  /** Consumo médio estimado, em kg/dia (padrão: 13 kg em ~30 dias). */
  dailyUseKg: number;
}

export const DEFAULT_CYLINDER: CylinderConfig = {
  tareKg: 13.5,
  fullGasKg: 13,
  dailyUseKg: 0.43,
};

/** GLP restante, em kg, a partir do peso total medido. Nunca negativo. */
export function gasRemainingKg(weightKg: number, cfg: CylinderConfig = DEFAULT_CYLINDER): number {
  if (!Number.isFinite(weightKg) || !Number.isFinite(cfg.tareKg)) return 0;
  return Math.max(0, weightKg - cfg.tareKg);
}

/** % de GLP restante (0–100), com clamp. */
export function remainingPct(weightKg: number, cfg: CylinderConfig = DEFAULT_CYLINDER): number {
  if (!Number.isFinite(cfg.fullGasKg) || cfg.fullGasKg <= 0) return 0;
  const pct = (gasRemainingKg(weightKg, cfg) / cfg.fullGasKg) * 100;
  return Number.isFinite(pct) ? Math.min(100, Math.max(0, pct)) : 0;
}

/** Dias estimados até acabar, a partir do peso. null = sem estimativa. */
export function daysRemaining(weightKg: number, cfg: CylinderConfig = DEFAULT_CYLINDER): number | null {
  if (!Number.isFinite(cfg.dailyUseKg) || cfg.dailyUseKg <= 0 || !Number.isFinite(weightKg)) return null;
  const days = gasRemainingKg(weightKg, cfg) / cfg.dailyUseKg;
  return Math.max(0, Math.round(days * 10) / 10);
}

/**
 * Média móvel simples (mesma lógica do filtro do firmware). Usada para
 * suavizar a leitura ruidosa do MQ-2 antes de calcular a razão.
 */
export function movingAverage(samples: number[], window: number): number[] {
  if (window <= 1 || samples.length === 0) return [...samples];
  const out: number[] = [];
  for (let i = 0; i < samples.length; i++) {
    const start = Math.max(0, i - window + 1);
    const slice = samples.slice(start, i + 1);
    out.push(slice.reduce((a, b) => a + b, 0) / slice.length);
  }
  return out;
}
