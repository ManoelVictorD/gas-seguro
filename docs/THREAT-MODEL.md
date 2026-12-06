# gas-seguro — Modelo de Ameaça

## Ativos
- A decisão de corte da válvula (segurança física da casa).
- A senha do Wi-Fi (firmware) e a sessão do WhatsApp (painel).
- A telemetria (estado da casa: há gás? quanto resta?).
- O histórico de eventos (quando houve alerta).

## Atacantes e cenários
| Ameaça | Impacto | Controle |
|---|---|---|
| Alguém na rede local publica `rearmar` falso no MQTT | Reabre o sistema com gás alto (mas a válvula física continua fechada até rearme manual — o comando só muda o estado lógico) | Mosquitto só na rede local; broker sem exposição externa; em v2, usuário/senha + ACL por tópico |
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
