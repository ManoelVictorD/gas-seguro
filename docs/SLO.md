# SLO e recuperação — gas-seguro

- **Objetivo:** demonstração/serviço disponível e íntegro; orçamento
  de erro mensal de 1% das verificações de uptime (quando há uptime).
- **Detecção:** workflow de uptime/console do CI; falha abre alerta e
  só fecha com recuperação verificada, nunca por silêncio.
- **Recuperação:** rollback pela release anterior (docs/ROLLBACK.md);
  dado local do usuário não é tocado pela recuperação.
- **Revisão:** SLO e orçamento revistos a cada rotação de especialistas.

## Limitação adaptativa no cliente (ESP-10, A183), 2026-12-27

Cliente com recusa possível: o ESP32 publicando telemetria retida a cada 2 segundos no broker MQTT. Janela de 5 minutos, fator 2, contadores no aparelho: broker recusando faz a telemetria periódica ser recusada localmente, sem publicar, até a janela virar. Números próprios: leitura e máquina de estados seguem em tempo real, e evento de emergência, corte de válvula e buzzer nunca passam pelo freio. Firmware em `firmware/src/esp10_freio.h`, espelho testado em `simulator/src/freioTelemetria.ts`.

## Alerta que chama uma pessoa (ESP-20), 2026-12-28

Morador so e chamado quando o risco pede corpo presente: vazamento
detectado com valvula ainda aberta, corte de valvula executado que
precisa de conferencia ou botijao no fim com cozimento em andamento.
Telemetria periodica, peso oscilando na tara e broker recusando
publicacao nao chamam ninguem; ficam no historico do painel. O
chamado diz o que o aparelho ja fez sozinho, o que falta a pessoa
fazer e onde, porque em gas o alerta bom encurta a acao e nao apenas
anuncia o perigo.
