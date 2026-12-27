# Firmware — molde ESP-09

Watchdog ligado, LWT/ultima vontade no broker, OTA assinado com
rollback A/B, TLS fail-closed (sem texto puro com credencial/comando),
heartbeat periodico e HIL/bancada documentados antes de campo.
Item que o hardware atual nao suporta fica registrado aqui com o
motivo fisico, nunca como excecao silenciosa.

## Telemetria examinada em busca de anomalia (ETSI EN 303 645, 5.10-1), 2026-12-27

Inventário: telemetria retida a cada 2 segundos com ppm derivado, razão sobre a baseline, peso, percentual restante, dias estimados, estado e carimbo; eventos de válvula, comando, emergência, falha e rearme em tópico próprio; status online retido. Não há nome, endereço nem áudio. Desvios examinados: razão alta sem peso caindo sugere vazamento ou sensor descalibrado; peso subindo sem troca de botijão sugere célula de carga com defeito; telemetria parada com status online indica publicação travada; comando repetido fora do padrão é recusado pela assinatura e pelo painel sanitizado. Mitigações: broker MQTT com TLS e autenticação obrigatórios, comando assinado, corte local independente de rede, freio adaptativo só na telemetria periódica e sensor fora da faixa virando falha imediata. Campo novo de telemetria exige exame novo aqui antes de subir.
