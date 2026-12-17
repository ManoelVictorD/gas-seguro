# Teste adversário — gas-seguro (A21)

> Executado em 2026-12-07, antes do push da correção da baseline v2.3,
> em duas suítes automatizadas: `simulator/src/adversarial.test.ts`
> (19 vetores, vitest) e `panel/server/adversarial.test.mjs` (17
> vetores, test runner do Node). Nenhum vetor burlou uma defesa sem
> correção — os 36 passam. Três achados reais foram corrigidos na mesma
> passada (regra 23), antes do push — ver "Falhas encontradas". O
> firmware C++ recebeu as mesmas duas correções da máquina de estados
> (port fiel do TS); os testes nativos dele (`pio test -e native`) não
> rodam nesta máquina sem o PlatformIO — são verificados pelo CI.

## Superfície

Máquina de estados de segurança (normal → atenção → alerta →
emergência, mais falha fail-safe; o servo só fecha, a emergência é
travada), matemática do botijão P13 e do sensor MQ-2, painel Fastify
(telemetria MQTT sanitizada, comandos com allowlist, rate limit) e
firmware ESP32 (port C++ da mesma máquina de estados).

## Vetores tentados e resultado

| # | Vetor | Alvo | Resultado |
|---|---|---|---|
| 1 | `gasRatio` NaN / Infinity / negativo | `step()` | ⚠️ ENCONTRADO E CORRIGIDO — o NaN deixava o estado inalterado e envenenava `lastRatio` (a subida rápida nunca mais funcionava); agora é `falha` |
| 2 | NaN seguido de sensor bom | `step()` | ⚠️ ENCONTRADO E CORRIGIDO — a máquina reavalia do zero e a subida rápida volta a funcionar |
| 3 | `weightPct` −5 / 101 / NaN / Infinity | `step()` | ⚠️ ENCONTRADO E CORRIGIDO — balança com defeito virava `atenção` (peso < 15%); agora é `falha` |
| 4 | Relógio voltando para trás + razão subindo | `step()` (subida rápida) | ⚠️ ENCONTRADO E CORRIGIDO — o dt mínimo de 0,001 s inventava subida de milhares/s e disparava emergência falsa; agora a subida rápida exige dt > 0 |
| 5 | Subida rápida real (1,0 → 2,6 em 1 s) | `step()` | ✅ CORRETO — emergência imediata |
| 6 | Sensor falhando DURANTE a emergência | `step()` | ✅ CORRETO — vira `falha`, buzzer continua tocando |
| 7 | Rearmar com gás em 2,5 / com gás baixo | `rearm()` | ✅ CORRETO — recusado / aceito |
| 8 | Rearmar fora de emergência/alerta; com sensor falho | `rearm()` | ✅ BLOQUEADO — recusado |
| 9 | Silenciar na emergência | `silence()`/`buzzerOn()` | ✅ CORRETO — silencia o buzzer, não muda o estado, válvula continua fechada; o silêncio expira em 5 min |
| 10 | Limiares exatos (1,5 / 2,5 por 30 s / 4,0) | `step()` | ✅ CORRETO — atenção / alerta / emergência |
| 11 | Histerese (alerta só desce abaixo de 2,0) | `step()` | ✅ CORRETO — 2,1 mantém alerta; 1,9 desce para atenção |
| 12 | Botijão acabando (14,9% / 15%) | `step()` | ✅ CORRETO — atenção em 14,9%; nada em 15% |
| 13 | Peso negativo / abaixo da tara | `gasMath` | ✅ BLOQUEADO — 0 kg / 0% / 0 dias, nunca negativo |
| 14 | Consumo zero ou negativo | `daysRemaining()` | ✅ CORRETO — sem estimativa (null), nunca divisão por zero |
| 15 | `movingAverage` com janela 0/negativa; com NaN | `gasMath` | ✅ DOCUMENTADO — janela inválida devolve as amostras; NaN contamina a média da janela (as amostras vêm do ADC, inteiros finitos; o painel sanitiza a telemetria) |
| 16 | Peso acima do cheio | `remainingPct()` | ✅ BLOQUEADO — trava em 100% |
| 17 | Baseline zero ou negativa | `gasRatio()` | ✅ CORRETO — razão 0, nunca divisão por zero |
| 18 | `sensorOk` com NaN/Infinity/49/4001 | `calibration` | ✅ BLOQUEADO — fora da faixa |
| 19 | Calibração com < 10 amostras, amostras inválidas ou instáveis | `calibrateBaseline()` | ✅ BLOQUEADO — lança erro |
| 20–26 | `POST /api/command` com `abrir_valvula`, `fechar_valvula`, ação vazia/não-string/nula, `REARMAR`, `rearmar ` | painel | ✅ BLOQUEADO — 400 (allowlist; não existe ação de abrir a válvula) |
| 27 | Corpo ausente/array/string; `__proto__` | painel | ✅ BLOQUEADO — 400; o parser seguro rejeita `__proto__`, sem poluição |
| 28 | Payload acima de 64 KB; JSON malformado | painel | ✅ BLOQUEADO — 413 / 400 |
| 29 | Comando válido com campo extra (`valvula: "abrir"`) | painel | ✅ CORRETO — aceito, o extra é ignorado |
| 30 | Telemetria com estado inválido | `onTelemetry()` | ✅ BLOQUEADO — descartada, nunca entra no histórico |
| 31 | Telemetria com valores fora da faixa | `onTelemetry()` | ✅ BLOQUEADO — viram null, o painel não trava |
| 32 | Telemetria com strings no lugar de números | `onTelemetry()` | ✅ BLOQUEADO — viram null |
| 33 | Telemetria com JSON malformado/array/null/string | `onTelemetry()` | ✅ BLOQUEADO — ignorada, sem quebrar |
| 34 | Telemetria com `ts` de 5000 caracteres | `onTelemetry()` | ✅ BLOQUEADO — descartado (limite de 64) |
| 35 | Evento sem tipo, tipo com 65 caracteres, detalhe com 501 | `onEvent()` | ✅ BLOQUEADO — descartados |
| 36 | Evento válido com `<script>` no detalhe | `onEvent()` | ✅ CORRETO — fica como texto no JSON |
| 37 | 120 leituras/min passam; a 121ª é 429 | painel | ✅ CORRETO — rate limit por IP com `Retry-After` |
| 38 | Rota desconhecida sob `/api` | painel | ⚠️ ENCONTRADO E CORRIGIDO — sem o build do front-end, caía no 404 padrão do Fastify ("Not Found"); agora o 404 em JSON é consistente |

## Falhas encontradas durante o teste (todas corrigidas antes do push)

1. **Leitura inválida não ia para `falha` (vetores 1–3)** — `step()`
   só checava `sensorOk`: um `gasRatio` NaN passava pelos limiares
   (toda comparação com NaN é falsa), deixava o estado inalterado e
   envenenava `lastRatio` com NaN (a subida rápida nunca mais
   funcionava); um `weightPct` negativo virava `atenção` (peso < 15%).
   Corrigido: leitura fora do contrato (razão não-finita/negativa ou
   peso fora de 0..100) vai para `falha`, e `rearm()` nunca aceita razão
   inválida (`simulator/src/stateMachine.ts`). A mesma correção foi
   espelhada no firmware (`firmware/src/state.cpp`, com `#include
   <cmath>`).
2. **Emergência falsa com o relógio voltando (vetor 4)** — o dt mínimo
   de 0,001 s (`Math.max(..., 0.001)`) transformava qualquer subida com
   o relógio para trás numa subida de milhares por segundo. Corrigido:
   a subida rápida exige um intervalo válido (dt > 0) — no TS e no
   firmware C++.
3. **404 inconsistente sem o build (vetor 38)** — o handler de 404 em
   JSON só existia quando o `dist/` do front-end estava presente; sem
   ele, `/api/inexistente` devolvia o "Not Found" padrão do Fastify.
   Corrigido: o handler agora é registrado sempre
   (`panel/server/server.mjs`).

## Risco residual conhecido

- **O firmware C++ não foi testado localmente:** o PlatformIO não está
  instalado nesta máquina; as duas correções da máquina de estados
  foram espelhadas no C++ e são verificadas pelo job `firmware` do CI
  (`pio test -e native`). Se o CI do firmware falhar, a correção do
  firmware é revertida e registrada — o TS (testado localmente) é a
  referência.
- **`movingAverage` com NaN propaga NaN:** as amostras vêm do ADC
  (inteiros finitos) e o painel sanitiza a telemetria; não há caminho
  de entrada para NaN em produção.
- **Broker Mosquitto só local (127.0.0.1):** autenticação MQTT é
  obrigatória por env (`MQTT_USER`/`MQTT_PASSWORD`) — ver THREAT-MODEL.

## Como reproduzir

```bash
cd simulator && npm test   # inclui src/adversarial.test.ts (19 vetores)
cd panel && npm test       # inclui server/adversarial.test.mjs (17 vetores)
```
