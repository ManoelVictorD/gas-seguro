// gas-seguro — filtros e utilidades do firmware.
#include "sensors.h"

namespace gasseguro {

MovingAverage::MovingAverage(size_t window) : window_(window > 0 ? window : 1) {
  buf_ = new float[window_];
  for (size_t i = 0; i < window_; i++) buf_[i] = 0.0f;
}

float MovingAverage::add(float sample) {
  if (count_ < window_) {
    count_++;
  } else {
    sum_ -= buf_[idx_];
  }
  buf_[idx_] = sample;
  sum_ += sample;
  idx_ = (idx_ + 1) % window_;
  return value();
}

void MovingAverage::reset() {
  for (size_t i = 0; i < window_; i++) buf_[i] = 0.0f;
  idx_ = 0;
  count_ = 0;
  sum_ = 0.0f;
}

uint16_t Crc16Ccitt(const uint8_t* data, size_t len) {
  uint16_t crc = 0xFFFF;
  for (size_t i = 0; i < len; i++) {
    crc ^= static_cast<uint16_t>(data[i]) << 8;
    for (uint8_t bit = 0; bit < 8; bit++) {
      crc = (crc & 0x8000) ? static_cast<uint16_t>((crc << 1) ^ 0x1021)
                           : static_cast<uint16_t>(crc << 1);
    }
  }
  return crc;
}

}  // namespace gasseguro
