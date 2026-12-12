// gas-seguro — implementação da máquina de estados (port da versão TS).
#include <cmath>

#include "state.h"

namespace gasseguro {

bool MachineStep(Machine& m, const Reading& r, Transition* out) {
  const State prev = m.state;
  State next = m.state;

  if (!r.sensorOk || !std::isfinite(r.gasRatio) || r.gasRatio < 0 ||
      !std::isfinite(r.weightPct) || r.weightPct < 0 || r.weightPct > 100) {
    // Fail-safe: sensor fora da faixa -> falha imediata. Vale também para
    // leitura fora do contrato (NaN etc.): um NaN envenenava `lastRatio`.
    // Achado do teste adversário (A21, 2026-12-07).
    next = State::kFalha;
  } else if (m.state == State::kFalha) {
    // Sensor voltou: reavalia a leitura ATUAL no mesmo passo (auditoria
    // 12/12: "normal" com gás crítico abria a válvula por um ciclo).
    m.aboveAlertSinceMs = 0;
    if (r.gasRatio >= Thresholds::kEmergenciaRatio) {
      next = State::kEmergencia;
    } else if (r.gasRatio >= Thresholds::kAlertaRatio) {
      next = State::kAtencao;
      m.aboveAlertSinceMs = r.nowMs;
    } else if (r.gasRatio >= Thresholds::kAtencaoRatio ||
               r.weightPct < Thresholds::kPesoAtencaoPct) {
      next = State::kAtencao;
    } else {
      next = State::kNormal;
    }
  } else if (m.state == State::kEmergencia) {
    // Travada: só sai por MachineRearm().
    next = State::kEmergencia;
  } else {
    // Subida rápida: emergência imediata (exige leitura anterior e um
    // intervalo válido: se o relógio voltar para trás, o dt não pode
    // virar 0,001 s e inventar uma subida de milhares por segundo).
    // Achado do teste adversário (A21, 2026-12-07).
    const uint32_t dtMs = r.nowMs >= m.lastRatioMs ? r.nowMs - m.lastRatioMs : 0;
    const float dtS = dtMs / 1000.0f;
    const float risePerSecond = dtMs > 0 ? (r.gasRatio - m.lastRatio) / dtS : 0.0f;
    const bool rapidRise = m.hasPrevRatio && dtMs > 0 &&
                           risePerSecond >= Thresholds::kRapidRisePerSecond &&
                           r.gasRatio >= Thresholds::kAlertaRatio;

    if (r.gasRatio >= Thresholds::kEmergenciaRatio || rapidRise) {
      next = State::kEmergencia;
    } else if (r.gasRatio >= Thresholds::kAlertaRatio) {
      if (m.aboveAlertSinceMs == 0) {
        m.aboveAlertSinceMs = r.nowMs;
      }
      const uint32_t sustained = r.nowMs - m.aboveAlertSinceMs;
      if (sustained >= Thresholds::kAlertaSustainMs) {
        next = State::kAlerta;
      } else {
        next = m.state == State::kNormal ? State::kAtencao : m.state;
      }
    } else {
      m.aboveAlertSinceMs = 0;
      const float downAlert = Thresholds::kAlertaRatio * Thresholds::kHysteresisFactor;
      const float downAtencao =
          Thresholds::kAtencaoRatio * Thresholds::kHysteresisFactor;
      const bool lowGas = r.weightPct < Thresholds::kPesoAtencaoPct;

      if (m.state == State::kAlerta) {
        next = r.gasRatio < downAlert ? State::kAtencao : State::kAlerta;
      } else if (r.gasRatio >= Thresholds::kAtencaoRatio || lowGas) {
        next = State::kAtencao;
      } else if (r.gasRatio < downAtencao && !lowGas) {
        next = State::kNormal;
      } else {
        next = m.state;
      }
    }
  }

  if (r.sensorOk && std::isfinite(r.gasRatio) && r.gasRatio >= 0) {
    m.lastRatio = r.gasRatio;
    m.lastRatioMs = r.nowMs;
    m.hasPrevRatio = true;
  }

  if (next != prev) {
    m.state = next;
    m.sinceMs = r.nowMs;
    // Não zerar aboveAlertSinceMs aqui: o temporizador de sustentação só
    // é limpo quando a razão cai abaixo do limiar ou no rearme.
    if (out != nullptr) {
      out->from = prev;
      out->to = next;
    }
    return true;
  }
  return false;
}

bool MachineRearm(Machine& m, const Reading& r) {
  if (m.state != State::kEmergencia && m.state != State::kAlerta) return false;
  if (!r.sensorOk) return false;
  // Razão inválida (NaN etc.) nunca autoriza o rearme. Achado do teste
  // adversário (A21, 2026-12-07).
  if (!std::isfinite(r.gasRatio) || r.gasRatio < 0) return false;
  if (r.gasRatio >= Thresholds::kAlertaRatio) return false;
  m.state = r.gasRatio >= Thresholds::kAtencaoRatio ? State::kAtencao : State::kNormal;
  m.sinceMs = r.nowMs;
  m.aboveAlertSinceMs = 0;
  return true;
}

const char* StateName(State s) {
  switch (s) {
    case State::kNormal: return "normal";
    case State::kAtencao: return "atencao";
    case State::kAlerta: return "alerta";
    case State::kEmergencia: return "emergencia";
    case State::kFalha: return "falha";
  }
  return "desconhecido";
}

}  // namespace gasseguro
