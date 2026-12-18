# gas-seguro

> **⚠ AVISO IMPORTANTE — LEIA PRIMEIRO:** este projeto é um **auxílio de segurança em protótipo — NÃO é um detector de gás certificado**. Ele **NÃO substitui um detector certificado nem a inspeção do botijão/regulador**. Em caso de cheiro de gás, **ventile o ambiente e chame os bombeiros: 193**. O projeto **nunca promete evitar explosão**.

![CI](https://github.com/ManoelVictorD/gas-seguro/actions/workflows/ci.yml/badge.svg)
[![License: MIT](https://img.shields.io/badge/License-MIT-teal.svg)](LICENSE)

Detecção de vazamento de GLP e corte automático do gás + alerta — ESP32, MQTT, painel web e **simulador sem hardware**.

## A dor

Vazamento de GLP só é percebido pelo cheiro — tarde demais. E ninguém sabe quanto gás resta no botijão até ele acabar no meio do cozimento. O gas-seguro detecta a subida de gás, **corta a válvula automaticamente** em emergência, avisa no painel (e no WhatsApp, opcional) e mostra quanto gás resta em % e em dias estimados.

## Como rodar em 5 minutos (sem hardware — simulador)

```bash
# 1. Suba o broker MQTT local
docker compose up -d mosquitto

# 2. Rode o simulador (sensores virtuais, cenário de vazamento)
cd simulator && npm install && npm run sim -- --scenario leak

# 3. Em outro terminal, suba o painel
cd ../panel && npm install && npm run build && npm start
# Abra http://127.0.0.1:3000
```

Você vai ver o ciclo completo: **normal → atenção → alerta → emergência** (válvula fechada) → **rearmar** pelo botão do painel. Sem broker, o simulador roda em modo seco e imprime a telemetria no terminal.

Outros cenários: `--scenario normal` · `--scenario low-gas` (botijão acabando) · `--scenario sensor-fault` (sensor desconectado → estado `falha`, nunca falso "normal").

## Com hardware (ESP32)

1. Monte conforme [`docs/fiação.md`](docs/fiação.md) e [`docs/lista-materiais.md`](docs/lista-materiais.md) (~R$ 140 em peças).
2. Calibre o MQ-2 em ar limpo — guia em [`docs/calibracao-mq2.md`](docs/calibracao-mq2.md). Os alertas usam **limiares relativos** (subida sobre a baseline), nunca ppm absoluto.
3. Copie `firmware/src/secrets.h.example` para `firmware/src/secrets.h` e preencha Wi-Fi e broker (nunca commite o `secrets.h`).
4. `cd firmware && pio run -e esp32dev -t upload` (ou `pio run` só para compilar).

## Arquitetura

```
MQ-2 + célula de carga (HX711)           Mosquitto (Docker, local)
  └─ ESP32 (PlatformIO, C++) ──MQTT──► gas-seguro/telemetria (retain)
       ├─ máquina de estados ──► gas-seguro/eventos
       ├─ servo (só FECHA) + buzzer + LED
       └─ decisão local (corte funciona sem Wi-Fi)
                                        │
Painel (Fastify + React) ◄───────────────┘  • estado, gráficos, eventos, comandos
Simulador (TS, mesmos tópicos/formatos) ──► o painel não sabe a diferença
WhatsApp (Baileys 6.7.24, opcional) ──► alerta no celular
```

Máquina de estados: `normal` → `atencao` (gás moderado 1,5× ou botijão < 15%) → `alerta` (gás 2,5× sustentado 30 s) → `emergencia` (gás 4,0× ou subida rápida — corta + buzzer + alerta), com histerese de 20% na descida. `emergencia` é travada: só sai com rearme manual. Sensor fora da faixa → `falha` + buzzer intermitente.

Detalhes em [`docs/architecture.md`](docs/architecture.md) e [`docs/THREAT-MODEL.md`](docs/THREAT-MODEL.md).

## Tópicos MQTT

| Tópico | Conteúdo |
|---|---|
| `gas-seguro/telemetria` (retain) | `{gas_ppm, gas_ratio, peso_kg, pct_restante, dias_restantes, estado, ts}` |
| `gas-seguro/eventos` | `{tipo, detalhe, ts}` |
| `gas-seguro/comando` | `{acao: "teste_buzzer" \| "simular_vazamento" \| "rearmar" \| "silenciar"}` |

## Testes

```bash
cd simulator && npm test        # 68 testes Vitest (estados, peso/dias, calibração, simulador)
cd ../firmware && pio test -e native   # 13 testes C++ (estados, filtro, CRC)
cd ../firmware && pio run -e esp32dev # compila o firmware (sem hardware)
```

## Segurança

- Fail-safe: sensor falhou → `falha`, nunca "normal". Wi-Fi caiu → o corte local continua.
- O servo só fecha; o rearme é manual e físico (botão no hardware ou no painel).
- Sem segredo no código: Wi-Fi via `secrets.h` gerado de `.env` (`.gitignore`).
- WhatsApp opcional, número dedicado, só alerta/emergência — ver [`docs/architecture.md`](docs/architecture.md).
- Reporte de vulnerabilidades: ver [`SECURITY.md`](SECURITY.md).
- **Canary token (A49):** tripwire de detecção — https://canarytokens.com/tags/articles/jc984wcl5mp04wt9hal2o4f9b/index.html — se alguém acessar essa URL, um alerta vai para o e-mail de monitoramento do mantenedor.

## Stack

ESP32 + PlatformIO + Arduino core 3.x (C++) · MQ-2 · célula de carga 5 kg + HX711 · servo SG90 · MQTT Mosquitto (Docker) · Node 20 + Fastify + React · simulador TypeScript · Vitest + PlatformIO test nativo · CI (GitHub Actions + Trivy + Gitleaks).

## Próximos passos / Roadmap (v2 — fora da v1)

A v1 é a versão recomendada; as expansões abaixo já estão definidas e documentadas (sem promessa de prazo):

- **Multi-botijão** (vários sensores, um painel).
- **Detector certificado como sensor primário** (o MQ-2 passa a secundário).
- **Histórico em banco** (SQLite/Postgres) com retenção e exportação.
- **Conta em nuvem opcional** (com TLS mútuo no MQTT) — hoje é só local.
- **App mobile** (notificação push nativa em vez de WhatsApp não oficial).
- **Modo de teste de estanqueidade** (subida controlada após fechar a válvula).
- **OTA de firmware com assinatura**.

Detalhes em [`docs/architecture.md`](docs/architecture.md).

## Licença

MIT — ver [LICENSE](LICENSE).



Matriz de camadas de testes (baseline A65): [docs/MATRIZ-TESTES.md](docs/MATRIZ-TESTES.md).

## Como usar

Abra o `index.html` da demonstração (link no topo) ou sirva a pasta com qualquer servidor estático local.

Testes: rode a suíte do repositório antes de qualquer mudança (comando no `package.json`/CI). Contribuição: veja `CONTRIBUTING.md`.
