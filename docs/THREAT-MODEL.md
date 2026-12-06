# gas-seguro — Modelo de Ameaça

## Ativos
- A decisão de corte da válvula (segurança física da casa).
- A senha do Wi-Fi (firmware) e a sessão do WhatsApp (painel).
- A telemetria (estado da casa: há gás? quanto resta?).
- O histórico de eventos (quando houve alerta).

## Atacantes e cenários
| Ameaça | Impacto | Controle |
|---|---|---|
| Alguém na rede local publica `rearmar` falso no MQTT | Reabre o sistema com gás alto (mas a válvula física continua fechada até rearme manual — o comando só muda o estado lógico) | Mosquitto só na rede local (127.0.0.1); broker sem exposição externa; autenticação MQTT opt-in implementada (usuário/senha + `mosquitto.auth.conf.example`) — ver "Autenticação MQTT" abaixo; o firmware só aceita o valor EXATO do campo `acao` (nada de substring) |
| Alguém publica telemetria falsa | Painel mostra "normal" com vazamento real | O firmware decide localmente e o buzzer toca sem depender do painel; o painel é informativo, não é o atuador |
| Wi-Fi/MQTT indisponível | Sem telemetria nem WhatsApp | Corte local continua (decisão não depende da rede); buzzer e LED locais |
| Sensor MQ-2 falho ou desconectado | Falso "normal" | Fail-safe: fora da faixa → estado `falha` + buzzer intermitente + evento |
| Senha de Wi-Fi vazada no repo | Acesso à rede da casa | `secrets.h` no `.gitignore`; `secrets.h.example` sem valores; Gitleaks com histórico completo no CI |
| Sessão do WhatsApp roubada | Mensagens em nome do número dedicado | Sessão em volume local (`panel/auth/`, no `.gitignore`); número dedicado (nunca o pessoal) |
| Comando `rearmar` acidental no painel | Sistema volta a "normal" com gás ainda presente | Rearme recusado se `gas_ratio ≥ 2,5`; rearme físico exige botão no hardware |
| Dependência comprometida (supply chain) | Código malicioso no build | Lockfiles versionados; Dependabot; Trivy no CI; Baileys pinado em 6.7.24 |

## O que NÃO é ameaça deste projeto
- O projeto não guarda dado pessoal (sem nome, sem endereço, sem telefone no código — só o número do WhatsApp por variável de ambiente, quando habilitado).
- O projeto não promete segurança certificada: o MQ-2 é um auxílio em protótipo. A ameaça "falsa sensação de segurança" é mitigada pelo aviso em 3 lugares (topo do README, painel, docs) e pelo fail-safe.

## Divulgação
Ver `SECURITY.md`.

## Camadas adicionais (2026-12-06 — além da baseline)

Implementadas nesta data; cada item tem teste automatizado ou evidência em
`panel/server/server.test.mjs`:

- **Rate limiting no painel**: `panel/server/server.mjs` — 120 req/min por IP
  nas leituras (`/api/state|history|events|health`) e 10 req/min por IP no
  `POST /api/command` (comando que mexe na válvula/buzzer); 429 com header
  `Retry-After`. Limitador em memória (1 instância).
- **Security headers**: `panel/server/server.mjs` (equivalente manual ao
  Helmet, sem nova dependência) — CSP restritiva (`default-src 'self'`,
  `frame-ancestors 'none'`, `object-src 'none'`), HSTS,
  `X-Content-Type-Options: nosniff`, `X-Frame-Options: DENY`,
  `Referrer-Policy: no-referrer`. Verificado com `curl -I` no painel local
  (headers presentes; SPA continua servindo).
- **CORS**: nenhum plugin de CORS registrado — o painel é servido pelo
  próprio servidor (same-origin); nenhuma origem cruzada é aceita. Restritivo
  por ausência, por decisão.
- **Validação de entrada — painel**: telemetria MQTT sanitizada por allowlist
  (`sanitizeTelemetry`: só os 7 campos conhecidos, `estado` no enum
  `normal|atencao|alerta|emergencia|falha`, números com faixa plausível;
  fora do formato → descartada, sem quebrar o painel). Eventos MQTT
  sanitizados (`tipo` ≤ 64 caracteres, `detalhe` ≤ 500). Corpo do
  `POST /api/command` precisa ser objeto; `acao` continua na allowlist.
- **Validação de entrada — firmware**: `firmware/src/main.cpp`
  (`onMqttCommand`) — antes, qualquer payload contendo a substring
  (`indexOf("rearmar")`) disparava o comando; agora extrai o valor EXATO do
  campo `"acao"` do JSON e compara por igualdade, com limite de 256 bytes no
  payload. Ação desconhecida é ignorada. O simulador (`simulator/src/cli.ts`)
  recebeu a mesma validação exata.
- **Timeout e limite de payload**: `bodyLimit` 64 KiB, `connectionTimeout`
  e `requestTimeout` de 30 s no Fastify do painel.
- **Logs sem dado sensível**: revisado — o painel não loga dado pessoal
  (só metadados de eventos); sem mudança necessária.
- **Dependabot**: cobre npm (simulator + panel), GitHub Actions, pip
  (firmware) e Docker (`/panel`).
- **CodeQL security-extended**: job `CodeQL (security-extended)` no CI
  (JavaScript/TypeScript — painel + simulador), além do Semgrep.
  **Dependency review**: job no CI (só em PR, falha em HIGH+).
- **Testes do painel no CI**: `npm test` (Node test runner,
  `panel/server/server.test.mjs`, 11 testes) passou a rodar no job
  `panel-build` do CI.
- **Branch protection**: `main` exige PR + status checks do CI (verificado
  via API; pushes via API do mantenedor continuam funcionando).

## Autenticação MQTT (capacidade implementada; ativação opt-in)

O suporte a usuário/senha MQTT existe nos 3 clientes (painel, simulador e
firmware) e o broker tem configuração de exemplo — mas o padrão do compose
continua anônimo, porque virar a chave sem provisionar a senha quebraria
instalações existentes. Para ativar:

1. Gere o arquivo de senhas (NUNCA commite — está no `.gitignore`):
   `mosquitto_passwd -c mosquitto/passwd gas-seguro`
2. Troque o `mosquitto.conf` do compose por
   `mosquitto/mosquitto.auth.conf.example` (copie para `mosquitto.conf`) e
   monte o `passwd` como volume read-only.
3. Defina `MQTT_USER`/`MQTT_PASSWORD` no `.env` (painel + simulador) e no
   `firmware/src/secrets.h` (`MQTT_USER`/`MQTT_PASSWORD`).
4. Reinicie o compose e confirme nos logs que painel e simulador conectaram.

Mitigação vigente sem a ativação: o broker escuta só em `127.0.0.1:1883`
(compose) e o painel só em `127.0.0.1:3000` — nada é exposto na LAN nem na
internet. ACL por tópico continua como evolução futura (não implementada).

## Rotação de segredos

Nenhum segredo está hardcoded; todos vivem em variáveis de ambiente ou no
`secrets.h` (nunca commitado — ver `.env.example` e
`firmware/src/secrets.h.example`). Para rotacionar:

| Segredo | Como rotacionar |
|---|---|
| Senha do Wi-Fi (`WIFI_PASSWORD`) | Troque no `.env`, regenere `firmware/src/secrets.h`, regrave o firmware no ESP32 e reinicie o painel/simulador. |
| `MQTT_USER` / `MQTT_PASSWORD` | Regenere o `mosquitto/passwd` (`mosquitto_passwd`), troque no `.env` e no `secrets.h`, regrave o firmware e reinicie tudo. |
| Sessão do WhatsApp (`panel/auth/`) | Apague a pasta e pareie de novo. |

Se um segredo vazar: rotacione imediatamente e registre o incidente (data,
escopo, ação) — nunca apenas "troque e esqueça".

## Aviso mantido (não alterado por este trabalho)

O aviso de protótipo não certificado e o 193 continuam no topo do README e
no `SECURITY.md`: o MQ-2 **não é um dispositivo de segurança certificado**;
em caso de cheiro de gás, ventile e chame os bombeiros (193). Nada neste
trabalho muda o status de protótipo do projeto.
