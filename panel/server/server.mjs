/**
 * gas-seguro — painel web (Fastify).
 *
 * - Assina gas-seguro/telemetria (retain) e gas-seguro/eventos no Mosquitto.
 * - Sem broker, funciona em modo demonstração (o simulador pode ser usado
 *   em modo seco, ou o painel mostra o último estado conhecido).
 * - API: GET /api/state, GET /api/events, GET /api/history,
 *   POST /api/command {acao}, GET /api/health.
 * - Eventos persistidos em data/events.json (append-only, local, sem nuvem).
 * - Nenhum dado pessoal é registrado; eventos só têm metadados.
 */
import { createRequire } from "node:module";
import { readFileSync, writeFileSync, mkdirSync, existsSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import Fastify from "fastify";

const require = createRequire(import.meta.url);
const __dirname = dirname(fileURLToPath(import.meta.url));
const ROOT = join(__dirname, "..");
const DATA_DIR = join(ROOT, "data");
const EVENTS_FILE = join(DATA_DIR, "events.json");

const BROKER = process.env.MQTT_BROKER ?? "";
const PORT = Number(process.env.PORT ?? 3000);
const HOST = process.env.HOST ?? "127.0.0.1";

const VALID_ACTIONS = new Set(["teste_buzzer", "simular_vazamento", "rearmar", "silenciar"]);

export function createServer({ mqttClient = null, clock = () => new Date() } = {}) {
  const app = Fastify({ logger: false });
  let lastTelemetry = null;
  let history = [];
  let events = [];
  if (existsSync(EVENTS_FILE)) {
    try {
      events = JSON.parse(readFileSync(EVENTS_FILE, "utf-8"));
    } catch {
      events = [];
    }
  }

  function persistEvents() {
    mkdirSync(DATA_DIR, { recursive: true });
    writeFileSync(EVENTS_FILE, JSON.stringify(events.slice(-500), null, 2));
  }

  function addEvent(tipo, detalhe) {
    const ev = { tipo, detalhe, ts: clock().toISOString() };
    events.push(ev);
    persistEvents();
    return ev;
  }

  function onTelemetry(payload) {
    try {
      const data = JSON.parse(payload.toString());
      if (typeof data.estado !== "string") return;
      lastTelemetry = { ...data, receivedAt: clock().toISOString() };
      history.push(lastTelemetry);
      if (history.length > 300) history = history.slice(-300);
    } catch {
      // Telemetria malformada: ignorada, nunca quebra o painel.
    }
  }

  function onEvent(payload) {
    try {
      const ev = JSON.parse(payload.toString());
      if (typeof ev.tipo !== "string") return;
      events.push({ ...ev, ts: ev.ts ?? clock().toISOString() });
      if (events.length > 500) events = events.slice(-500);
      persistEvents();
    } catch {
      // Evento malformado: ignorado.
    }
  }

  // Assinatura MQTT (quando há cliente — em produção, o Mosquitto local).
  if (mqttClient) {
    mqttClient.on("message", (topic, payload) => {
      if (topic === "gas-seguro/telemetria") onTelemetry(payload);
      if (topic === "gas-seguro/eventos") onEvent(payload);
    });
    mqttClient.subscribe?.("gas-seguro/telemetria");
    mqttClient.subscribe?.("gas-seguro/eventos");
  }

  app.get("/api/health", async () => ({
    ok: true,
    broker: BROKER || "não configurado (modo demonstração)",
    state: lastTelemetry?.estado ?? "sem dados",
  }));

  app.get("/api/state", async () => ({
    telemetry: lastTelemetry,
    events: events.slice(-20).reverse(),
  }));

  app.get("/api/history", async () => ({ history: history.slice(-120) }));

  app.get("/api/events", async () => ({ events: events.slice(-100).reverse() }));

  app.post("/api/command", async (req, reply) => {
    const { acao } = req.body ?? {};
    if (typeof acao !== "string" || !VALID_ACTIONS.has(acao)) {
      return reply.code(400).send({ error: "ação inválida", validas: [...VALID_ACTIONS] });
    }
    const payload = JSON.stringify({ acao, ts: clock().toISOString() });
    if (mqttClient) {
      mqttClient.publish?.("gas-seguro/comando", payload);
    }
    addEvent("comando", `comando enviado pelo painel: ${acao}`);
    return { ok: true, acao, via: mqttClient ? "mqtt" : "local (sem broker)" };
  });

  // Front-end React (build em dist/).
  const dist = join(ROOT, "dist");
  if (existsSync(join(dist, "index.html"))) {
    const fastifyStatic = require("@fastify/static");
    app.register(fastifyStatic, { root: dist, prefix: "/" });
    app.setNotFoundHandler((req, reply) => {
      if (req.raw.url.startsWith("/api/")) return reply.code(404).send({ error: "rota não encontrada" });
      return reply.sendFile("index.html");
    });
  } else {
    app.get("/", async () => ({
      aviso: "painel React ainda não compilado — rode `npm run build` em panel/",
      api: ["/api/health", "/api/state", "/api/events", "/api/history"],
    }));
  }

  return { app, onTelemetry, onEvent, addEvent, getState: () => ({ lastTelemetry, events, history }) };
}

// Execução direta: `node server/server.mjs`
if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const { app } = createServer();
  let mqttClient = null;
  if (BROKER) {
    const mqtt = await import("mqtt").catch(() => null);
    if (mqtt) {
      mqttClient = mqtt.default.connect(BROKER);
      mqttClient.on("connect", () => console.log(`gas-seguro: painel conectado ao broker ${BROKER}`));
      mqttClient.on("error", (err) => console.error("MQTT:", err.message));
      // Re-cria o servidor com o cliente (assinatura ativa).
      const wired = createServer({ mqttClient });
      await wired.app.listen({ port: PORT, host: HOST });
      console.log(`gas-seguro: painel em http://${HOST}:${PORT}`);
      process.exit(0);
    }
    console.warn("gas-seguro: pacote mqtt não instalado no painel — modo demonstração");
  }
  await app.listen({ port: PORT, host: HOST });
  console.log(`gas-seguro: painel em http://${HOST}:${PORT} (sem broker — modo demonstração)`);
}
