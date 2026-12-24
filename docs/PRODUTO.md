# Produto: gas-seguro

gas-seguro: detecção de vazamento de GLP e corte automático do gás (ESP32, MQTT, painel e simulador).

## Persona
Quem sente a dor que este projeto resolve, no contexto de uso real
descrito no README. Sem persona inventada além do uso documentado.

## Métrica de sucesso
A tarefa principal conclui sem erro e sem vazamento: suíte verde,
console limpo, demonstração abrindo e fluxo principal executável de
ponta a ponta por um usuário novo seguindo o "Como usar".

## Critérios de aceite
- Fluxo principal funciona como documentado, com estados de erro claros.
- Nenhum dado sai do dispositivo/serviço sem necessidade declarada
  (ver PRIVACY.md quando aplicável).
- Acessível por teclado, com foco visível e movimento reduzido.
- Regressão coberta por teste automatizado no CI.

## ESP-01 Produto: árvore de oportunidade e solução (OST)

North Star (definição registrada, sem telemetria afirmada): vazamentos simulados ou reais que terminam em corte automático da válvula com registro do evento, por instalação ativa, definição registrada sem telemetria coletada hoje.

Oportunidades a partir da dor real:
- vazamento de GLP só é percebido pelo cheiro, quando já há risco acumulado
- ninguém sabe quanto gás resta no botijão até acabar no meio do cozimento
- sensor desconectado pode parecer normal e dar falsa segurança
- alerta que não corta a válvula depende de alguém em casa e acordado

Soluções comparadas:

| Solução | Decisão | Motivo |
|---|---|---|
| ESP32 com MQ-2, limiares relativos, servo que só fecha e decisão local sem Wi-Fi | adotada | corta mesmo sem rede e não promete ppm absoluto que o sensor não sustenta |
| detector comercial certificado com válvula solenoide | recomendada em paralelo | é a proteção certificada que este protótipo declara não substituir |
| apenas alerta por celular sem corte automático | descartada como solução principal | falha com a pessoa dormindo, fora de casa ou sem sinal |
| sensor de fluxo na mangueira para estimar consumo | adiada | mede consumo, não vazamento ambiente, e adiciona ponto de falha no caminho do gás |

Hipótese: limiar relativo sobre baseline calibrada em ar limpo detecta vazamento simulado sem falso corte em cozimento normal. Teste de suposição: rodar cenários leak, normal e sensor-fault do simulador e registrar transições de estado; limiar hipotético de zero corte no cenário normal e emergência travada no leak. Sem amostra de campo coletada.

## ESP-01 Produto: Kano (hipótese, sem amostra)

Classificação hipotética de produto, sem questionário aplicado e sem coeficiente inventado. Regra: funcionalidade Obrigatória incompleta reprova o lançamento; Indiferente e Reversa só permanecem com a justificativa registrada na tabela.

| Funcionalidade | Classe Kano | Justificativa |
|---|---|---|
| corte automático da válvula em emergência com rearme manual | Obrigatória | é a promessa central; sem corte é só mais um alarme |
| estado de falha explícito quando o sensor sai da faixa | Obrigatória | falso normal em gás é inaceitável |
| aviso de que não é detector certificado e de chamar 193 | Obrigatória | honestidade de segurança não é opcional neste domínio |
| nível do botijão em percentual e dias estimados | Unidimensional | quanto mais confiável a estimativa, maior o valor diário |
| simulador sem hardware com os mesmos tópicos MQTT | Atrativa | prova o ciclo completo antes de comprar peças |
| alerta opcional por WhatsApp | Atrativa | alcança quem está fora de casa |
| gráficos do painel web | Indiferente | úteis para diagnóstico, não decidem adoção; mantidos pelo custo baixo |
| retenção de telemetria no broker local | Indiferente | detalhe de infraestrutura invisível ao morador; justificado pela recuperação do painel |
| rearme automático após emergência | Reversa | religaria o gás sem inspeção humana; proibido por desenho |
| promessa de ppm absoluto com MQ-2 | Reversa | precisão falsa gera confiança indevida; limiar é relativo e declarado |

## ESP-01 Produto: CD3 (custo de atraso dividido pela duração)

Custo de atraso por semana em ordem de grandeza declarada como estimativa de produto (unidade relativa de 1 a 10), sem dado financeiro medido. Duração até resultado utilizável em semanas. Fila ordenada da maior para a menor razão.

| Item candidato | Custo de atraso por semana (estimativa) | Duração até utilizável (semanas) | CD3 |
|---|---:|---:|---:|
| guia de teste mensal do corte com checklist impresso para a cozinha | 10 | 1 | 10,00 |
| detecção de mangueira vencida por data de instalação cadastrada | 7 | 2 | 3,50 |
| registro exportável de eventos para mostrar à assistência do botijão | 6 | 2 | 3,00 |
| modo de calibração guiada no painel com passo a passo | 9 | 3 | 3,00 |
| segundo sensor em ponto baixo com votação entre sensores | 8 | 4 | 2,00 |

## ESP-01 Produto: pré-mortem

Premissa: daqui a um ano o produto fracassou de forma espetacular e pública. Causas plausíveis específicas e a resposta de cada uma:

- Causa: morador confia no protótipo como detector certificado e dispensa inspeção do regulador. Resposta: mitigação: aviso no topo do README e no painel; dono: mantenedor.
- Causa: calibração em ambiente com gás presente desloca a baseline e atrasa a emergência. Resposta: mitigação: guia de calibração em ar limpo e limiares relativos; sinal precoce: baseline fora da faixa esperada; dono: mantenedor.
- Causa: servo falha aberto justamente no vazamento real. Resposta: sinal precoce: autoteste periódico do servo com registro; decisão: falha de autoteste vira estado de falha com buzzer; dono: mantenedor.
- Causa: falso corte repetido durante fritura leva a desligar o sistema. Resposta: mitigação: histerese de 20 por cento e sustentação de 30 segundos no alerta; dono: mantenedor.
- Causa: credencial de Wi-Fi commitada no secrets.h. Resposta: mitigação: arquivo de exemplo separado e orientação de nunca commitar; dono: mantenedor.
