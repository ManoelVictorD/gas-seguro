import { describe, it, expect } from "vitest";
import { createHmac } from "node:crypto";
import { verificarComando, validarBrokerSeguro } from "./commandAuth";

function assinar(acao: string, secret: string, nonce: string, ts: string) {
  return { acao, nonce, ts, assinatura: createHmac("sha256", secret).update(`${acao}.${nonce}.${ts}`).digest("hex") };
}
const agora = Date.parse("2026-12-17T12:00:00.000Z");
const ts = new Date(agora).toISOString();

describe("comando assinado — crítico ESP-09/12", () => {
  it("aceita assinado válido; recusa replay, adulterado, expirado e sem segredo", () => {
    const c = assinar("rearmar", "s3", "a".repeat(32), ts);
    expect(verificarComando(c, "s3", agora)).toBe(true);
    expect(verificarComando(c, "s3", agora)).toBe(false); // replay do nonce
    expect(verificarComando(assinar("rearmar", "outro", "b".repeat(32), ts), "s3", agora)).toBe(false);
    expect(verificarComando({ ...assinar("silenciar", "s3", "c".repeat(32), ts), acao: "rearmar" }, "s3", agora)).toBe(false);
    const velho = new Date(agora - 10 * 60_000).toISOString();
    expect(verificarComando(assinar("rearmar", "s3", "d".repeat(32), velho), "s3", agora)).toBe(false);
    expect(verificarComando(assinar("rearmar", "s3", "e".repeat(32), ts), "", agora)).toBe(false);
    expect(verificarComando({ acao: "rearmar" }, "s3", agora)).toBe(false); // formato antigo sem assinatura
  });
  it("broker: recusa anônimo/sem TLS remoto", () => {
    expect(() => validarBrokerSeguro("mqtt://192.168.0.100:1883", { user: "a", password: "b" })).toThrow(/sem TLS/);
    expect(() => validarBrokerSeguro("mqtts://h:8883", {})).toThrow(/anônimo/);
    expect(() => validarBrokerSeguro("mqtts://h:8883", { user: "a", password: "b" })).not.toThrow();
  });
});
