// gas-seguro — filtros e utilidades do firmware (puros, testáveis).
#pragma once

#include <cstddef>
#include <cstdint>

namespace gasseguro {

// Média móvel simples sobre um buffer circular (suaviza o MQ-2 ruidoso).
class MovingAverage {
 public:
  explicit MovingAverage(size_t window);
  // Adiciona uma amostra e devolve a média da janela.
  float add(float sample);
  float value() const { return sum_ / static_cast<float>(count_); }
  void reset();

 private:
  size_t window_;
  float* buf_;
  size_t idx_ = 0;
  size_t count_ = 0;
  float sum_ = 0.0f;
};

// CRC-16/CCITT (poly 0x1021, init 0xFFFF) — integridade do payload MQTT.
uint16_t Crc16Ccitt(const uint8_t* data, size_t len);

// Faixa física plausível do MQ-2 no ADC de 12 bits do ESP32.
// Fora dela = sensor falhou (fail-safe -> estado "falha").
inline bool AdcInRange(int adc) { return adc >= 50 && adc <= 4000; }

}  // namespace gasseguro
