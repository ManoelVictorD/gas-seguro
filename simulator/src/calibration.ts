/**
 * gas-seguro — calibração do MQ-2.
 *
 * HONESTIDADE TÉCNICA: o MQ-2 é um sensor semicondutor barato. Ele NÃO mede
 * ppm absoluto de GLP com precisão — a resposta depende de temperatura,
 * umidade, idade do sensor e gases cruzados (álcool, fumaça, vapor). Por
 * isso o gas-seguro trabalha com LIMIARES RELATIVOS: calibra-se uma
 * baseline de ar limpo na instalação e os alertas disparam sobre a SUBIDA
 * RELATIVA em relação a ela. Qualquer número em "ppm" aqui é uma estimativa
 * educativa, nunca uma medição certificada. Ver docs/calibracao-mq2.md.
 */

export interface Calibration {
  /** Leitura média do MQ-2 em ar limpo (baseline, ADC 0–4095). */
  baselineAdc: number;
  /** Quantas amostras foram usadas na baseline. */
  samples: number;
  /** Instante da calibração (ISO). */
  calibratedAt: string;
  /** Leitura fora desta faixa = sensor falhou (fail-safe). */
  validMinAdc: number;
  validMaxAdc: number;
}

/** Faixa física plausível do MQ-2 no ADC de 12 bits do ESP32. */
export const ADC_VALID_MIN = 50;
export const ADC_VALID_MAX = 4000;

/** Razão leitura/baseline. 1,0 = ar limpo; 2,5 = alerta; 4,0 = emergência. */
export function gasRatio(adc: number, baselineAdc: number): number {
  if (baselineAdc <= 0) return 0;
  return adc / baselineAdc;
}

/** A leitura está dentro da faixa física? Fora dela = sensor falhou. */
export function sensorOk(adc: number): boolean {
  return Number.isFinite(adc) && adc >= ADC_VALID_MIN && adc <= ADC_VALID_MAX;
}

/**
 * Calibra a baseline a partir de amostras de ar limpo. Exige pelo menos 10
 * amostras e descarta outliers (fora de ±20% da mediana) antes da média.
 * Lança erro se as amostras forem inválidas — calibrar em ar limpo é
 * obrigatório; nunca inventar baseline.
 */
export function calibrateBaseline(samples: number[]): Calibration {
  if (samples.length < 10) {
    throw new Error("calibração exige pelo menos 10 amostras em ar limpo");
  }
  const valid = samples.filter(sensorOk);
  if (valid.length < 10) {
    throw new Error("amostras fora da faixa física do sensor; verifique a fiação");
  }
  const sorted = [...valid].sort((a, b) => a - b);
  const median = sorted[Math.floor(sorted.length / 2)];
  const kept = valid.filter((v) => Math.abs(v - median) / median <= 0.2);
  if (kept.length < 10) {
    throw new Error("amostras instáveis demais; repita a calibração em ar limpo");
  }
  const baseline = kept.reduce((a, b) => a + b, 0) / kept.length;
  return {
    baselineAdc: Math.round(baseline * 10) / 10,
    samples: kept.length,
    calibratedAt: new Date().toISOString(),
    validMinAdc: ADC_VALID_MIN,
    validMaxAdc: ADC_VALID_MAX,
  };
}
