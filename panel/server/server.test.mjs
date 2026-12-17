/**
 * gas-seguro — testes do servidor do painel (camadas de segurança).
 * Roda com o test runner embutido do Node: `npm test` em panel/.
 * O servidor usa um diretório de dados temporário (nunca panel/data/).
 */
import { describe, it, beforeEach, afterEach } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { createServer } from "./server.mjs";

const fakeMqtt = { on() {}, subscribe() {}, publish() {} };

let dataDir;
let server;

beforeEach(() => {
  dataDir = mkdtempSync(join(tmpdir(), "gas-painel-teste-"));
  server = createServer({ mqttClient: fakeMqtt, dataDir, commandSecret: 'segredo-teste' });
});

afterEach(async () => {
  await server.app.close();
  rmSync(dataDir, { recursive: true, force: true });
});

describe("security headers", () => {
  it("GET /api/health carrega CSP restritiva e demais headers", async () => {
    const res = await server.app.inject({ method: "GET", url: "/api/health" });
    assert.equal(res.statusCode, 200);
    assert.equal(res.headers["x-content-type-options"], "nosniff");
    assert.equal(res.headers["x-frame-options"], "DENY");
    assert.ok(res.headers["strict-transport-security"]);
    assert.equal(res.headers["referrer-policy"], "no-referrer");
    const csp = String(res.headers["content-security-policy"] ?? "");
    assert.ok(csp.includes("default-src 'self'"));
    assert.ok(csp.includes("frame-ancestors 'none'"));
    assert.ok(csp.includes("object-src 'none'"));
  });
});

describe("rate limit do comando", () => {
  it("10 comandos/min por IP passam; o 11º é 429 com Retry-After", async () => {
    for (let i = 0; i < 10; i++) {
      const res = await server.app.inject({
        method: "POST",
        url: "/api/command",
        payload: { acao: "silenciar" },
      });
      assert.equal(res.statusCode, 200, `comando ${i + 1} deveria passar`);
    }
    const limited = await server.app.inject({
      method: "POST",
      url: "/api/command",
      payload: { acao: "silenciar" },
    });
    assert.equal(limited.statusCode, 429);
    assert.ok(Number(limited.headers["retry-after"]) > 0);
  });

  it("ação inválida continua 400 (não conta como comando válido)", async () => {
    const res = await server.app.inject({
      method: "POST",
      url: "/api/command",
      payload: { acao: "abrir_valvula" },
    });
    assert.equal(res.statusCode, 400);
  });

  it("corpo que não é objeto é 400", async () => {
    const res = await server.app.inject({
      method: "POST",
      url: "/api/command",
      payload: [1, 2, 3],
    });
    assert.equal(res.statusCode, 400);
  });
});

describe("validação da telemetria MQTT (allowlist)", () => {
  it("telemetria válida entra no estado; campos desconhecidos são descartados", () => {
    server.onTelemetry(
      JSON.stringify({
        gas_ppm: 120,
        gas_ratio: 1.2,
        peso_kg: 20,
        pct_restante: 50,
        dias_restantes: 30,
        estado: "normal",
        ts: "123",
        campo_malicioso: "x".repeat(100),
      }),
    );
    const { lastTelemetry } = server.getState();
    assert.equal(lastTelemetry.estado, "normal");
    assert.equal(lastTelemetry.gas_ppm, 120);
    assert.equal(lastTelemetry.campo_malicioso, undefined);
  });

  it("estado fora do enum descarta a telemetria", () => {
    server.onTelemetry(JSON.stringify({ estado: "explodindo", gas_ratio: 9 }));
    assert.equal(server.getState().lastTelemetry, null);
  });

  it("valores fora da faixa viram null, sem quebrar o painel", () => {
    server.onTelemetry(
      JSON.stringify({ estado: "alerta", gas_ratio: 99999, peso_kg: -5, gas_ppm: "muito" }),
    );
    const { lastTelemetry } = server.getState();
    assert.equal(lastTelemetry.estado, "alerta");
    assert.equal(lastTelemetry.gas_ratio, null);
    assert.equal(lastTelemetry.peso_kg, null);
    assert.equal(lastTelemetry.gas_ppm, null);
  });

  it("JSON malformado é ignorado", () => {
    server.onTelemetry("{não-json");
    assert.equal(server.getState().lastTelemetry, null);
  });
});

describe("validação de eventos MQTT (allowlist)", () => {
  it("evento válido entra; detalhe gigante é descartado", () => {
    server.onEvent(JSON.stringify({ tipo: "valvula", detalhe: "válvula FECHADA", ts: "1" }));
    server.onEvent(JSON.stringify({ tipo: "x", detalhe: "y".repeat(501) }));
    const { events } = server.getState();
    assert.equal(events.length, 1);
    assert.equal(events[0].tipo, "valvula");
  });

  it("evento sem tipo é descartado", () => {
    server.onEvent(JSON.stringify({ detalhe: "sem tipo" }));
    assert.equal(server.getState().events.length, 0);
  });
});

describe("limite de payload", () => {
  it("corpo acima de 64 KiB é 413", async () => {
    const res = await server.app.inject({
      method: "POST",
      url: "/api/command",
      payload: { acao: "silenciar", lixo: "x".repeat(70 * 1024) },
    });
    assert.equal(res.statusCode, 413);
  });
});

describe("guarda de Origin no comando (CSRF, A21)", () => {
  it("Origin de site malicioso é 403 e não executa o comando", async () => {
    const res = await server.app.inject({
      method: "POST",
      url: "/api/command",
      headers: { origin: "https://site-malicioso.example" },
      payload: { acao: "rearmar" },
    });
    assert.equal(res.statusCode, 403);
    assert.equal(server.getState().events.length, 0);
  });

  it("Origin local passa; sem Origin (curl) também passa", async () => {
    const local = await server.app.inject({
      method: "POST",
      url: "/api/command",
      headers: { origin: "http://127.0.0.1:3000" },
      payload: { acao: "silenciar" },
    });
    assert.equal(local.statusCode, 200);
    const semOrigin = await server.app.inject({
      method: "POST",
      url: "/api/command",
      payload: { acao: "silenciar" },
    });
    assert.equal(semOrigin.statusCode, 200);
  });
});

describe("events.json corrompido no carregamento", () => {
  it("JSON válido que não é array não derruba o painel (vira [])", async () => {
    const { writeFileSync } = await import("node:fs");
    await server.app.close();
    writeFileSync(join(dataDir, "events.json"), JSON.stringify({ nao: "um array" }));
    server = createServer({ mqttClient: fakeMqtt, dataDir, commandSecret: 'segredo-teste' });
    const res = await server.app.inject({ method: "GET", url: "/api/state" });
    assert.equal(res.statusCode, 200);
    assert.deepEqual(JSON.parse(res.body).events, []);
    // E o painel volta a funcionar: um comando persiste sem lançar.
    const cmd = await server.app.inject({
      method: "POST",
      url: "/api/command",
      payload: { acao: "silenciar" },
    });
    assert.equal(cmd.statusCode, 200);
  });

  it("entradas malformadas no array são descartadas no carregamento", async () => {
    const { writeFileSync } = await import("node:fs");
    await server.app.close();
    writeFileSync(
      join(dataDir, "events.json"),
      JSON.stringify([{ tipo: "valvula", detalhe: "ok", ts: "1" }, "lixo", 42, { sem: "tipo" }, null]),
    );
    server = createServer({ mqttClient: fakeMqtt, dataDir, commandSecret: 'segredo-teste' });
    assert.equal(server.getState().events.length, 1);
    assert.equal(server.getState().events[0].tipo, "valvula");
  });
});
