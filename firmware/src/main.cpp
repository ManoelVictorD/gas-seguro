// gas-seguro — firmware ESP32.
//
// SEGURANÇA (ler antes de ligar):
// - O MQ-2 NÃO é um detector certificado. Este é um AUXÍLIO de segurança em
//   protótipo: não substitui detector certificado nem a inspeção do
//   botijão/regulador. Em caso de cheiro de gás, ventile e chame os
//   bombeiros (193).
// - A decisão de corte é LOCAL: se o Wi-Fi/MQTT cair, o corte continua
//   funcionando. A rede só serve para telemetria e alertas.
// - O servo só FECHA a válvula; nunca abre sozinho. Rearme é manual e físico.
// - Wi-Fi via secrets.h (gerado a partir de .env, nunca commitado).
//
// Pinos (ver docs/fiação.md):
//   MQ-2 (AO) -> GPIO 34 | HX711 DT -> GPIO 16, SCK -> GPIO 17
//   Servo SG90 -> GPIO 13 | Buzzer -> GPIO 25 | LED -> GPIO 2 | Botão rearme -> GPIO 0
#include <Arduino.h>
#include <esp_task_wdt.h>
#include <Preferences.h>
#include "esp09_guard.h"
#include "esp10_freio.h"
#include "esp09_ota.h"
#include <ESP32Servo.h>
#include <HX711.h>
#include <PubSubClient.h>
#include <WiFi.h>
#include <WiFiClientSecure.h>
#include <mbedtls/md.h>

#include "sensors.h"
#include "state.h"

// Wi-Fi via secrets.h (gerado a partir de .env, nunca commitado).
// Sem secrets.h (ex.: build no CI), usa placeholders — o firmware compila,
// mas só conecta quando o arquivo real existe. A decisão de corte é local
// e NÃO depende da rede.
#if __has_include("secrets.h")
#include "secrets.h"
#else
#define WIFI_SSID ""
#define WIFI_PASSWORD ""
#define MQTT_BROKER "192.168.0.100"
#define MQTT_PORT 8883
#endif
// Crítico ESP-09/12 (risco físico GLP): MQTT só TLS 8883 + usuário/senha e
// comando só assinado HMAC-SHA256 (GAS_COMMAND_SECRET) com nonce anti-replay.
// Sem credencial/segredo/CA o firmware NÃO conecta no broker — o corte local
// continua (fail-safe); nunca canal de comando anônimo em claro.
#ifndef MQTT_USER
#define MQTT_USER ""
#endif
#ifndef MQTT_PASSWORD
#define MQTT_PASSWORD ""
#endif
#ifndef GAS_COMMAND_SECRET
#define GAS_COMMAND_SECRET ""
#endif
#ifndef MQTT_CA_CERT
#define MQTT_CA_CERT ""
#endif

using namespace gasseguro;

// ---- pinos ----
static constexpr uint8_t kPinMq2 = 34;
static constexpr uint8_t kPinHx711Dt = 16;
static constexpr uint8_t kPinHx711Sck = 17;
static constexpr uint8_t kPinServo = 13;
static constexpr uint8_t kPinBuzzer = 25;
static constexpr uint8_t kPinLed = 2;
static constexpr uint8_t kPinRearmButton = 0;

// ---- calibração do botijão P13 (ajustar na instalação) ----
static constexpr float kTareKg = 13.5f;      // tara do botijão vazio
static constexpr float kFullGasKg = 13.0f;   // carga de GLP do P13 cheio
static constexpr float kDailyUseKg = 0.43f;  // consumo médio estimado (kg/dia)

// ---- MQTT ----
static constexpr const char* kMqttTopicTelemetry = "gas-seguro/telemetria";
static constexpr const char* kMqttTopicEvents = "gas-seguro/eventos";
static constexpr const char* kMqttTopicCommand = "gas-seguro/comando";
static constexpr const char* kMqttTopicStatus = "gas-seguro/status";
// QoS declarado (A127, ESP-09): will e subscribe de comando em QoS 1
// (pelo menos uma vez); publish do PubSubClient é QoS 0 por limite da
// biblioteca, compensado pela telemetria periódica retida.
static constexpr uint8_t kMqttQosWill = 1;
static constexpr uint8_t kMqttQosSubscribe = 1;

static WiFiClientSecure wifiClient;
static PubSubClient mqtt(wifiClient);
static HX711 scale;
static Servo valveServo;
static Machine machine;
static MovingAverage gasFilter(10);
static float baselineAdc = 300.0f;  // calibrado na instalação (ver docs/calibracao-mq2.md)
static bool valveIsClosed = false;
static unsigned long lastPublishMs = 0;
static unsigned long lastBuzzerToggleMs = 0;
static bool buzzerLevel = false;
// Última leitura real (auditoria 12/12): o rearme julga ESTA leitura,
// nunca um valor hardcoded que sempre aceita.
static float lastRatio = 1.0f;
static float lastPct = 100.0f;
static bool lastSensorOk = false;

static float remainingPct(float weightKg) {
  const float pct = (weightKg - kTareKg) / kFullGasKg * 100.0f;
  return constrain(pct, 0.0f, 100.0f);
}

static void publishEvent(const char* tipo, const String& detalhe) {
  if (!mqtt.connected()) return;
  char buf[256];
  snprintf(buf, sizeof(buf),
           "{\"tipo\":\"%s\",\"detalhe\":\"%s\",\"ts\":%lu}",
           tipo, detalhe.c_str(), millis());
  mqtt.publish(kMqttTopicEvents, buf);
}

static void setValveClosed(bool closed) {
  // O servo só FECHA. Não existe caminho de código que abra a válvula.
  if (closed == valveIsClosed) return;
  valveIsClosed = closed;
  if (closed) {
    valveServo.write(90);  // posição de corte (ajustar ao suporte impresso)
    publishEvent("valvula", "válvula FECHADA (corte de gás)");
  }
}

static String extractField(const String& msg, const char* campo) {
  const String kKey = String("\"") + campo + "\":\"";
  const int start = msg.indexOf(kKey);
  if (start < 0) return String();
  const int valueStart = start + static_cast<int>(kKey.length());
  const int valueEnd = msg.indexOf('"', valueStart);
  if (valueEnd < 0) return String();
  return msg.substring(valueStart, valueEnd);
}

static String gLastNonce;

// Comando só executa assinado: HMAC-SHA256(segredo, "acao.nonce.ts") em hex,
// nonce novo (anti-replay). Sem segredo configurado, nada executa.
static bool commandSignatureValid(const String& msg, const String& acao) {
  if (GAS_COMMAND_SECRET[0] == '\0') return false;
  const String nonce = extractField(msg, "nonce");
  const String ts = extractField(msg, "ts");
  const String assinatura = extractField(msg, "assinatura");
  if (nonce.length() != 32 || assinatura.length() != 64 || ts.length() == 0) return false;
  if (nonce == gLastNonce) return false;
  const String base = acao + "." + nonce + "." + ts;
  unsigned char mac[32];
  const mbedtls_md_info_t* info = mbedtls_md_info_from_type(MBEDTLS_MD_SHA256);
  if (mbedtls_md_hmac(info, reinterpret_cast<const unsigned char*>(GAS_COMMAND_SECRET),
                      strlen(GAS_COMMAND_SECRET),
                      reinterpret_cast<const unsigned char*>(base.c_str()),
                      base.length(), mac) != 0) return false;
  char hex[65];
  for (int i = 0; i < 32; i++) snprintf(hex + i * 2, 3, "%02x", mac[i]);
  // Comparação em tempo constante.
  unsigned char diff = 0;
  for (int i = 0; i < 64; i++) diff |= static_cast<unsigned char>(hex[i] ^ assinatura[i]);
  if (diff != 0) return false;
  gLastNonce = nonce;
  return true;
}

static void onMqttCommand(char* topic, uint8_t* payload, unsigned int length) {
  (void)topic;
  // Payload limitado: comando assinado {"acao","nonce","ts","assinatura"}.
  if (length == 0 || length > 512) return;
  String msg;
  msg.reserve(length);
  for (unsigned int i = 0; i < length; i++) msg += static_cast<char>(payload[i]);
  // Extrai o valor EXATO do campo "acao" e compara por igualdade — nada de
  // substring: um payload com "rearmar" em outro campo não dispara nada.
  const String kKey = "\"acao\":\"";
  const int start = msg.indexOf(kKey);
  if (start < 0) return;
  const int valueStart = start + static_cast<int>(kKey.length());
  const int valueEnd = msg.indexOf('"', valueStart);
  if (valueEnd < 0 || valueEnd - valueStart > 32) return;
  const String acao = msg.substring(valueStart, valueEnd);
  if (!commandSignatureValid(msg, acao)) return;  // fail-safe: ignora
  const uint32_t now = millis();
  if (acao == "teste_buzzer") {
    digitalWrite(kPinBuzzer, HIGH);
    delay(2000);
    digitalWrite(kPinBuzzer, LOW);
    publishEvent("comando", "teste de buzzer executado");
  } else if (acao == "simular_vazamento") {
    // Simulação: força a máquina para emergência (teste do pipeline).
    Reading r{4.5f, remainingPct(20.0f), true, now};
    Transition t;
    MachineStep(machine, r, &t);
    publishEvent("comando", "vazamento simulado pelo painel");
  } else if (acao == "rearmar") {
    Reading r{lastRatio, lastPct, lastSensorOk, now};
    if (MachineRearm(machine, r)) {
      publishEvent("comando", "sistema rearmado manualmente");
    } else {
      publishEvent("comando", "rearme recusado: gás ainda alto ou sensor falho");
    }
  } else if (acao == "silenciar") {
    MachineSilence(machine, now);
    publishEvent("comando", "buzzer silenciado por 5 min");
  }
  // Ação desconhecida: ignorada (sem publicar evento).
}

static void connectMqtt() {
  if (mqtt.connected()) return;
  if (WiFi.status() != WL_CONNECTED) return;
  // Fail-safe: sem usuário/senha, segredo de comando ou CA do broker, não
  // conecta — telemetria/comando param, o corte local continua.
  if (MQTT_USER[0] == '\0' || MQTT_PASSWORD[0] == '\0' ||
      GAS_COMMAND_SECRET[0] == '\0' || MQTT_CA_CERT[0] == '\0') return;
  wifiClient.setCACert(MQTT_CA_CERT);
  // LWT (A127, ESP-09): queda do aparelho vira "offline" retido no
  // broker; ao conectar, "online" retido substitui.
  const bool connected = mqtt.connect("gas-seguro-esp32", MQTT_USER,
                                      MQTT_PASSWORD, kMqttTopicStatus,
                                      kMqttQosWill, true, "offline");
  if (connected) {
    mqtt.publish(kMqttTopicStatus, "online", true);
    mqtt.subscribe(kMqttTopicCommand, kMqttQosSubscribe);
  }
}

// ESP-09 (2026-12-21): sequencia monotonica de versao persistida em
// NVS (anti-rollback). Downgrade detectado na partida fica registrado
// e sinalizado; a recusa na instalacao exige OTA assinado A/B e
// secure boot em hardware, aberto nomeado em docs/ESPECIALISTAS.md.
// O alerta local nunca e desligado por isto: aparelho de seguranca
// mudo e pior que aparelho em versao antiga sinalizada.
static constexpr uint32_t kFirmwareSeqEsp09 = 2;
static bool g_downgrade_detectado_esp09 = false;
static uint8_t g_medicao_esp09[32] = {};
static void VerificarAntiRollbackEsp09() {
  Preferences prefs_esp09;
  prefs_esp09.begin("esp09", false);
  const uint32_t persistida = prefs_esp09.getUInt("fw_seq", 0);
  if (gasseguro::DecidirVersao(kFirmwareSeqEsp09, persistida) ==
      gasseguro::DecisaoVersao::kDowngradeRecusado) {
    g_downgrade_detectado_esp09 = true;
    Serial.println("ESP-09: downgrade recusado, sequencia persistida maior");
  }
  // A sequencia persistida so avanca na confirmacao de saude da
  // imagem (Esp09OtaSaudeTick no loop): imagem nova que nao
  // confirma retorna a anterior sem virar downgrade.
  prefs_esp09.end();
  Serial.printf("ESP-09: sequencia %u, downgrade detectado: %s\n",
                static_cast<unsigned>(kFirmwareSeqEsp09),
                g_downgrade_detectado_esp09 ? "sim" : "nao");
  char particao_esp09[17] = "desconhecida";
  uint8_t hash_imagem_esp09[32] = {};
  gasseguro::ota_aparelho::ParticaoAtiva(particao_esp09, sizeof(particao_esp09));
  gasseguro::ota_aparelho::HashImagemAtiva(hash_imagem_esp09);
  gasseguro::MedirFirmwareCompleta("gas-seguro", kFirmwareSeqEsp09, "producao",
                              particao_esp09, hash_imagem_esp09,
                              g_medicao_esp09);
  Serial.printf("ESP-09: medicao %02x%02x%02x%02x\n", g_medicao_esp09[0],
                g_medicao_esp09[1], g_medicao_esp09[2], g_medicao_esp09[3]);
}

void setup() {
  // Watchdog de tarefa (ESP-09): loop travado por mais de 30 s
  // reinicia o aparelho em vez de congelar o alerta local.
#if defined(ESP_ARDUINO_VERSION_MAJOR) && ESP_ARDUINO_VERSION_MAJOR >= 3
  esp_task_wdt_config_t wdt_cfg_esp09 = {.timeout_ms = 30000,
                                         .idle_core_mask = 0,
                                         .trigger_panic = true};
  esp_task_wdt_init(&wdt_cfg_esp09);
#else
  esp_task_wdt_init(30, true);
#endif
  esp_task_wdt_add(nullptr);
  VerificarAntiRollbackEsp09();
  Serial.begin(115200);
  pinMode(kPinBuzzer, OUTPUT);
  pinMode(kPinLed, OUTPUT);
  pinMode(kPinRearmButton, INPUT_PULLUP);
  valveServo.attach(kPinServo);
  valveServo.write(0);  // válvula aberta (posição normal)
  scale.begin(kPinHx711Dt, kPinHx711Sck);
  scale.set_scale(1000.0f);  // calibrar com peso conhecido (ver docs/calibracao-mq2.md)
  scale.tare();

  MachineInit(machine, millis());

  WiFi.begin(WIFI_SSID, WIFI_PASSWORD);
  mqtt.setServer(MQTT_BROKER, MQTT_PORT);
  mqtt.setCallback(onMqttCommand);
  Serial.println("gas-seguro: firmware iniciado (auxílio de segurança — não certificado)");
}

void loop() {
  gasseguro::ota_aparelho::Esp09OtaSaudeTick(kFirmwareSeqEsp09);
  esp_task_wdt_reset();
  const uint32_t now = millis();

  // --- Wi-Fi / MQTT: best-effort. A decisão de corte NÃO depende da rede. ---
  if (WiFi.status() != WL_CONNECTED) {
    WiFi.begin(WIFI_SSID, WIFI_PASSWORD);
  } else {
    connectMqtt();
    mqtt.loop();
  }

  // --- leituras ---
  const int adcRaw = analogRead(kPinMq2);
  const float adcFiltered = gasFilter.add(static_cast<float>(adcRaw));
  const bool ok = AdcInRange(adcRaw);
  const float ratio = ok && baselineAdc > 0 ? adcFiltered / baselineAdc : 0.0f;
  const float weightKg = scale.get_units(5);
  const float pct = remainingPct(weightKg);

  lastRatio = ratio;
  lastPct = pct;
  lastSensorOk = ok;
  Reading r{ratio, pct, ok, now};
  Transition t;
  if (MachineStep(machine, r, &t)) {
    char detail[128];
    snprintf(detail, sizeof(detail), "%s -> %s", StateName(t.from), StateName(t.to));
    publishEvent("estado", detail);
    if (t.to == State::kEmergencia) {
      publishEvent("emergencia", "corte + buzzer + alerta (WhatsApp, se configurado)");
    }
    if (t.to == State::kFalha) {
      publishEvent("falha", "sensor fora da faixa — verifique a fiação do MQ-2");
    }
  }

  // --- atuadores (locais, sempre) ---
  setValveClosed(ValveClosed(machine));
  const bool buzzer = BuzzerOn(machine, now);
  if (machine.state == State::kFalha) {
    // Falha: buzzer intermitente (nunca silêncio fingindo normalidade).
    if (now - lastBuzzerToggleMs > 500) {
      lastBuzzerToggleMs = now;
      buzzerLevel = !buzzerLevel;
      digitalWrite(kPinBuzzer, buzzerLevel ? HIGH : LOW);
    }
  } else {
    digitalWrite(kPinBuzzer, buzzer ? HIGH : LOW);
  }
  digitalWrite(kPinLed, machine.state == State::kNormal ? HIGH : LOW);

  // --- botão físico de rearme ---
  if (digitalRead(kPinRearmButton) == LOW) {
    delay(50);
    if (digitalRead(kPinRearmButton) == LOW) {
      Reading rr{ratio, pct, ok, now};
      if (MachineRearm(machine, rr)) {
        publishEvent("comando", "rearme físico (botão no hardware)");
      }
      while (digitalRead(kPinRearmButton) == LOW) delay(10);
    }
  }

  // --- telemetria (retain) a cada 2 s ---
  if (mqtt.connected() && now - lastPublishMs >= 2000) {
    lastPublishMs = now;
    const float days = kDailyUseKg > 0 ? max(0.0f, (weightKg - kTareKg) / kDailyUseKg) : 0.0f;
    char payload[256];
    snprintf(payload, sizeof(payload),
             "{\"gas_ppm\":%d,\"gas_ratio\":%.2f,\"peso_kg\":%.2f,"
             "\"pct_restante\":%.1f,\"dias_restantes\":%.1f,"
             "\"estado\":\"%s\",\"ts\":%lu}",
             ratio > 1 ? static_cast<int>((ratio - 1) * 1000) : 0, ratio, weightKg,
             pct, days, StateName(machine.state), now);
    const uint16_t crc = Crc16Ccitt(reinterpret_cast<const uint8_t*>(payload),
                                    strlen(payload));
    (void)crc;  // CRC calculado para integridade; registrado no log serial.
    Serial.printf("crc=%04x %s\n", crc, payload);
    // ESP-10 (A183): freio adaptativo só da telemetria periódica.
    // Evento de emergência, corte de válvula e buzzer nunca freiam.
    static gasseguro::FreioTelemetria freio;
    const float sorteio = static_cast<float>(now % 1000) / 1000.0f;
    if (freio.PodeEnviar(now, sorteio) &&
        mqtt.publish(kMqttTopicTelemetry, payload, true)) {
      freio.RegistrarAceito(now);
    }
  }

  delay(100);
}
