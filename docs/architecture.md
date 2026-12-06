# gas-seguro — Arquitetura

Método em 4 passos (system-design-primer): contexto → containers → componentes → decisões.

> **Ressalva:** o MQ-2 **NÃO é um dispositivo de segurança certificado**. Este projeto é um auxílio de segurança em protótipo. Em caso de cheiro de gás, ventile e chame os bombeiros (193).

## 1. Contexto

| Quem | O quê |
|---|---|
| Morador | Quer saber se há vazamento antes do cheiro e quanto gás resta no botijão. |
| ESP32 + sensores | Lê gás (MQ-2) e peso (célula de carga + HX711); corta a válvula em emergência. |
| Painel web | Mostra estado, gráficos, eventos; envia comandos. |
| WhatsApp (opcional) | Recebe alerta em emergência. |
| Bombeiros (193) | Fora do sistema — o aviso no README/painel aponta para eles. |

## 2. Containers

```
┌──────────────┐   MQTT (1883)   ┌──────────────┐
│ ESP32        │ ───────────────► │ Mosquitto    │
│ (firmware C++)│ ◄─── comando ─── │ (Docker)     │
└──────┬───────┘                  └──────┬───────┘
       │ local: servo/buzzer/LED         │ telemetria/eventos
       │ (decisão NÃO depende da rede)   ▼
       │                          ┌──────────────┐
       │                          │ Painel       │
       │                          │ Fastify+React│
       │                          └──────┬───────┘
       │                                 │ opcional
       │                                 ▼
       │                          ┌──────────────┐
       │                          │ WhatsApp     │
       │                          │ Baileys 6.7.24│
       │                          └──────────────┘
┌──────────────┐
│ Simulador TS │ ── mesmos tópicos/formatos ──► (substitui o ESP32)
└──────────────┘
```

## 3. Componentes

### Firmware (`firmware/src/`)
- `main.cpp` — loop: leitura → filtro → máquina de estados → atuadores → MQTT.
- `state.h/.cpp` — máquina de estados pura (port da versão TS; testada nativamente).
- `sensors.h/.cpp` — média móvel + CRC-16/CCITT do payload.
- `secrets.h` — Wi-Fi/broker (gerado de `.env`, nunca commitado).

### Simulador (`simulator/src/`)
- `stateMachine.ts` — a máquina de estados canônica (fonte da verdade).
- `gasMath.ts` — peso → % e dias; média móvel.
- `calibration.ts` — baseline do MQ-2 (limiares relativos).
- `simulator.ts` — sensores virtuais + cenários + publicação MQTT.
- `cli.ts` — `npm run sim -- --scenario leak|normal|low-gas|sensor-fault`.

### Painel (`panel/`)
- `server/server.mjs` — Fastify: assina telemetria/eventos, API REST, serve o React.
- `server/whatsapp.mjs` — alerta opcional via Baileys (só com `WHATSAPP_ENABLED=true`).
- `src/App.tsx` — estado, gráficos (sparkline SVG), eventos, comandos, aviso 193.

### Contratos (MQTT, prefixo `gas-seguro/`)
- `gas-seguro/telemetria` (retain): `{gas_ppm, gas_ratio, peso_kg, pct_restante, dias_restantes, estado, ts}`.
- `gas-seguro/eventos`: `{tipo, detalhe, ts}` — append-only no painel (`panel/data/events.json`).
- `gas-seguro/comando`: `{acao: "teste_buzzer"|"simular_vazamento"|"rearmar"|"silenciar"}`.

## 4. Decisões (ADRs)

| # | Decisão | Por quê |
|---|---|---|
| 1 | Limiares relativos do MQ-2, nunca ppm absoluto | O MQ-2 não mede ppm com precisão (temperatura, umidade, gases cruzados). Baseline + subida relativa é honesto e funciona. |
| 2 | Decisão de corte local, rede só para telemetria | Wi-Fi/MQTT caindo não pode impedir o corte. Fail-safe por desenho. |
| 3 | Servo só fecha; rearme manual e físico | Nenhum caminho de código reabre a válvula sozinho. |
| 4 | Emergência travada até rearme manual | Evita oscilar entre cortar e liberar com o gás ainda alto. |
| 5 | Histerese de 20% na descida | Evita flapping (liga/desliga) com a leitura oscilando no limiar. |
| 6 | Simulador publica nos mesmos tópicos/formatos | O painel não distingue simulador de hardware — demonstração sem ESP32. |
| 7 | MQTT local (Mosquitto), sem nuvem | Custo zero, sem conta, sem dado pessoal saindo de casa. |
| 8 | Baileys 6.7.24 pinado, opcional, número dedicado | API não oficial tem risco de banimento; sem ele o produto continua funcionando. |
| 9 | Estado `falha` com buzzer intermitente | Sensor fora da faixa nunca pode parecer "normal". |

## Próximos passos / Roadmap (v2 — fora da v1)

- Multi-botijão (vários sensores, um painel).
- Detector certificado como sensor primário (o MQ-2 passa a secundário).
- Histórico em banco (SQLite/Postgres) com retenção e exportação.
- Conta em nuvem opcional (com TLS mútuo no MQTT) — hoje é só local.
- App mobile (notificação push nativa em vez de WhatsApp não oficial).
- Modo de teste de estanqueidade (subida controlada após fechar a válvula).
- OTA de firmware com assinatura.
