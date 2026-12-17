/**
 * gas-seguro — CLI do simulador.
 *
 * Uso:
 *   npm run sim                        # cenário normal, sem broker (modo seco)
 *   npm run sim -- --scenario leak     # vazamento progressivo
 *   npm run sim -- --scenario low-gas  # botijão acabando
 *   npm run sim -- --scenario sensor-fault
 *   MQTT_BROKER=mqtts://localhost:8883 MQTT_USER=.. MQTT_PASSWORD=.. GAS_COMMAND_SECRET=.. npm run sim -- --scenario leak
 *
 * Sem MQTT_BROKER, a telemetria sai no stdout (demonstração sem nada).
 * Com broker, publica em gas-seguro/telemetria (retain) e escuta
 * gas-seguro/comando — o painel não sabe a diferença para o ESP32 real.
 */
import mqtt from "mqtt";
import { Simulator, TOPICS, type CommandAction, type Scenario } from "./simulator";
import { validarBrokerSeguro, verificarComando } from "./commandAuth";

const args = process.argv.slice(2);
function arg(name: string, fallback: string): string {
  const i = args.indexOf(name);
  return i >= 0 && args[i + 1] ? args[i + 1] : fallback;
}

const scenario = (arg("--scenario", "normal") as Scenario) || "normal";
const broker = process.env.MQTT_BROKER ?? "";
// TLS 8883 + autenticação obrigatórios (crítico ESP-09/12); comando só
// assinado com GAS_COMMAND_SECRET — sem segredo, comando é ignorado.
const mqttUser = process.env.MQTT_USER ?? "";
const mqttPassword = process.env.MQTT_PASSWORD ?? "";
const commandSecret = process.env.GAS_COMMAND_SECRET ?? "";
const VALID_COMMANDS: ReadonlySet<string> = new Set([
  "teste_buzzer",
  "simular_vazamento",
  "rearmar",
  "silenciar",
]);

const sim = new Simulator({
  scenario,
  publish: (topic, payload) => {
    if (client) {
      client.publish(topic, payload, { retain: topic === TOPICS.telemetry });
    } else {
      console.log(`[${topic}] ${payload}`);
    }
  },
});

let client: mqtt.MqttClient | null = null;
if (broker) {
  validarBrokerSeguro(broker, { user: mqttUser, password: mqttPassword, insecureLocal: process.env.GAS_MQTT_INSECURE_LOCAL === "1" });
  client = mqtt.connect(broker, { username: mqttUser, password: mqttPassword, rejectUnauthorized: true });
  client.on("connect", () => {
    console.log(`gas-seguro: simulador conectado ao broker ${broker} (cenário ${scenario})`);
    client!.subscribe(TOPICS.command);
  });
  client.on("message", (_topic, message) => {
    try {
      const parsed = JSON.parse(message.toString()) as { acao?: unknown };
      // Só comandos conhecidos chegam ao simulador (allowlist exata — nada
      // de substring: um payload com "rearmar" em outro campo não dispara).
      if (typeof parsed.acao !== "string" || !VALID_COMMANDS.has(parsed.acao)) {
        console.log("comando inválido ignorado (ação desconhecida)");
        return;
      }
      if (!verificarComando(parsed as never, commandSecret)) {
        console.log("comando recusado: assinatura ausente/inválida/expirada/repetida (fail-safe)");
        return;
      }
      console.log(`comando recebido: ${parsed.acao} → ${sim.handleCommand(parsed.acao as CommandAction)}`);
    } catch {
      console.log("comando inválido ignorado (JSON malformado)");
    }
  });
  client.on("error", (err) => console.error("MQTT:", err.message));
} else {
  console.log(
    `gas-seguro: simulador em modo seco (sem broker; cenário ${scenario}). ` +
      `Defina MQTT_BROKER=mqtts://localhost:8883 (+auth/segredo) para publicar de verdade.`,
  );
}

sim.start();
process.on("SIGINT", () => {
  sim.stop();
  client?.end();
  process.exit(0);
});
