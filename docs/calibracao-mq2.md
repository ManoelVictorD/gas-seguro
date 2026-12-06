# gas-seguro — Guia de Calibração do MQ-2

> **Leia com honestidade:** o MQ-2 é um sensor semicondutor barato. Ele **NÃO mede ppm absoluto de GLP com precisão** — a resposta varia com temperatura, umidade, idade do sensor e gases cruzados (álcool, fumaça de cigarro, vapor de limpeza). Por isso o gas-seguro trabalha com **limiares relativos**: uma baseline de ar limpo + subida relativa. Qualquer número em "ppm" no painel é uma **estimativa educativa**, nunca uma medição certificada.

## 1. Pré-aquecimento
Ligue o sensor e aguarde **24 h de pré-aquecimento** na primeira vez (o datasheet do MQ-2 exige burn-in). Em uso normal, aguarde pelo menos **3 minutos** após ligar antes de calibrar.

## 2. Baseline em ar limpo
1. Ventile a cozinha (janelas abertas, sem gás, sem álcool, sem fumaça) por 10 minutos.
2. Rode a calibração: o firmware lê 20 amostras e calcula a média (o simulador faz o mesmo em `calibrateBaseline()`).
3. Amostras fora da faixa (ADC < 50 ou > 4000) ou instáveis (±20% da mediana) **rejeitam a calibração** — repita em ar limpo e verifique a fiação.
4. Anote a baseline (ex.: ~300 no ADC de 12 bits). Guarde-a na instalação.

## 3. Limiares relativos (razão leitura / baseline)
| Razão | Estado | O que acontece |
|---|---|---|
| < 1,5× | normal | Nada. |
| ≥ 1,5× | atenção | Aviso no painel. |
| ≥ 2,5× por 30 s | alerta | Buzzer + evento + WhatsApp (se habilitado). |
| ≥ 4,0× ou subida ≥ 0,5×/s | emergência | **Corta a válvula** + buzzer + alerta. Travada até rearme manual. |

A descida usa histerese de 20% (ex.: o alerta só desce quando a razão cai abaixo de 2,0×).

## 4. Teste com álcool isopropílico (sem hardware de gás)
Sopre vapor de álcool isopropílico perto do sensor (longe de chama): a razão deve subir e o sistema deve ir para `alerta`/`emergencia`. **Nunca teste com gás de verdade vazando de propósito.**

## 5. Recalibração
Recalibre quando: trocar o sensor, mudar o sensor de lugar, trocar de estação (temperatura/umidade mudam a baseline) ou a cada 6 meses. Se a baseline derivar muito (> 30%), troque o sensor.

## 6. Limites conhecidos
- Não distingue GLP de álcool, fumaça ou vapor de limpeza — por isso o alerta é "vazamento **suspeito**" e a emergência exige subida rápida ou nível crítico.
- Não detecta vazamento lento e pequeno abaixo de 1,5× — para isso, use um detector certificado.
- A % de gás e os dias restantes vêm do **peso** (célula de carga), não do MQ-2 — essa parte é confiável dentro da precisão da balança.
