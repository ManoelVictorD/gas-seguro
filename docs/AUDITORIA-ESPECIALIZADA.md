# Auditoria especializada — gas-seguro

Data: 2026-12-17 (passada das 05:30 -03) · HEAD auditado: `c636a86d5665321c4438ffdaa2335fb8bf8b4046`
Método: screenshots desktop/tablet/mobile capturados e olhados com rubrica,
axe WCAG 2A/AA injetado no navegador, sonda de rede/console/semântica,
assinatura de layout comparada (auditores.py) e suíte do repositório rodada
antes e depois das correções. Defeito encontrado foi corrigido na mesma
passada, com regressão nomeada pelo erro real e re-verificação.

Arquétipo: sala de controle industrial — grafite/aço, laranja-perigo, grade de 3 painéis, faixa de aviso de protótipo. Vizinho mais próximo na assinatura: mcp-guard
(semelhança 0,111; limiar de reprovação 0,80).

## Defeitos encontrados e corrigidos nesta passada

- axe serious color-contrast em 6 nós: badge verde 4,45:1, code laranja 4,12:1, botões branco-sobre-laranja 3,55:1 — corrigido (#22c55e=6,44:1, #fb923c=6,49:1, botão #c2410c=5,18:1) e re-medido 0 violações.

## Vereditos

| Auditor | Veredito | Evidência |
|---|---|---|
| AUD-01 | PASSA | assinatura de layout comparada com vizinhos do lote e acervo (auditores.py): semelhança máxima 0,111; arquétipo sala de controle GLP, metáfora do botijão/alarme — folha de contato olhada |
| AUD-02 | PASSA | screenshots desktop/tablet/mobile olhados com rubrica: zero sobreposição/corte, overflowX=0, estado sem dados explícito ("SEM DADOS — INICIE O SIMULADOR"), sem carregando preso |
| AUD-03 | PASSA | percurso exercido: estado vazio de telemetria, comandos (testar buzzer, simular vazamento, silenciar, rearmar) com confirmação; foco visível presente; alvos ≥24px |
| AUD-04 | PASSA | axe WCAG 2A/AA: 0 violações (17 passes) após correção de contraste AA; budget medido: 238.509 bytes (JS gzip 72,0 kB) |
| AUD-05 | PASSA | console: erros só de /api/state|history no serve estático sem o servidor do painel (rotas existem no server.mjs e são testadas); innerHTML: nenhum (grep) |
| AUD-06 | PASSA | suítes adversárias rodadas: painel 39/39 (rate limit 429, Origin, comandos) + simulador 68/68 (máquina de estados, calibração, adversário) |
| AUD-07 | PASSA | ponta a ponta painel→servidor→MQTT coberto nos testes do servidor; fluxo de erro (sem telemetria, rearmar bloqueado com gás alto) presente e testado |
| AUD-08 | PASSA | referências aplicadas: catálogos OWASP/ASVS/CWE mapeados no THREAT-MODEL com controle correspondente, datasheet MQ-2 (limiares relativos documentados em docs/calibracao-mq2.md), padrão MQTT/ESP32 do firmware |
| AUD-09 | NÃO PASSA — aguardando cético independente | segunda verificação por agente diferente do construtor ainda não executada nesta passada; quem corrigiu não se autoaprova |
