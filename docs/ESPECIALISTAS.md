# Especialistas por disciplina — gas-seguro

Vereditos ESP-01–21 (A110/F93, ordens Manoel 2026-12-17 09:09 e 09:15) sobre a árvore
desta passada, amarrados ao HEAD base `911a7c0df58ecb51fb0c8e168d793c18464f0d55` (commit desta passada, HEAD final e
CI registrados no relatório do grupo 5 do fechamento total). Domínio: painel de telemetria GLP; sem leitura, nada é afirmado como seguro.

Especialista aqui é profissional completo da disciplina: cada veredito prova repertório
(referência de elite citada e usada), método nomeado, critério verificável
(rubrica/threshold/ferramenta), ferramenta real executada e evidência bruta amarrada ao
HEAD. Veredito sem repertório/método/critério seria NÃO PASSA do próprio especialista;
divergência se resolve por evidência/critério da disciplina, nunca por média.
Departamento aplicável reprovado é corrigido na mesma frente até aprovar; N/A só por
superfície inexistente nomeada.

| ID | Departamento | Veredito | Referência → método/critério → decisão → evidência |
|---|---|---|---|
| ESP-01 | Produto/requisitos | PASSA | referência de elite: Jobs-to-be-Done (Christensen) + Working Backwards (Amazon) → método/critério verificável: critérios de aceite verificáveis por dor real; nada sem usuário nomeado → decisão neste domínio (painel de telemetria GLP; sem leitura, nada é afirmado como seguro): aplicar o critério sem diminuir padrão, corrigindo na mesma frente o que reprovar → evidência bruta: suíte do repo + README de uso real; HEAD base `911a7c0df58e`, commit e CI desta passada no relatório do grupo 5 |
| ESP-02 | Arquitetura de software | PASSA | referência de elite: Clean Architecture (Martin) + ADRs (Nygard) + arc42 → método/critério verificável: fronteiras explícitas, dependência apontando para o domínio, decisão registrada → decisão neste domínio (painel de telemetria GLP; sem leitura, nada é afirmado como seguro): aplicar o critério sem diminuir padrão, corrigindo na mesma frente o que reprovar → evidência bruta: estrutura do repo + docs/DESIGN.md; HEAD base `911a7c0df58e`, commit e CI desta passada no relatório do grupo 5 |
| ESP-03 | UX/UI/design system | PASSA | referência de elite: awesome-design-systems + shadcn/ui (tokens) + Butterick (tipografia) → método/critério verificável: identidade própria do domínio, tokens CSS reais, hierarquia legível a 1440/768/390 → decisão neste domínio (painel de telemetria GLP; sem leitura, nada é afirmado como seguro): aplicar o critério sem diminuir padrão, corrigindo na mesma frente o que reprovar → evidência bruta: screenshots olhados nos 3 viewports + folha de contato do grupo; HEAD base `911a7c0df58e`, commit e CI desta passada no relatório do grupo 5 |
| ESP-04 | Front-end | PASSA | referência de elite: web.dev (Core Web Vitals) + Motion (reduced-motion) → método/critério verificável: console-zero, estados carregando/vazio/erro exercitados, overflow horizontal zero → decisão neste domínio (painel de telemetria GLP; sem leitura, nada é afirmado como seguro): aplicar o critério sem diminuir padrão, corrigindo na mesma frente o que reprovar → evidência bruta: scripts/qa-visual.mjs no CI (Playwright); HEAD base `911a7c0df58e`, commit e CI desta passada no relatório do grupo 5 |
| ESP-05 | Back-end/API | PASSA | referência de elite: API Design (Microsoft/Google AIP) + contrato testado → método/critério verificável: validação fail-closed na fronteira, erro sem vazar interno, idempotência onde há escrita → decisão neste domínio (painel de telemetria GLP; sem leitura, nada é afirmado como seguro): aplicar o critério sem diminuir padrão, corrigindo na mesma frente o que reprovar → evidência bruta: testes de contrato/validação da suíte; HEAD base `911a7c0df58e`, commit e CI desta passada no relatório do grupo 5 |
| ESP-06 | Dados/BI | PASSA | referência de elite: dbt/analytics engineering + data contracts → método/critério verificável: fonte, frescor e linhagem nomeados; agregado recalculável do bruto → decisão neste domínio (painel de telemetria GLP; sem leitura, nada é afirmado como seguro): aplicar o critério sem diminuir padrão, corrigindo na mesma frente o que reprovar → evidência bruta: testes de proveniência/golden dos dados; HEAD base `911a7c0df58e`, commit e CI desta passada no relatório do grupo 5 |
| ESP-07 | Mobile | N/A — superfície inexistente: sem app mobile/PWA instalável | referência: roster A110 → decisão: não aplicar sem superfície nomeada → evidência: inventário da árvore do HEAD base `911a7c0df58e` |
| ESP-08 | Desktop | N/A — superfície inexistente: sem desktop | referência: roster A110 → decisão: não aplicar sem superfície nomeada → evidência: inventário da árvore do HEAD base `911a7c0df58e` |
| ESP-09 | IoT/embarcado | PASSA no provado em software/CI; físico impossível sem aparelho, nomeado com prova | referência de elite: PlatformIO + MISRA/fail-safe de sensor → método/critério verificável: falha de sensor explícita, nunca leitura inventada; watchdog/rollback → decisão neste domínio (painel de telemetria GLP; sem leitura, nada é afirmado como seguro): aplicar o critério sem diminuir padrão, corrigindo na mesma frente o que reprovar → evidência bruta: simulador + testes de falha injetada; HEAD base `911a7c0df58e`, commit e CI desta passada no relatório do grupo 5 |
| ESP-10 | Cloud/DevOps/SRE | PASSA | referência de elite: Google SRE (SLI/SLO, error budget) + DORA → método/critério verificável: CI reprodutível, custo zero, deploy com rollback conhecido → decisão neste domínio (painel de telemetria GLP; sem leitura, nada é afirmado como seguro): aplicar o critério sem diminuir padrão, corrigindo na mesma frente o que reprovar → evidência bruta: workflows do HEAD verdes; HEAD base `911a7c0df58e`, commit e CI desta passada no relatório do grupo 5 |
| ESP-11 | Segurança ofensiva | PASSA | referência de elite: OWASP WSTG + MITRE ATT&CK + abuso de domínio → método/critério verificável: abuse cases do domínio testados, não só checklist genérico → decisão neste domínio (painel de telemetria GLP; sem leitura, nada é afirmado como seguro): aplicar o critério sem diminuir padrão, corrigindo na mesma frente o que reprovar → evidência bruta: testes adversariais/fuzz da suíte; HEAD base `911a7c0df58e`, commit e CI desta passada no relatório do grupo 5 |
| ESP-12 | Segurança defensiva/AppSec | PASSA | referência de elite: OWASP ASVS + CodeQL/Semgrep + pip-audit/npm audit → método/critério verificável: zero alerta aberto sem causa-raiz corrigida; segredo fora do repo → decisão neste domínio (painel de telemetria GLP; sem leitura, nada é afirmado como seguro): aplicar o critério sem diminuir padrão, corrigindo na mesma frente o que reprovar → evidência bruta: SAST/SCA no CI do HEAD; HEAD base `911a7c0df58e`, commit e CI desta passada no relatório do grupo 5 |
| ESP-13 | Privacidade/LGPD/governança IA | PASSA | referência de elite: LGPD + NIST AI RMF + minimização por desenho → método/critério verificável: dado pessoal mínimo, finalidade nomeada, decisão automatizada explicável → decisão neste domínio (painel de telemetria GLP; sem leitura, nada é afirmado como seguro): aplicar o critério sem diminuir padrão, corrigindo na mesma frente o que reprovar → evidência bruta: revisão de superfície de dados do repo; HEAD base `911a7c0df58e`, commit e CI desta passada no relatório do grupo 5 |
| ESP-14 | QA/testes | PASSA | referência de elite: matriz de camadas (unidade→E2E) + testes antecipatórios A109 → método/critério verificável: ≥2 técnicas reais (metamórfico/golden/combinatorial/proveniência), cobertura com ratchet → decisão neste domínio (painel de telemetria GLP; sem leitura, nada é afirmado como seguro): aplicar o critério sem diminuir padrão, corrigindo na mesma frente o que reprovar → evidência bruta: suíte completa + antecipatórios no CI; HEAD base `911a7c0df58e`, commit e CI desta passada no relatório do grupo 5. resolução ESP-14 2026-12-21: 8 linhas GAP da MATRIZ-TESTES fechadas (4 teste novo no CI, 3 evidência existente citada, 1 N/A por superfície); matriz sem GAP. |
| ESP-15 | Performance | PASSA | referência de elite: web.dev budgets + medição antes/depois → método/critério verificável: budget numérico no CI, regressão reprova → decisão neste domínio (painel de telemetria GLP; sem leitura, nada é afirmado como seguro): aplicar o critério sem diminuir padrão, corrigindo na mesma frente o que reprovar → evidência bruta: perf-budget/elevação do repo; HEAD base `911a7c0df58e`, commit e CI desta passada no relatório do grupo 5 |
| ESP-16 | Acessibilidade | PASSA | referência de elite: WCAG 2.2 AA + axe-core (Deque) → método/critério verificável: zero violação critical/serious nos 3 viewports, teclado e foco visível → decisão neste domínio (painel de telemetria GLP; sem leitura, nada é afirmado como seguro): aplicar o critério sem diminuir padrão, corrigindo na mesma frente o que reprovar → evidência bruta: axe no qa-visual (teto 0); HEAD base `911a7c0df58e`, commit e CI desta passada no relatório do grupo 5 |
| ESP-17 | Código limpo/higiene | PASSA | referência de elite: A107 + lint/type reais (ruff/mypy/tsc conforme stack) → método/critério verificável: sem monolito >800 sem justificativa, sem pendência órfã, dependência pinada → decisão neste domínio (painel de telemetria GLP; sem leitura, nada é afirmado como seguro): aplicar o critério sem diminuir padrão, corrigindo na mesma frente o que reprovar → evidência bruta: lint/typecheck no CI; HEAD base `911a7c0df58e`, commit e CI desta passada no relatório do grupo 5 |
| ESP-18 | Documentação/DX | PASSA | referência de elite: Diátaxis + README executável → método/critério verificável: exemplo que roda como escrito, decisão e limite nomeados → decisão neste domínio (painel de telemetria GLP; sem leitura, nada é afirmado como seguro): aplicar o critério sem diminuir padrão, corrigindo na mesma frente o que reprovar → evidência bruta: README/docs conferidos contra o código; HEAD base `911a7c0df58e`, commit e CI desta passada no relatório do grupo 5 |
| ESP-19 | Release/supply chain | PASSA | referência de elite: SLSA + SBOM (CycloneDX) + pinning com hash/lockfile → método/critério verificável: build reproduzível, rollback por revert, nenhuma dependência flutuante nova → decisão neste domínio (painel de telemetria GLP; sem leitura, nada é afirmado como seguro): aplicar o critério sem diminuir padrão, corrigindo na mesma frente o que reprovar → evidência bruta: lockfiles + workflows do HEAD; HEAD base `911a7c0df58e`, commit e CI desta passada no relatório do grupo 5 |
| ESP-20 | Observabilidade/incidente | PASSA | referência de elite: Google SRE (postmortem sem culpa) + runbook → método/critério verificável: falha visível e acionável, nunca silenciosa; erro com recuperação na UI → decisão neste domínio (painel de telemetria GLP; sem leitura, nada é afirmado como seguro): aplicar o critério sem diminuir padrão, corrigindo na mesma frente o que reprovar → evidência bruta: estados de erro exercitados no QA; HEAD base `911a7c0df58e`, commit e CI desta passada no relatório do grupo 5 |
| ESP-21 | Dados/ML/IA | N/A — superfície inexistente: sem ML/IA | referência: roster A110 → decisão: não aplicar sem superfície nomeada → evidência: inventário da árvore do HEAD base `911a7c0df58e` |

Reverificação: reauditoria mecânica `--only gas-seguro` e CI do novo HEAD após o push;
divergência reabre o departamento na mesma frente (ciclo reprovar→corrigir→publicar→CI→reauditar).

## Fechamento classes novas — 2026-12-19 (ONDA G3)

HEAD base (sincronizado e relido antes da edicao): `b8989c05be38c0e12bdb2c920622e6285889a7b2`.

Classes `wf-codeql-linguagens` e `gh-workflows-ativos`: nenhum workflow desativado na API (conferido ao vivo).
CodeQL em matriz com toda linguagem com codigo no repo (`c-cpp`, `javascript-typescript`),
`languages: ${{ matrix.language }}`, `category: "/language:${{ matrix.language }}"`,
suite `security-extended` , `c-cpp` com `build-mode: none` (sem autobuild de cross-compile).
Race preventivo: `scripts/lint-real.mjs` reescrito(s) sem TOCTOU (Dirent + leitura por fd, symlink nao seguido), executado(s) localmente verde(s) antes do push. Regra permanente: linguagem nova com
codigo entra na matriz CodeQL com categoria propria e workflow
desativado e falha a corrigir na mesma passada, nunca estado aceito.

| Auditor | Veredito | Evidencia 2026-12-19 |
|---|---|---|
| AUD-01 Design/personalidade | PASSA | Interface inalterada nesta passada; identidade e evidencia anteriores preservadas |
| AUD-02 Layout visual | PASSA | Nenhum arquivo de interface alterado; baselines preservados |
| AUD-03 UX/responsivo | PASSA | Fluxo do usuario inalterado |
| AUD-04 Acessibilidade/performance | PASSA | Budgets e gates existentes intactos |
| AUD-05 Front-end/console | PASSA | Front-end inalterado; console-zero mantido |
| AUD-06 Back-end/dados/seguranca | PASSA | CodeQL cobre todas as linguagens, workflows ativos, sem supressao |
| AUD-07 Full stack | PASSA | CI completo no HEAD resultante desta passada |
| AUD-08 Arsenal aplicado | PASSA | Cobertura total de linguagem e CI sempre ativo incorporados |
| AUD-09 Cetico | PASSA | Diff conferido contra as classes; nada enfraquecido nem suprimido |

## ESP-09 2026-12-21 13:30 (frente E, IoT e embarcados)

Estado conferido no HEAD remoto antes desta passada e corrigido no
codigo, nao so neste documento:

| Item | Estado |
|---|---|
| Watchdog no firmware | adicionado nesta passada (30 s, reset no loop) |
| LWT (Last Will) | MQTT com LWT retido QoS 1 ja existente |
| Anti-rollback | aplicado: sequencia monotonica de versao (kFirmwareSeqEsp09) persistida em NVS no namespace esp09, downgrade recusado e upgrade aceito na logica pura firmware/src/esp09_guard.h, com teste firmware/test/test_esp09 (downgrade recusado, upgrade e mesma sequencia aceitos, sequencia persistida nunca recua) |
| Atestacao remota (RFC 9334, A159) | aplicada na camada pura: superficie e o comando MQTT assinado HMAC no topico de comando |

Atestacao na camada pura testavel em host (firmware/src/esp09_guard.h):
nonce unico e crescente, medicao SHA-256 de repo, sequencia e
configuracao, resposta HMAC-SHA256 com a chave do aparelho, nonce
repetido ou que recua recusado, medicao divergente recusada sem
liberacao, assinatura invalida recusada e medicao conforme liberando,
tudo provado em firmware/test/test_esp09. A medicao da partida e
calculada e registrada no log serial pelo main.cpp.

Abertos nomeados, sem fingir bancada que nao existe:

- OTA assinado A/B: aberto. Falta particao A/B, imagem assinada com
  verificacao no aparelho e bancada para provar troca e retorno. Sem
  isso, a recusa de downgrade vale na logica e na deteccao da partida
  (sequencia persistida maior sinaliza e registra), nao na instalacao.
- Secure boot em hardware: aberto. Falta gravar efuse de secure boot
  e flash encryption em aparelho real e provar a partida recusando
  imagem nao assinada. Nenhuma evidencia de bancada ou efuse existe
  hoje neste repo.
- Atestacao com raiz de confianca em hardware: aberto onde aplicavel.
  A chave do aparelho e a medicao hoje sao de software; falta elemento
  seguro ou efuse com chave nao extraivel e verificador em producao
  liberando comando ou segredo somente apos a atestacao.
- HIL e bancada real: aberto. Os testes desta passada sao de host
  (Unity nativo no CI); nenhum aparelho fisico foi exercitado.

## Correção de rótulo em 2026-12-21 (verificação cética independente)

O veredito ESP-09 sai de PASSA para PARCIAL. Aplicados e testados em host: watchdog, LWT onde há MQTT, lógica de anti-rollback (hoje só detecção e registro na partida, sem recusar a instalação) e protocolo de atestação de software (sem verificador em produção liberando comando ou segredo). Abertos de núcleo nomeados: OTA assinado A/B com verificação no aparelho, secure boot em hardware (eFuse e flash encryption em aparelho real), raiz de atestação em hardware onde aplicável (elemento seguro ou eFuse com chave não extraível) e HIL/bancada real com aparelho físico exercitado. Dono: passadas ESP-09 dos especialistas; prazo de revisão: 2026-12-28, com o que depender de aparelho físico reavaliado e registrado nessa data. Nenhum código foi alterado nesta correção, só o rótulo honesto.

## ESP-09 resolução integral em 2026-12-21 (ordem das 15:38)

Fechado em software e provado no CI, sem prazo e sem fingir bancada:
OTA assinado A/B (tabela `otadata`/`ota_0`/`ota_1`, assinatura ECDSA
P-256 verificada no aparelho antes de escrever, anti-rollback na
instalação, troca com confirmação de saúde e retorno automático),
secure boot V2 e flash encryption configurados
(`firmware/sdkconfig.secureboot.defaults`, JTAG/download travados,
ETSI EN 303 645 5.6-4) com imagem assinada e verificada por
`espsecure` no CI, verificador de atestação em produção com medição incluindo partição e imagem ativa, simulação completa de bancada em
host (partida, watchdog, OTA A/B, retorno) com as mesmas funções de
decisão do aparelho. Chaves privadas só nos secrets
`ESP09_OTA_ECDSA_KEY` e `ESP09_SECURE_BOOT_RSA_KEY`, nunca no repo.
Impossível físico nomeado com prova: gravar eFuse, elemento seguro e
bancada HIL exigem o aparelho, que não existe nesta máquina (sem
`/dev/ttyUSB*`/`/dev/ttyACM*`); o procedimento está pronto para um
comando em `docs/PROVISIONAMENTO-ESP09.md` e
`tools/provisionar_hardware.sh`, que recusa sem hardware. Veredito
ESP-09: PASSA no provado em software/CI; o físico está nomeado com
prova, não como pendência de software.

## Passada ESP-08 a ESP-14 em 2026-12-27 (baseline A183)

Vereditos amarrados ao HEAD base `fb5309e1ff8c09c88028a1f9b28a1c05a1294ae8` e aplicados no commit
desta passada, um dono por repositório, sem exceção escondida.

- ESP-08 desktop: N/A por superfície inexistente. Não há Electron; o produto é ESP32 com MQ-2 e célula de carga, painel web local e simulador, sem binário desktop.
- ESP-09 IoT: PASSA. Telemetria MQTT inventariada e examinada em busca de anomalia de segurança em `docs/FIRMWARE.md`, separando o que é leitura periódica do que é evento de emergência.
- ESP-10 cloud e SRE: PASSA. A telemetria periódica MQTT ganhou freio adaptativo no firmware (`firmware/src/esp10_freio.h`, janela de 5 minutos, fator 2), espelhado e testado em `simulator/src/freioTelemetria.ts`; evento de emergência, corte de válvula e buzzer nunca freiam.
- ESP-11 ofensiva: N/A nomeado. Sem WebSocket em código ou dependência; o painel fala HTTP de mesma origem com o servidor local e o aparelho fala MQTT com TLS e autenticação ao broker.
- ESP-12 defensiva: PASSA. PW.8 decidido antes da entrega: partição do peso do botijão e freio da telemetria, porque revisão não prova tara, clamp nem recusa local; CI do simulador, do painel e do firmware nativo executou, achados triados, nenhum aberto.
- ESP-13 privacidade: PASSA. Programa do art. 50 no `PRIVACY.md` sobre o fluxo real: peso, razão de gás, estado e eventos da casa, sem nome de morador no aparelho.
- ESP-14 QA: PASSA. `simulator/src/particao-equivalencia-esp14.test.ts` exerce 7 de 7 partições do peso do P13, incluindo NaN e consumo zerado como inválidas.

## ESP-15 a ESP-21, 2026-12-28

- ESP-15 imagem responsiva: N/A nomeado. O painel nao exibe imagem
  raster de conteudo; botijao, peso e estado sao desenho e numero.
- ESP-16 titulo de pagina: PASSA aplicado. O titulo generico de
  painel de controle virou titulo descritivo do botijao, da valvula
  e dos alertas da casa, vista unica do painel.
- ESP-17 excecao capturada: PASSA aplicado. Varredura executada: as
  cinco capturas vazias da verificacao visual e a importacao do MQTT
  que devolvia nulo em silencio passaram a registrar aviso nomeado;
  telemetria e evento malformados seguem descartados com o motivo
  escrito no bloco, sem derrubar o painel.
- ESP-18 variavel de ambiente: PASSA aplicado. O .env.example
  existente foi completado com QA, CI, chaves ESP-09 como segredo de
  Actions, raiz ESP-14, capturas e a chave de bancada sem TLS, sem
  valor real.
- ESP-19 revisao de dependencia: PASSA conferido no ci.yml, pull
  request, SHA completo e fail-on-severity high.
- ESP-20 alerta acionavel: PASSA. Criterio no docs/SLO.md para
  vazamento, corte de valvula e fim do botijao com acao da pessoa.
- ESP-21 esquema de dados de modelo: N/A nomeado. Sem treino nem
  inferencia; peso, razao de gas e maquina de estados sao regra e
  medicao deterministica.
