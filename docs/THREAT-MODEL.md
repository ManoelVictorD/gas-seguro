# gas-seguro — Modelo de Ameaça

## Ativos
- A decisão de corte da válvula (segurança física da casa).
- A senha do Wi-Fi (firmware) e a sessão do WhatsApp (painel).
- A telemetria (estado da casa: há gás? quanto resta?).
- O histórico de eventos (quando houve alerta).

## Atacantes e cenários
| Ameaça | Impacto | Controle |
|---|---|---|
| Alguém na rede local publica `rearmar` falso no MQTT | Reabre o sistema com gás alto (mas a válvula física continua fechada até rearme manual — o comando só muda o estado lógico) | Mosquitto só na rede local (127.0.0.1); broker sem exposição externa; autenticação MQTT obrigatória (TLS 8883) implementada (usuário/senha + `mosquitto.auth.conf.example`) — ver "Autenticação MQTT" abaixo; o firmware só aceita o valor EXATO do campo `acao` (nada de substring) |
| Alguém publica telemetria falsa | Painel mostra "normal" com vazamento real | O firmware decide localmente e o buzzer toca sem depender do painel; o painel é informativo, não é o atuador |
| Wi-Fi/MQTT indisponível | Sem telemetria nem WhatsApp | Corte local continua (decisão não depende da rede); buzzer e LED locais |
| Sensor MQ-2 falho ou desconectado | Falso "normal" | Fail-safe: fora da faixa → estado `falha` + buzzer intermitente + evento |
| Senha de Wi-Fi vazada no repo | Acesso à rede da casa | `secrets.h` no `.gitignore`; `secrets.h.example` sem valores; Gitleaks com histórico completo no CI |
| Sessão do WhatsApp roubada | Mensagens em nome do número dedicado | Sessão em volume local (`panel/auth/`, no `.gitignore`); número dedicado (nunca o pessoal) |
| Comando `rearmar` acidental no painel | Sistema volta a "normal" com gás ainda presente | Rearme recusado se `gas_ratio ≥ 2,5`; rearme físico exige botão no hardware |
| Dependência comprometida (supply chain) | Código malicioso no build | Lockfiles versionados; Dependabot; Trivy no CI; Baileys 6.7.24 como import dinâmico opcional (não está no lockfile — Dependabot não o cobre; a versão está fixada no código em `panel/server/whatsapp.mjs`) |

### Sondagem silenciosa do repositório — canary token (A49)

- **A49 (canary tokens):** PLANTADA 11/12 — URL: https://canarytokens.com/tags/articles/jc984wcl5mp04wt9hal2o4f9b/index.html, alerta para victorduarterabelo@gmail.com (tipo URL, nunca credencial). Se a URL for acessada, um alerta vai para o e-mail de monitoramento.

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
- **Branch protection**: `main` exige status checks do CI (sem exigir PR) (verificado
  via API; pushes via API do mantenedor continuam funcionando).

## Correção do crítico ESP-09/12 (17/12)

Antes: broker 1883 anônimo com canal de comando — risco físico em produto
de GLP/corte. Agora, por padrão e fail-closed: Mosquitto só TLS 8883 com
`allow_anonymous false` + passwd; painel/simulador recusam `mqtt://`
remoto ou anônimo (loopback sem TLS só com opt-in explícito
`GAS_MQTT_INSECURE_LOCAL=1`, nunca com válvula real); firmware usa
WiFiClientSecure com CA e não conecta sem credencial/segredo; todo comando
é assinado HMAC-SHA256 (`GAS_COMMAND_SECRET`) com nonce anti-replay e
janela de 120 s — sem segredo o painel não publica (503) e firmware/
simulador ignoram. Corte local continua sem rede (fail-safe). Certs/passwd:
`scripts/gerar-certs-mqtt.sh`. Testes: `panel/server/mqtt-seguro.test.mjs`,
`simulator/src/commandAuth.test.ts`.

## Autenticação MQTT + TLS 8883 + comando assinado (obrigatório — crítico ESP-09/12 17/12)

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

## Cadeia de suprimentos (A17–A19, A25)

- **Actions fixadas por SHA** (A17): todo `uses:` do CI usa SHA de commit, não
  tag móvel — uma tag pode ser reescrita, o SHA não. O Dependabot
  (github-actions) propõe a atualização quando sai versão nova.
- **Scorecard** (A18): workflow `.github/workflows/scorecard.yml` (OSSF,
  semanal às segundas 06:00 UTC + sob demanda), publica o resultado no code
  scanning. Não bloqueia nada — é medição.
- **SARIF + CodeQL estendido** (A19): Semgrep (bloqueante) envia SARIF com
  `upload-sarif@v4`; CodeQL com `queries: security-extended`.
- **SBOM** (A25): o CI gera um SBOM CycloneDX (`sbom.cdx.json`) a cada run e
  o publica como artefato do workflow.
- **Permissões mínimas do CI** (A23): topo `contents: read`; só o job do
  Semgrep tem `security-events: write` (e o job que publica o SBOM tem
  `actions: write`).

## Plano de resposta a incidente (A26)

Se algo der errado (segredo vazado, acesso indevido, dado exposto, serviço
fora do ar por causa de ataque):

1. **Quem**: o mantenedor (Manoel Victor Duarte — victorduarterabelo@gmail.com)
   é o responsável pela resposta; não há equipe de plantão.
2. **Conter**: desligar o painel e o broker MQTT (`docker compose stop`), trocar as credenciais MQTT (`mosquitto/passwd`), regrave o firmware se o segredo estiver nele, e rearmar o sistema manualmente.
3. **Prazo**: contenção em até 24h após a detecção; correção definitiva na
   próxima release (ou imediatamente, se o risco for crítico).
4. **Comunicar**: sem dado pessoal no sistema, não há titular a avisar; avise quem usa o painel localmente e registre o incidente.
5. **Registrar**: anotar data, escopo, causa raiz e ação tomada neste
   THREAT-MODEL — nunca apenas "trocar e esquecer".

## Monitoramento (A28)

Sem monitoramento externo: o serviço é auto-hospedado em localhost, sem URL
pública para monitorar. O que existe: healthcheck do painel (`/api/health`), logs do painel e do broker, e o alerta de saúde do CI.. Alerta externo (UptimeRobot
ou similar) só faz sentido se o serviço ganhar URL pública — decisão futura
do mantenedor.

## Backup e restauração (B12)

Os eventos vivem em `panel/data/events.json` (teto de 500, efêmero por
desenho) e são reconstruíveis a partir do MQTT retain; firmware, configs e
`docker-compose.yml` estão no Git. Backup diário no host:

```bash
cp panel/data/events.json "backup-events-$(date +%F).json"
```

Teste de restore mensal: copiar o arquivo de volta e reiniciar o painel,
conferindo o histórico. Não há banco de dados a perder.

## Cadeia de suprimentos — painel

A imagem do painel é construída e varrida por Trivy no CI (job
`docker-panel`, a partir deste pente fino) — antes, só as dependências em
`package-lock.json` eram varridas (Trivy fs). O Dockerfile final faz
`apk upgrade` (CVEs do SO com fix) e remove o npm do runtime — o npm
empacotado na imagem base traz pacotes com CVEs conhecidas (tar,
cross-spawn, minimatch...) e não é usado em runtime. Sem a remoção, o
Trivy da imagem falha (49 achados CRITICAL/HIGH no `node:20-alpine` puro,
reproduzido localmente com o Trivy 0.77.0).

## Correção — baseline v2.3 (2026-12-07)

- **A32 (Node 20 → 22):** CI (`node-version: "22"` nos jobs
  `ts-tests` e `panel-build`) e `engines` (`>=22.12` em
  `simulator/package.json`, `panel/package.json` e nos dois lockfiles);
  `panel/Dockerfile` com `node:22-alpine` fixado por digest nos dois
  estágios (`sha256:6a0bf90f…`, verificado no Docker Hub em 07/12/2026).
  O `alpine` foi mantido no painel (o runtime usa `apk`, não `apt-get`).
- **A34 (`actions.lock`):** lockfile gerado + job `lockfile` no CI
  (`gh actions-lock --verify`); `zizmor` 1.33.1 no CI (job `zizmor`,
  action `zizmorcore/zizmor-action` v0.9.2 fixada por SHA) e local — 0
  achados após as correções (`persist-credentials: false` em todos os
  checkouts; cooldown de 7 dias no Dependabot).
- **A21 (teste adversário):** suítes em
  `simulator/src/adversarial.test.ts` (19 vetores) e
  `panel/server/adversarial.test.mjs` (17 vetores) +
  `docs/TESTE-ADVERSARIO.md`, executadas localmente. Achados corrigidos
  na mesma passada: leitura inválida sem ir para `falha` (NaN/peso
  fora da faixa), emergência falsa com o relógio voltando para trás e
  404 inconsistente sem o build do front-end — ver o documento. As duas
  correções da máquina de estados foram espelhadas no firmware C++
  (`firmware/src/state.cpp`); os testes nativos do firmware (`pio test
  -e native`) não rodam nesta máquina — são verificados pelo CI.
- **A26 (plano de incidente):** `docs/INCIDENT-RESPONSE.md` criado.
- **A25 (SBOM):** já presente — o job `trivy` do CI gera SBOM CycloneDX
  e publica o artefato `sbom-gas-seguro`; verificado, sem job duplicado.
- **PinnedDeps:** imagens Docker fixadas por digest (`panel/Dockerfile`
  e o `eclipse-mosquitto:2.0.21` do `docker-compose.yml` —
  `sha256:78dcae7e…`); todas as Actions fixadas por SHA (A17);
  `pip install platformio` sem versão no job `firmware` e `pipx install
  semgrep==1.188.0` sem hash — o Scorecard conta como não fixado
  (mesma situação do preco-certo: melhoria futura, ver o relatório).
- **Testes:** simulador 45 → 64 (19 vetores adversários novos); painel
  11 → 31 (17 vetores adversários novos; o `npm test` do painel agora
  roda os dois arquivos de teste).

