// gas-seguro — testes nativos PlatformIO (rodam sem hardware).
// Mesma lógica da suíte TypeScript em simulator/src/*.test.ts.
#include <unity.h>

#include "../src/sensors.h"
#include "../src/state.h"

using namespace gasseguro;

static Reading reading(float ratio, float pct, bool ok, uint32_t now) {
  return Reading{ratio, pct, ok, now};
}

void setUp() {}
void tearDown() {}

void test_starts_normal_and_stays_normal() {
  Machine m;
  MachineInit(m, 0);
  Transition t;
  TEST_ASSERT_FALSE(MachineStep(m, reading(1.0f, 80, true, 1000), &t));
  TEST_ASSERT_EQUAL(static_cast<int>(State::kNormal), static_cast<int>(m.state));
}

void test_moderate_gas_goes_to_atencao() {
  Machine m;
  MachineInit(m, 0);
  Transition t;
  TEST_ASSERT_TRUE(MachineStep(m, reading(1.8f, 80, true, 1000), &t));
  TEST_ASSERT_EQUAL(static_cast<int>(State::kAtencao), static_cast<int>(m.state));
}

void test_low_weight_goes_to_atencao() {
  Machine m;
  MachineInit(m, 0);
  Transition t;
  TEST_ASSERT_TRUE(MachineStep(m, reading(1.0f, 10, true, 1000), &t));
  TEST_ASSERT_EQUAL(static_cast<int>(State::kAtencao), static_cast<int>(m.state));
}

void test_sustained_high_gas_goes_to_alerta() {
  Machine m;
  MachineInit(m, 0);
  Transition t;
  MachineStep(m, reading(3.0f, 80, true, 1000), &t);
  TEST_ASSERT_EQUAL(static_cast<int>(State::kAtencao), static_cast<int>(m.state));
  // 20 s depois: ainda não são 30 s.
  TEST_ASSERT_FALSE(MachineStep(m, reading(3.0f, 80, true, 20000), &t));
  TEST_ASSERT_TRUE(MachineStep(m, reading(3.0f, 80, true, 31000), &t));
  TEST_ASSERT_EQUAL(static_cast<int>(State::kAlerta), static_cast<int>(m.state));
}

void test_critical_gas_goes_to_emergencia_immediately() {
  Machine m;
  MachineInit(m, 0);
  Transition t;
  TEST_ASSERT_TRUE(MachineStep(m, reading(4.5f, 80, true, 1000), &t));
  TEST_ASSERT_EQUAL(static_cast<int>(State::kEmergencia), static_cast<int>(m.state));
  TEST_ASSERT_TRUE(ValveClosed(m));
}

void test_rapid_rise_goes_to_emergencia() {
  Machine m;
  MachineInit(m, 0);
  Transition t;
  MachineStep(m, reading(1.0f, 80, true, 0), &t);
  TEST_ASSERT_TRUE(MachineStep(m, reading(3.0f, 80, true, 1000), &t));
  TEST_ASSERT_EQUAL(static_cast<int>(State::kEmergencia), static_cast<int>(m.state));
}

void test_emergencia_is_latched_until_manual_rearm() {
  Machine m;
  MachineInit(m, 0);
  Transition t;
  MachineStep(m, reading(5.0f, 80, true, 1000), &t);
  TEST_ASSERT_FALSE(MachineStep(m, reading(1.0f, 80, true, 2000), &t));
  TEST_ASSERT_EQUAL(static_cast<int>(State::kEmergencia), static_cast<int>(m.state));
  TEST_ASSERT_FALSE(MachineRearm(m, reading(3.0f, 80, true, 3000)));  // gás alto
  TEST_ASSERT_TRUE(MachineRearm(m, reading(1.0f, 80, true, 4000)));
  TEST_ASSERT_EQUAL(static_cast<int>(State::kNormal), static_cast<int>(m.state));
  TEST_ASSERT_FALSE(ValveClosed(m));
}

void test_hysteresis_alerta_only_drops_below_2_0() {
  Machine m;
  MachineInit(m, 0);
  Transition t;
  MachineStep(m, reading(3.0f, 80, true, 1000), &t);
  MachineStep(m, reading(3.0f, 80, true, 31000), &t);
  TEST_ASSERT_EQUAL(static_cast<int>(State::kAlerta), static_cast<int>(m.state));
  TEST_ASSERT_FALSE(MachineStep(m, reading(2.2f, 80, true, 32000), &t));
  TEST_ASSERT_TRUE(MachineStep(m, reading(1.9f, 80, true, 33000), &t));
  TEST_ASSERT_EQUAL(static_cast<int>(State::kAtencao), static_cast<int>(m.state));
}

void test_sensor_fault_goes_to_falha_and_recovers() {
  Machine m;
  MachineInit(m, 0);
  Transition t;
  MachineStep(m, reading(3.0f, 80, true, 1000), &t);
  TEST_ASSERT_TRUE(MachineStep(m, reading(0.0f, 80, false, 2000), &t));
  TEST_ASSERT_EQUAL(static_cast<int>(State::kFalha), static_cast<int>(m.state));
  TEST_ASSERT_TRUE(BuzzerOn(m, 2000));
  TEST_ASSERT_TRUE(MachineStep(m, reading(1.0f, 80, true, 3000), &t));
  TEST_ASSERT_EQUAL(static_cast<int>(State::kNormal), static_cast<int>(m.state));
}

void test_moving_average_smooths_a_spike() {
  MovingAverage avg(3);
  TEST_ASSERT_FLOAT_WITHIN(0.01, 10.0f, avg.add(10));
  TEST_ASSERT_FLOAT_WITHIN(0.01, 10.0f, avg.add(10));
  TEST_ASSERT_FLOAT_WITHIN(0.01, 40.0f, avg.add(100));  // (10+10+100)/3
  TEST_ASSERT_FLOAT_WITHIN(0.01, 40.0f, avg.add(10));   // (10+100+10)/3
  TEST_ASSERT_FLOAT_WITHIN(0.01, 40.0f, avg.add(10));   // (100+10+10)/3
}

void test_crc16_ccitt_known_vector() {
  // Vetor conhecido: CRC-16/CCITT-FALSE de "123456789" = 0x29B1.
  const uint8_t data[] = {'1', '2', '3', '4', '5', '6', '7', '8', '9'};
  TEST_ASSERT_EQUAL_HEX16(0x29B1, Crc16Ccitt(data, sizeof(data)));
}

void test_crc_detects_a_changed_payload() {
  const uint8_t a[] = {'g', 'a', 's', '-', '1'};
  const uint8_t b[] = {'g', 'a', 's', '-', '2'};
  TEST_ASSERT_NOT_EQUAL(Crc16Ccitt(a, sizeof(a)), Crc16Ccitt(b, sizeof(b)));
}

void test_adc_range() {
  TEST_ASSERT_TRUE(AdcInRange(300));
  TEST_ASSERT_FALSE(AdcInRange(0));
  TEST_ASSERT_FALSE(AdcInRange(4095));
}

int main() {
  UNITY_BEGIN();
  RUN_TEST(test_starts_normal_and_stays_normal);
  RUN_TEST(test_moderate_gas_goes_to_atencao);
  RUN_TEST(test_low_weight_goes_to_atencao);
  RUN_TEST(test_sustained_high_gas_goes_to_alerta);
  RUN_TEST(test_critical_gas_goes_to_emergencia_immediately);
  RUN_TEST(test_rapid_rise_goes_to_emergencia);
  RUN_TEST(test_emergencia_is_latched_until_manual_rearm);
  RUN_TEST(test_hysteresis_alerta_only_drops_below_2_0);
  RUN_TEST(test_sensor_fault_goes_to_falha_and_recovers);
  RUN_TEST(test_moving_average_smooths_a_spike);
  RUN_TEST(test_crc16_ccitt_known_vector);
  RUN_TEST(test_crc_detects_a_changed_payload);
  RUN_TEST(test_adc_range);
  UNITY_END();
}
