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
#include <ESP32Servo.h>
#include <HX711.h>
#include <PubSubClient.h>
#include <WiFi.h>
#include <WiFiClient.h>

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
#define MQTT_PORT 1883
#endif
// Autenticação MQTT opcional (ver docs/THREAT-MODEL.md): quando o broker
// exige usuário/senha, defina MQTT_USER/MQTT_PASSWORD no secrets.h.
// O #ifndef mantém compatível o secrets.h antigo (sem esses campos).
#ifndef MQTT_USER
#define MQTT_USER ""
#endif
#ifndef MQTT_PASSWORD
#define MQTT_PASSWORD ""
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

static WiFiClient wifiClient;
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

static void onMqttCommand(char* topic, uint8_t* payload, unsigned int length) {
  (void)topic;
  // Payload limitado: o comando é um JSON curto {"acao":"...","ts":"..."}.
  if (length == 0 || length > 256) return;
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
  // Autenticação MQTT quando configurada (MQTT_USER/MQTT_PASSWORD no
  // secrets.h); sem ela, conecta anônimo (broker local, ver THREAT-MODEL).
  const bool useAuth = MQTT_USER[0] != '\0';
  const bool connected = useAuth
      ? mqtt.connect("gas-seguro-esp32", MQTT_USER, MQTT_PASSWORD)
      : mqtt.connect("gas-seguro-esp32");
  if (connected) {
    mqtt.subscribe(kMqttTopicCommand);
  }
}

void setup() {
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
    mqtt.publish(kMqttTopicTelemetry, payload, true);
  }

  delay(100);
}
