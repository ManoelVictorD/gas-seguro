# gas-seguro — Fiação

> **Segurança:** desligue a energia antes de mexer na fiação. O MQ-2 esquenta durante o uso (é normal — é o aquecedor interno). Nunca instale o sensor dentro do botijão ou em contato com o gás líquido.

## Diagrama (texto)

```
                    ESP32 DevKit (3V3 / GND)
                          │
        ┌─────────────────┼─────────────────┐
        │                 │                 │
   MQ-2 (AO)         HX711 (DT/SCK)    Servo SG90
   GPIO 34           DT→16, SCK→17     sinal→GPIO 13
   VCC→5V            VCC→3V3           VCC→5V (fonte externa*)
   GND→GND           GND→GND           GND→GND comum
        │                 │
   Célula de carga ──► HX711 (E+/E-/A+/A-)
        │
   Buzzer (+) → GPIO 25 (com resistor 220 Ω)
   LED → GPIO 2 (com resistor 330 Ω)
   Botão rearme → GPIO 0 (para GND, INPUT_PULLUP)

* O servo deve ter fonte 5V própria (ou o ESP32 reinicia ao acionar).
  Ligue os GNDs em comum.
```

## Tabela de pinos

| Componente | Pino ESP32 | Observação |
|---|---|---|
| MQ-2 AO (analógico) | GPIO 34 | ADC1, 12 bits (0–4095) |
| MQ-2 VCC | 5V | O sensor precisa de 5V |
| HX711 DT | GPIO 16 | |
| HX711 SCK | GPIO 17 | |
| HX711 VCC | 3V3 | |
| Célula de carga | HX711 E+/E-/A+/A- | 5 kg; ver polaridade no datasheet do módulo |
| Servo SG90 sinal | GPIO 13 | Fonte 5V externa, GND comum |
| Buzzer ativo | GPIO 25 | Resistor 220 Ω em série |
| LED de status | GPIO 2 | Resistor 330 Ω em série |
| Botão rearme | GPIO 0 | Para GND; `INPUT_PULLUP` |

## Célula de carga sob o botijão

Coloque a célula entre uma base rígida e o botijão (o botijão P13 pesa ~26,5 kg cheio — use uma célula de 5 kg **com alavanca** ou uma célula de 50 kg; a de 5 kg direta **não suporta** o peso total). Opções:
- **Recomendado:** célula de 50 kg (mesmo módulo HX711) sob o botijão.
- **Alternativa:** célula de 5 kg com suporte em alavanca 1:6 (ver `hardware/valve-mount.scad` para o suporte da válvula; o suporte de pesagem segue o mesmo princípio e precisa de calibração com peso conhecido).

Ajuste `kTareKg`/`kFullGasKg` no firmware após pesar o seu botijão vazio e cheio.

## Suporte da válvula (3D)

`hardware/valve-mount.scad` — fonte OpenSCAD paramétrica do suporte que acopla o servo SG90 ao registro do botijão. Imprima em PETG (resiste melhor ao calor da cozinha que o PLA). **Nunca force o registro**: se o servo não girar livre, revise o encaixe antes de ligar.
