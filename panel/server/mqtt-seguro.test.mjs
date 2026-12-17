import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { createHmac } from "node:crypto";
import { createServer, validarBrokerSeguro, assinarComando } from "./server.mjs";

describe("crítico ESP-09/12 — MQTT TLS+auth e comando assinado", () => {
  it("recusa mqtt:// anônimo e mqtt:// remoto mesmo com opt-in", () => {
    assert.throws(() => validarBrokerSeguro("mqtt://192.168.0.100:1883", { user: "a", password: "b" }), /sem TLS/);
    assert.throws(() => validarBrokerSeguro("mqtt://192.168.0.100:1883", { user: "a", password: "b", insecureLocal: true }), /sem TLS/);
    assert.throws(() => validarBrokerSeguro("mqtts://broker:8883", {}), /anônimo/);
    validarBrokerSeguro("mqtts://broker:8883", { user: "a", password: "b" });
    validarBrokerSeguro("mqtt://127.0.0.1:1883", { user: "a", password: "b", insecureLocal: true });
  });
  it("assinatura HMAC confere e adulteração falha", () => {
    const c = assinarComando("rearmar", "s3", "nonce1", "2026-12-17T00:00:00.000Z");
    const esperado = createHmac("sha256", "s3").update(`rearmar.nonce1.${c.ts}`).digest("hex");
    assert.equal(c.assinatura, esperado);
    assert.notEqual(assinarComando("silenciar", "s3", "nonce1", c.ts).assinatura, c.assinatura);
  });
  it("sem segredo, comando NÃO publica (fail-safe 503)", async () => {
    const publicados = [];
    const fake = { on() {}, subscribe() {}, publish: (t, p) => publicados.push([t, p]) };
    const { app } = createServer({ mqttClient: fake, dataDir: mkdtempSync(join(tmpdir(), "gas-")), commandSecret: "" });
    const r = await app.inject({ method: "POST", url: "/api/command", payload: { acao: "rearmar" } });
    assert.equal(r.statusCode, 503);
    assert.deepEqual(publicados, []);
    await app.close();
  });
  it("com segredo, publica comando assinado com nonce", async () => {
    const publicados = [];
    const fake = { on() {}, subscribe() {}, publish: (t, p) => publicados.push([t, p]) };
    const { app } = createServer({ mqttClient: fake, dataDir: mkdtempSync(join(tmpdir(), "gas-")), commandSecret: "s3" });
    const r = await app.inject({ method: "POST", url: "/api/command", payload: { acao: "rearmar" } });
    assert.equal(r.statusCode, 200);
    const payload = JSON.parse(publicados[0][1]);
    assert.match(payload.nonce, /^[0-9a-f]{32}$/);
    assert.equal(payload.assinatura, createHmac("sha256", "s3").update(`rearmar.${payload.nonce}.${payload.ts}`).digest("hex"));
    await app.close();
  });
});
