#pragma once
#include <cstdint>

// Freio da telemetria periódica MQTT; emergência nunca freia.
// Limitação adaptativa no cliente (ESP-10, A183): conta tentados e
// aceitos na janela declarada e recusa localmente, sem rede, a
// fração que passa de 2 vezes os aceitos. Lógica pura, espelhada no
// simulador e testada la; aqui só o freio, sem Arduino.
namespace gasseguro {

class FreioTelemetria {
 public:
  static constexpr uint32_t kJanelaMs = 5UL * 60UL * 1000UL;
  static constexpr uint32_t kFator = 2;

  bool PodeEnviar(uint32_t agora_ms, float sorteio) {
    Rolar(agora_ms);
    const int32_t excedente = static_cast<int32_t>(tentados_) -
        static_cast<int32_t>(kFator * aceitos_);
    if (excedente > 0) {
      const float p = static_cast<float>(excedente) /
          static_cast<float>(tentados_ + 1);
      if (sorteio < p) return false;
    }
    tentados_ += 1;
    return true;
  }

  void RegistrarAceito(uint32_t agora_ms) {
    Rolar(agora_ms);
    aceitos_ += 1;
  }

 private:
  void Rolar(uint32_t agora_ms) {
    if (inicio_ms_ == 0 || agora_ms - inicio_ms_ >= kJanelaMs) {
      inicio_ms_ = agora_ms == 0 ? 1 : agora_ms;
      tentados_ = 0;
      aceitos_ = 0;
    }
  }
  uint32_t inicio_ms_ = 0;
  uint32_t tentados_ = 0;
  uint32_t aceitos_ = 0;
};

}  // namespace gasseguro
