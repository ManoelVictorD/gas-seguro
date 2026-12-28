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
 * - Segurança: security headers em todas as respostas; rate limit na API
 *   (10 req/min por IP no POST /api/command — comando que mexe na válvula —
 *   e 120 req/min nas leituras); validação com allowlist em tudo que entra
 *   (telemetria MQTT, eventos MQTT, corpo do comando); sem CORS (same-origin);
 *   guarda de Origin no POST /api/command (CSRF — um site malicioso não
 *   aciona a válvula pelo navegador do operador).
 *   Canal de comando (parecer ESP-09/12 17/12, risco físico GLP): broker
 *   exige TLS 8883 + usuário/senha (mqtt:// só loopback com opt-in explícito
 *   GAS_MQTT_INSECURE_LOCAL=1, nunca em montagem real) e todo comando é
 *   assinado HMAC-SHA256 com GAS_COMMAND_SECRET + nonce anti-replay;
 *   sem segredo o painel NÃO publica comando (fail-safe 503).
 */
import { createRequire } from "node:module";
import { readFileSync, writeFileSync, renameSync, mkdirSync, existsSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import Fastify from "fastify";
import { createHmac, randomBytes } from "node:crypto";

const require = createRequire(import.meta.url);
const __dirname = dirname(fileURLToPath(import.meta.url));
const ROOT = join(__dirname, "..");
const DATA_DIR = join(ROOT, "data");
const EVENTS_FILE = join(DATA_DIR, "events.json");

const BROKER = process.env.MQTT_BROKER ?? "";
const MQTT_USER = process.env.MQTT_USER ?? "";
const MQTT_PASSWORD = process.env.MQTT_PASSWORD ?? "";
const COMMAND_SECRET = process.env.GAS_COMMAND_SECRET ?? "";

/** Broker seguro ou não sobe: mqtts:// (TLS 8883) + autenticação.
 * mqtt:// anônimo era o crítico ESP-09/12 — só loopback com opt-in
 * explícito para simulador local, nunca com válvula real. */
export function validarBrokerSeguro(broker, { user = "", password = "", insecureLocal = false } = {}) {
  if (!broker) return;
  let u;
  try { u = new URL(broker); } catch { throw new Error("MQTT_BROKER inválido"); }
  const loopback = ["127.0.0.1", "localhost", "::1"].includes(u.hostname);
  if (u.protocol === "mqtt:" && !(insecureLocal && loopback)) {
    throw new Error("MQTT_BROKER sem TLS recusado: use mqtts://host:8883 (mqtt:// só loopback com GAS_MQTT_INSECURE_LOCAL=1)");
  }
  if (u.protocol !== "mqtts:" && u.protocol !== "mqtt:") throw new Error(`MQTT_BROKER protocolo recusado: ${u.protocol}`);
  if (!user || !password) throw new Error("MQTT_USER/MQTT_PASSWORD obrigatórios: broker anônimo recusado (canal de comando GLP)");
}

export function assinarComando(acao, secret, nonce = randomBytes(16).toString("hex"), ts = new Date().toISOString()) {
  const assinatura = createHmac("sha256", secret).update(`${acao}.${nonce}.${ts}`).digest("hex");
  return { acao, nonce, ts, assinatura };
}
const PORT = Number(process.env.PORT ?? 3000);
if (!Number.isInteger(PORT) || PORT < 1 || PORT > 65535) {
  throw new Error(`PORT inválida: ${process.env.PORT}`);
}
function maskBroker(url) {
  try {
    const u = new URL(url);
    if (u.username || u.password) { u.username = "***"; u.password = "***"; }
    return u.toString();
  } catch { return url ? "(broker configurado)" : url; }
}
const HOST = process.env.HOST ?? "127.0.0.1";

const VALID_ACTIONS = new Set(["teste_buzzer", "simular_vazamento", "rearmar", "silenciar"]);
const VALID_STATES = new Set(["normal", "atencao", "alerta", "emergencia", "falha"]);

const SECURITY_HEADERS = {
  "Content-Security-Policy":
    "default-src 'self'; base-uri 'self'; frame-ancestors 'none'; " +
    "form-action 'self'; img-src 'self' data:; script-src 'self'; " +
    "style-src 'self'; font-src 'self'; connect-src 'self'; object-src 'none'",
  "Strict-Transport-Security": "max-age=31536000; includeSubDomains",
  "X-Content-Type-Options": "nosniff",
  "X-Frame-Options": "DENY",
  "Referrer-Policy": "no-referrer",
  "Cross-Origin-Opener-Policy": "same-origin",
  "Cross-Origin-Resource-Policy": "same-origin",
  "Permissions-Policy": "camera=(), microphone=(), geolocation=()",
};

/** Rate limit em memória (janela fixa por chave). Retorna os segundos de espera ou 0. */
function createRateLimiter(max, windowMs) {
  const hits = new Map();
  return (key, now = Date.now()) => {
    // Poda (passada 4): o mapa não cresce com cada IP distinto — janelas
    // expiradas são descartadas quando o mapa passa de 1000 chaves.
    if (hits.size > 1000) {
      for (const [k, entry] of hits) {
        if (now - entry.windowStart >= windowMs) hits.delete(k);
      }
    }
    const entry = hits.get(key);
    if (!entry || now - entry.windowStart >= windowMs) {
      hits.set(key, { count: 1, windowStart: now });
      return 0;
    }
    entry.count += 1;
    if (entry.count <= max) return 0;
    return Math.max(1, Math.ceil((entry.windowStart + windowMs - now) / 1000));
  };
}

/**
 * Guarda de CSRF para o comando (A21, passada 4): o POST /api/command
 * aciona a válvula física. Sem Origin (curl, cliente não-navegador) é
 * legítimo; com Origin de outro site é CSRF e cai em 403 antes do rate
 * limit e da execução. O Fastify rejeitaria um form cross-origin pelo
 * content-type hoje, mas por comportamento do parser — não por decisão;
 * a guarda explícita é a defesa de verdade.
 */
function originIsLocal(origin) {
  if (origin === undefined) return true;
  try {
    const hostname = new URL(origin).hostname.replace(/^\[|\]$/g, "").toLowerCase();
    return hostname === "localhost" || hostname === "::1" || /^127\.\d+\.\d+\.\d+$/.test(hostname);
  } catch {
    return false;
  }
}

/** Número finito dentro da faixa, ou null quando inválido. */
function finiteInRange(value, min, max) {
  if (typeof value !== "number" || !Number.isFinite(value)) return null;
  if (value < min || value > max) return null;
  return value;
}

/**
 * Sanitiza a telemetria vinda do MQTT: só os campos conhecidos, com faixas
 * plausíveis; qualquer campo fora do formato é descartado (nunca quebra o
 * painel e nunca entra dado arbitrário no histórico). Retorna null quando o
 * estado é inválido (telemetria descartada).
 */
function sanitizeTelemetry(data, clock) {
  if (!data || typeof data !== "object" || Array.isArray(data)) return null;
  if (typeof data.estado !== "string" || !VALID_STATES.has(data.estado)) return null;
  const ts = typeof data.ts === "number" ? String(data.ts) : typeof data.ts === "string" && data.ts.length <= 64 ? data.ts : null;
  return {
    gas_ppm: data.gas_ppm === null ? null : finiteInRange(data.gas_ppm, 0, 100000),
    gas_ratio: finiteInRange(data.gas_ratio, 0, 100),
    peso_kg: finiteInRange(data.peso_kg, 0, 100),
    pct_restante: finiteInRange(data.pct_restante, 0, 100),
    dias_restantes: data.dias_restantes === null ? null : finiteInRange(data.dias_restantes, 0, 3650),
    estado: data.estado,
    ts: ts ?? clock().toISOString(),
    receivedAt: clock().toISOString(),
  };
}

/** Sanitiza um evento vindo do MQTT: só tipo/detalhe, com tamanho limitado. */
function sanitizeEvent(ev, clock) {
  if (!ev || typeof ev !== "object" || Array.isArray(ev)) return null;
  if (typeof ev.tipo !== "string" || ev.tipo.length === 0 || ev.tipo.length > 64) return null;
  if (ev.detalhe !== undefined && (typeof ev.detalhe !== "string" || ev.detalhe.length > 500)) return null;
  const ts = typeof ev.ts === "number" ? String(ev.ts) : typeof ev.ts === "string" && ev.ts.length <= 64 ? ev.ts : null;
  return { tipo: ev.tipo, detalhe: ev.detalhe ?? "", ts: ts ?? clock().toISOString() };
}

export function createServer({ mqttClient = null, clock = () => new Date(), dataDir = DATA_DIR, commandSecret = COMMAND_SECRET } = {}) {
  const EVENTS_FILE = join(dataDir, "events.json");
  const app = Fastify({ logger: false, bodyLimit: 64 * 1024, connectionTimeout: 30_000, requestTimeout: 30_000 });
  let lastTelemetry = null;
  let history = [];
  let events = [];
  if (existsSync(EVENTS_FILE)) {
    try {
      const parsed = JSON.parse(readFileSync(EVENTS_FILE, "utf-8"));
      // O arquivo tem que ser um array de eventos (passada 4): um JSON
      // válido que não é array (ex.: {}) faria events.push/events.slice
      // lançar e o painel responder 500 em tudo. Entradas malformadas
      // (sem `tipo` string) são descartadas no carregamento.
      events = Array.isArray(parsed)
        ? parsed.filter((e) => e && typeof e === "object" && !Array.isArray(e) && typeof e.tipo === "string")
        : [];
    } catch {
      events = [];
    }
  }

  // Security headers em todas as respostas.
  app.addHook("onSend", async (_request, reply, payload) => {
    for (const [name, value] of Object.entries(SECURITY_HEADERS)) reply.header(name, value);
    return payload;
  });

  // Rate limit da API (por IP): leituras 120/min; comando 10/min (segurança física).
  const allowRead = createRateLimiter(120, 60_000);
  const allowCommand = createRateLimiter(10, 60_000);
  app.addHook("onRequest", async (req, reply) => {
    // Decisão por pathname, nunca pela URL crua (auditoria 12/12):
    // /api/command?x=1 furava a guarda de Origin e o rate limit.
    const pathname = new URL(req.raw.url, "http://127.0.0.1").pathname;
    if (!pathname.startsWith("/api/")) return;
    const isCommand = req.method === "POST" && pathname === "/api/command";
    if (isCommand) {
      const host = String(req.headers.host ?? "").replace(/:\d+$/, "").replace(/^\[|\]$/g, "").toLowerCase();
      if (!(host === "localhost" || host === "::1" || /^127\.\d+\.\d+\.\d+$/.test(host))) {
        return reply.code(403).send({ error: "host não permitido" });
      }
    }
    if (isCommand && !originIsLocal(req.headers.origin)) {
      return reply.code(403).send({ error: "origem não permitida" });
    }
    const retryAfter = isCommand ? allowCommand(req.ip) : allowRead(req.ip);
    if (retryAfter > 0) {
      return reply
        .header("Retry-After", String(retryAfter))
        .code(429)
        .send({ error: "Muitas requisições. Tente novamente em breve." });
    }
  });

  function persistEvents() {
    mkdirSync(dataDir, { recursive: true });
    const tmp = `${EVENTS_FILE}.tmp`;
    writeFileSync(tmp, JSON.stringify(events.slice(-500), null, 2));
    renameSync(tmp, EVENTS_FILE);
  }

  function addEvent(tipo, detalhe) {
    const ev = { tipo, detalhe, ts: clock().toISOString() };
    events.push(ev);
    if (events.length > 500) events = events.slice(-500);
    persistEvents();
    return ev;
  }

  function onTelemetry(payload) {
    if (payload.length > 64 * 1024) return;
    try {
      const data = JSON.parse(payload.toString());
      const clean = sanitizeTelemetry(data, clock);
      if (!clean) return; // telemetria fora do formato: descartada, nunca quebra o painel
      lastTelemetry = clean;
      history.push(lastTelemetry);
      if (history.length > 300) history = history.slice(-300);
    } catch {
      // Telemetria malformada: ignorada, nunca quebra o painel.
    }
  }

  function onEvent(payload) {
    if (payload.length > 64 * 1024) return;
    try {
      const ev = JSON.parse(payload.toString());
      const clean = sanitizeEvent(ev, clock);
      if (!clean) return;
      events.push(clean);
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
    broker: BROKER ? maskBroker(BROKER) : "não configurado (modo demonstração)",
    state: lastTelemetry?.estado ?? "sem dados",
  }));

  app.get("/api/state", async () => ({
    telemetry: lastTelemetry,
    events: events.slice(-20).reverse(),
  }));

  app.get("/api/history", async () => ({ history: history.slice(-120) }));

  app.get("/api/events", async () => ({ events: events.slice(-100).reverse() }));

  app.post("/api/command", async (req, reply) => {
    const body = req.body ?? {};
    if (typeof body !== "object" || Array.isArray(body)) {
      return reply.code(400).send({ error: "corpo inválido" });
    }
    const { acao } = body;
    if (typeof acao !== "string" || !VALID_ACTIONS.has(acao)) {
      return reply.code(400).send({ error: "ação inválida", validas: [...VALID_ACTIONS] });
    }
    if (mqttClient && !commandSecret) {
      // Fail-safe: sem segredo não existe comando assinado — não publica.
      return reply.code(503).send({ error: "GAS_COMMAND_SECRET ausente: comando recusado (fail-safe)" });
    }
    const payload = JSON.stringify(assinarComando(acao, commandSecret, undefined, clock().toISOString()));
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
  } else {
    app.get("/", async () => ({
      aviso: "painel React ainda não compilado, rode `npm run build` em panel/",
      api: ["/api/health", "/api/state", "/api/events", "/api/history"],
    }));
  }

  // 404 consistente em JSON para /api (com ou sem o build do front-end).
  // Antes, sem o build, uma rota /api desconhecida caía no 404 padrão do
  // Fastify ("Not Found"). Achado do teste adversário (A21, 2026-12-07).
  app.setNotFoundHandler((req, reply) => {
    if (req.raw.url.startsWith("/api/")) return reply.code(404).send({ error: "rota não encontrada" });
    if (existsSync(join(dist, "index.html"))) return reply.sendFile("index.html");
    return reply.code(404).send({ error: "rota não encontrada" });
  });

  return { app, onTelemetry, onEvent, addEvent, getState: () => ({ lastTelemetry, events, history }) };
}

// Execução direta: `node server/server.mjs`
if (process.argv[1] === fileURLToPath(import.meta.url)) {
  let mqttClient = null;
  if (BROKER) {
    const mqtt = await import("mqtt").catch((e) => { console.error("gas-seguro: biblioteca MQTT indisponivel, painel sem broker:", e.message); return null; });
    if (mqtt) {
      validarBrokerSeguro(BROKER, { user: MQTT_USER, password: MQTT_PASSWORD, insecureLocal: process.env.GAS_MQTT_INSECURE_LOCAL === "1" });
      if (!COMMAND_SECRET) throw new Error("GAS_COMMAND_SECRET obrigatório com broker (comando assinado)");
      const mqttOptions = { username: MQTT_USER, password: MQTT_PASSWORD, rejectUnauthorized: true };
      mqttClient = mqtt.default.connect(BROKER, mqttOptions);
      mqttClient.on("connect", () => console.log(`gas-seguro: painel conectado ao broker ${maskBroker(BROKER)}`));
      mqttClient.on("error", (err) => console.error("MQTT:", err.message));
      // Re-cria o servidor com o cliente (assinatura ativa).
      const wired = createServer({ mqttClient });
      await wired.app.listen({ port: PORT, host: HOST });
      console.log(`gas-seguro: painel em http://${HOST}:${PORT}`);
    } else {
      console.warn("gas-seguro: pacote mqtt não instalado no painel, modo demonstração");
      const { app } = createServer();
      await app.listen({ port: PORT, host: HOST });
      console.log(`gas-seguro: painel em http://${HOST}:${PORT} (sem broker, modo demonstração)`);
    }
  } else {
    const { app } = createServer();
    await app.listen({ port: PORT, host: HOST });
    console.log(`gas-seguro: painel em http://${HOST}:${PORT} (sem broker, modo demonstração)`);
  }
}
