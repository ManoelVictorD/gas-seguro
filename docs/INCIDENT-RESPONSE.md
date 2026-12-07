# Resposta a incidente — gas-seguro (baseline A26)

Plano curto para quando uma vulnerabilidade ou incidente for encontrado
neste repositório. O projeto é um sistema de segurança de gás (ESP32 +
painel local + MQTT): há um atuador físico (servo que fecha a válvula) —
o dano de um incidente aqui é falha de segurança física, não só de dado.
O plano é proporcional a esse escopo.

## 1. Quem age

- **Mantenedor:** Manoel Victor Duarte (victorduarterabelo@gmail.com).
- Reportes chegam por GitHub Security Advisory ou pelo e-mail acima
  (ver `SECURITY.md` — resposta em até 7 dias, correção em até 30 dias).

## 2. Como conter

| Situação | Contenção imediata |
|---|---|
| Falha na máquina de estados (falso negativo: vazamento sem alerta) | Desligar o gás manualmente (registro do botijão) e desligar o dispositivo; corrigir a máquina com teste de regressão que reproduz a sequência de leituras; a emergência é travada e o servo só fecha — nunca contornar o rearme |
| Segredo commitado por engano (senha MQTT, token) | Girar o segredo (nova variável de ambiente) e remover do histórico com `git filter-repo` + force-push via API (nunca só `git revert`); Gitleaks + push protection bloqueiam a reentrada |
| Comando indevido via painel/API (ex.: `rearmar` sem gás baixo) | O comando `rearmar` só é aceito com o gás abaixo do limiar (regra da máquina de estados); se houver bypass, corrigir a validação com teste de regressão e revisar os eventos em `panel/data/events.json` |
| Dependência vulnerável (HIGH/CRITICAL) | Travar a versão no lockfile ou subir para a corrigida; se não houver fix, registrar exceção no THREAT-MODEL (§ "Exceções registradas") e monitorar o advisory |
| Imagem Docker adulterada / base com CVE | Rebuild com a base fixada por digest atualizada (o digest está fixado no `panel/Dockerfile`; subir o digest após verificar no Docker Hub) e re-rodar o Trivy |
| Telemetria adulterada via MQTT | O painel sanitiza tudo que vem do broker (allowlist + faixas); se houver bypass, corrigir o `sanitizeTelemetry` com teste de regressão; o broker é só local (127.0.0.1) — verificar quem tem acesso à rede local |

## 3. Prazos

- **P0 (falso negativo de segurança, RCE, vazamento de segredo):** conter em até **24 h** — e, se for falha de detecção de gás, desligar o gás manualmente primeiro.
- **P1 (HIGH/CRITICAL em dependência):** corrigir na próxima janela de trabalho.
- **P2 (demais):** próximo ciclo, com registro no THREAT-MODEL.

## 4. Como comunicar

- Quem usa o dispositivo: nota na release + atualização do README/THREAT-MODEL, com a orientação de desligar o gás manualmente se a detecção falhar.
- Quem reportou: resposta no canal do reporte (Advisory/e-mail), com
  crédito se desejar, após a correção (divulgação coordenada — ver
  `SECURITY.md`).
- Sem dado pessoal no sistema, não há notificação de titular (LGPD) a
  fazer.

## 5. Como registrar

- Post-mortem curto no fim de `docs/THREAT-MODEL.md`: o que aconteceu,
  o que foi feito, o que mudou para não repetir. O CI tem que estar
  verde após a correção (A12) antes de qualquer declaração de resolvido.
