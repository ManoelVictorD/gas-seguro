/**
 * Verificação de comando assinado (parecer ESP-09/12 17/12): o canal
 * gas-seguro/comando mexe em válvula de GLP — comando sem assinatura
 * HMAC-SHA256 válida, expirado ou repetido (nonce) é ignorado.
 * Mesmo contrato do painel (assina) e do firmware (verifica).
 */
import { createHmac, timingSafeEqual } from "node:crypto";

export interface ComandoAssinado {
  acao: string;
  nonce: string;
  ts: string;
  assinatura: string;
}

const noncesVistos = new Set<string>();

export function verificarComando(
  parsed: Partial<ComandoAssinado>,
  secret: string,
  agoraMs: number = Date.now(),
  janelaMs = 120_000,
): boolean {
  if (!secret) return false;
  const { acao, nonce, ts, assinatura } = parsed;
  if (typeof acao !== "string" || typeof nonce !== "string" || typeof ts !== "string" || typeof assinatura !== "string") return false;
  if (!/^[0-9a-f]{32}$/.test(nonce) || !/^[0-9a-f]{64}$/.test(assinatura)) return false;
  const instante = Date.parse(ts);
  if (!Number.isFinite(instante) || Math.abs(agoraMs - instante) > janelaMs) return false;
  if (noncesVistos.has(nonce)) return false;
  const esperado = createHmac("sha256", secret).update(`${acao}.${nonce}.${ts}`).digest();
  const recebido = Buffer.from(assinatura, "hex");
  if (recebido.length !== esperado.length || !timingSafeEqual(recebido, esperado)) return false;
  noncesVistos.add(nonce);
  if (noncesVistos.size > 512) noncesVistos.clear();
  return true;
}

/** Broker seguro ou não conecta: mqtts:// + auth; mqtt:// só loopback opt-in. */
export function validarBrokerSeguro(
  broker: string,
  opts: { user?: string; password?: string; insecureLocal?: boolean },
): void {
  if (!broker) return;
  let u: URL;
  try { u = new URL(broker); } catch { throw new Error("MQTT_BROKER inválido"); }
  const loopback = ["127.0.0.1", "localhost", "::1"].includes(u.hostname);
  if (u.protocol === "mqtt:" && !(opts.insecureLocal && loopback)) {
    throw new Error("MQTT_BROKER sem TLS recusado: use mqtts://host:8883");
  }
  if (u.protocol !== "mqtts:" && u.protocol !== "mqtt:") throw new Error(`MQTT_BROKER protocolo recusado: ${u.protocol}`);
  if (!opts.user || !opts.password) throw new Error("MQTT_USER/MQTT_PASSWORD obrigatórios: broker anônimo recusado");
}
