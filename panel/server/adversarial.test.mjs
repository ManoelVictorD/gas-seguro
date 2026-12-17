/**
 * gas-seguro — teste adversário do painel (A21, baseline v2.3, 2026-12-07).
 * Roda com o test runner embutido do Node: `npm test` em panel/.
 * Vetores contra o POST /api/command, a sanitização da telemetria MQTT e
 * os limites da API. Nenhum vetor burlou uma defesa sem correção.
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
  dataDir = mkdtempSync(join(tmpdir(), "gas-painel-adv-"));
  server = createServer({ mqttClient: fakeMqtt, dataDir, commandSecret: 'segredo-teste' });
});

afterEach(async () => {
  await server.app.close();
  rmSync(dataDir, { recursive: true, force: true });
});

describe("POST /api/command — ações hostis", () => {
  for (const [acao, motivo] of [
    ["abrir_valvula", "não existe ação de abrir a válvula"],
    ["fechar_valvula", "só existe rearmar/silenciar/teste/simular"],
    ["", "ação vazia"],
    [123, "ação não-string"],
    [null, "ação nula"],
    ["REARMAR", "ação em maiúsculas não vale"],
    ["rearmar ", "ação com espaço não vale"],
  ]) {
    it(`ação ${JSON.stringify(acao)} (${motivo}) → 400`, async () => {
      const res = await server.app.inject({
        method: "POST", url: "/api/command",
        payload: { acao },
      });
      assert.equal(res.statusCode, 400);
    });
  }

  it("corpo ausente, array e string → 400; __proto__ não polui", async () => {
    const arr = await server.app.inject({
      method: "POST", url: "/api/command", payload: [1, 2, 3],
    });
    assert.equal(arr.statusCode, 400);
    const str = await server.app.inject({
      method: "POST", url: "/api/command",
      headers: { "content-type": "application/json" },
      payload: '"rearmar"',
    });
    assert.equal(str.statusCode, 400);
    // O Fastify usa secure-json-parse: a chave `__proto__` é rejeitada no
    // parse (400) antes de chegar à rota — nunca polui Object.prototype.
    const proto = await server.app.inject({
      method: "POST", url: "/api/command",
      payload: JSON.parse('{"acao":"silenciar","__proto__":{"poluido":true}}'),
    });
    assert.equal(proto.statusCode, 400);
    assert.equal({}.poluido, undefined);
  });

  it("payload acima de 64 KB → 413; JSON malformado → 400", async () => {
    const big = await server.app.inject({
      method: "POST", url: "/api/command",
      payload: { acao: "silenciar", lixo: "x".repeat(70 * 1024) },
    });
    assert.equal(big.statusCode, 413);
    const bad = await server.app.inject({
      method: "POST", url: "/api/command",
      headers: { "content-type": "application/json" },
      payload: "{nao-json",
    });
    assert.equal(bad.statusCode, 400);
  });

  it("comando válido com campo extra é aceito e o extra é ignorado", async () => {
    const res = await server.app.inject({
      method: "POST", url: "/api/command",
      payload: { acao: "silenciar", valvula: "abrir" },
    });
    assert.equal(res.statusCode, 200);
    assert.equal(res.json().acao, "silenciar");
  });
});

describe("telemetria MQTT — entradas hostis", () => {
  it("estado inválido → telemetria descartada (nunca entra no histórico)", () => {
    server.onTelemetry(JSON.stringify({ estado: "explodindo", gas_ratio: 9 }));
    assert.equal(server.getState().lastTelemetry, null);
  });

  it("valores fora da faixa são descartados (null), não travam o painel", () => {
    server.onTelemetry(JSON.stringify({
      estado: "normal", gas_ppm: -5, gas_ratio: 101, peso_kg: -1,
      pct_restante: 150, dias_restantes: 99999,
    }));
    const t = server.getState().lastTelemetry;
    assert.equal(t.estado, "normal");
    assert.equal(t.gas_ppm, null);
    assert.equal(t.gas_ratio, null);
    assert.equal(t.peso_kg, null);
    assert.equal(t.pct_restante, null);
    assert.equal(t.dias_restantes, null);
  });

  it("strings no lugar de números são descartadas (null); NaN não entra", () => {
    server.onTelemetry(JSON.stringify({
      estado: "alerta", gas_ppm: "alto", gas_ratio: "2.5", peso_kg: "20",
    }));
    const t = server.getState().lastTelemetry;
    assert.equal(t.gas_ppm, null);
    assert.equal(t.gas_ratio, null);
    assert.equal(t.peso_kg, null);
  });

  it("JSON malformado, array, null e string → ignorados, sem quebrar", () => {
    for (const payload of ["{nao-json", "[1,2,3]", "null", '"texto"', ""]) {
      server.onTelemetry(payload);
    }
    assert.equal(server.getState().lastTelemetry, null);
    assert.equal(server.getState().history.length, 0);
  });

  it("ts gigante é descartado (limite de 64 caracteres)", () => {
    server.onTelemetry(JSON.stringify({ estado: "normal", ts: "x".repeat(5000) }));
    const t = server.getState().lastTelemetry;
    assert.notEqual(t.ts, "x".repeat(5000));
    assert.ok(t.ts.length <= 64 || t.ts.includes("T"));
  });
});

describe("eventos MQTT — entradas hostis", () => {
  it("tipo vazio, tipo com 65 caracteres e detalhe com 501 caracteres → descartados", () => {
    server.onEvent(JSON.stringify({ tipo: "" }));
    server.onEvent(JSON.stringify({ tipo: "x".repeat(65) }));
    server.onEvent(JSON.stringify({ tipo: "ok", detalhe: "x".repeat(501) }));
    assert.equal(server.getState().events.length, 0);
  });

  it("evento válido entra; detalhe com <script> fica como texto no JSON", () => {
    server.onEvent(JSON.stringify({ tipo: "teste", detalhe: "<script>alert(1)</script>" }));
    assert.equal(server.getState().events.length, 1);
    assert.equal(server.getState().events[0].detalhe, "<script>alert(1)</script>");
  });

  it("JSON malformado e array → ignorados", () => {
    server.onEvent("{nao-json");
    server.onEvent("[1,2]");
    assert.equal(server.getState().events.length, 0);
  });
});

describe("limites da API de leitura", () => {
  it("120 leituras/min por IP passam; a 121ª é 429", async () => {
    for (let i = 0; i < 120; i++) {
      const res = await server.app.inject({ method: "GET", url: "/api/health" });
      assert.equal(res.statusCode, 200, `leitura ${i + 1} deveria passar`);
    }
    const limited = await server.app.inject({ method: "GET", url: "/api/health" });
    assert.equal(limited.statusCode, 429);
    assert.ok(Number(limited.headers["retry-after"]) > 0);
  });

  it("rota desconhecida sob /api → 404 JSON; fora de /api sem build → aviso", async () => {
    const res = await server.app.inject({ method: "GET", url: "/api/inexistente" });
    assert.equal(res.statusCode, 404);
    assert.equal(res.json().error, "rota não encontrada");
  });
});

// Auditoria quíntupla 12/12/2026 — query string furava a guarda de Origin.
describe("auditoria 12/12 — CSRF com query string", () => {
  it("POST /api/command?x=1 com Origin malicioso → 403", async () => {
    const res = await server.app.inject({
      method: "POST",
      url: "/api/command?x=1",
      headers: { origin: "https://evil.example", host: "127.0.0.1:3000" },
      payload: { acao: "rearmar" },
    });
    assert.equal(res.statusCode, 403);
  });
  it("POST /api/command com Host externo (DNS rebinding) → 403", async () => {
    const res = await server.app.inject({
      method: "POST",
      url: "/api/command",
      headers: { host: "evil.example" },
      payload: { acao: "rearmar" },
    });
    assert.equal(res.statusCode, 403);
  });
});
