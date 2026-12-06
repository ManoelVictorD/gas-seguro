// gas-seguro — máquina de estados (firmware).
// Mesma lógica da versão TypeScript em simulator/src/stateMachine.ts.
// Pura e sem dependência de hardware: testável com `pio test -e native`.
//
// Regras de segurança:
// - Limiares RELATIVOS (razão sobre a baseline calibrada), nunca ppm absoluto.
// - `emergencia` é travada: só sai com rearm() manual e gás abaixo do limiar.
// - Sensor fora da faixa -> `falha` imediata. Nunca fingir "normal".
// - Histerese: a descida exige cair 20% abaixo do limiar de subida.
#pragma once

#include <cstdint>

namespace gasseguro {

enum class State : uint8_t {
  kNormal = 0,
  kAtencao = 1,
  kAlerta = 2,
  kEmergencia = 3,
  kFalha = 4,
};

struct Thresholds {
  static constexpr float kAtencaoRatio = 1.5f;
  static constexpr float kAlertaRatio = 2.5f;
  static constexpr float kEmergenciaRatio = 4.0f;
  static constexpr uint32_t kAlertaSustainMs = 30000;
  static constexpr float kPesoAtencaoPct = 15.0f;
  static constexpr float kHysteresisFactor = 0.8f;
  static constexpr float kRapidRisePerSecond = 0.5f;
};

struct Reading {
  float gasRatio;    // leitura / baseline (>= 0)
  float weightPct;   // % de GLP restante (0-100)
  bool sensorOk;     // false quando a leitura está fora da faixa física
  uint32_t nowMs;    // millis()
};

struct Machine {
  State state = State::kNormal;
  uint32_t sinceMs = 0;
  // Quando a razão passou de kAlertaRatio (0 = não está acima).
  uint32_t aboveAlertSinceMs = 0;
  float lastRatio = 1.0f;
  uint32_t lastRatioMs = 0;
  bool hasPrevRatio = false;
  uint32_t silencedUntilMs = 0;
};

struct Transition {
  State from;
  State to;
};

inline void MachineInit(Machine& m, uint32_t nowMs) {
  m.state = State::kNormal;
  m.sinceMs = nowMs;
  m.aboveAlertSinceMs = 0;
  m.lastRatio = 1.0f;
  m.lastRatioMs = nowMs;
  m.hasPrevRatio = false;
  m.silencedUntilMs = 0;
}

// Avança a máquina com uma leitura. Retorna true quando houve transição.
bool MachineStep(Machine& m, const Reading& r, Transition* out);

// Rearme manual. Só aceito com gás abaixo do limiar de alerta e sensor ok.
// Nunca reabre a válvula: o servo só fecha; o rearme é manual e físico.
bool MachineRearm(Machine& m, const Reading& r);

inline bool MachineSilenced(const Machine& m, uint32_t nowMs) {
  return nowMs < m.silencedUntilMs;
}

inline void MachineSilence(Machine& m, uint32_t nowMs, uint32_t durationMs = 300000) {
  m.silencedUntilMs = nowMs + durationMs;
}

// O buzzer deve tocar neste estado (respeitando o silêncio temporário).
inline bool BuzzerOn(const Machine& m, uint32_t nowMs) {
  if (MachineSilenced(m, nowMs)) return false;
  return m.state == State::kAlerta || m.state == State::kEmergencia ||
         m.state == State::kFalha;
}

// A válvula deve estar FECHADA (servo acionado) neste estado.
inline bool ValveClosed(const Machine& m) {
  return m.state == State::kEmergencia;
}

const char* StateName(State s);

}  // namespace gasseguro
