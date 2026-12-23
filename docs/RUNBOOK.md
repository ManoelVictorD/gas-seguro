# Runbook de operação: gas-seguro

Procedimento derivado do README, dos workflows em `.github/workflows/`
e de `docs/SLO.md` e `docs/ROLLBACK.md` deste repositório. Nada aqui
foi inventado: sem endpoint, contato ou etapa que o repositório não
tenha. A URL do canário de segurança nunca é acessada nem citada
neste roteiro.

## Escopo

Auxílio de segurança em protótipo para vazamento de GLP: ESP32, MQTT, painel web e simulador sem hardware. Não é detector de gás certificado e não substitui detector certificado nem inspeção do botijão e do regulador. Em cheiro de gás, ventile e chame os bombeiros no 193, como manda o aviso do README.

## Subida local

```bash
docker compose up -d mosquitto
cd simulator && npm install && npm run sim -- --scenario leak
cd ../panel && npm install && npm run build && npm start
```

O painel abre em http://127.0.0.1:3000 e mostra o ciclo normal, atenção, alerta, emergência com a válvula fechada e o rearmar pelo botão. Cenários `normal`, `low-gas` e `sensor-fault` existem no simulador; sensor desconectado vira estado `falha`, nunca falso normal. Com hardware, calibre o MQ-2 em ar limpo e copie `firmware/src/secrets.h.example` para `firmware/src/secrets.h` sem commitar esse arquivo.

## Publicação

Push na branch principal dispara `ci.yml`, `canary-trava.yml`, `fuzz.yml`, `mutacao.yml`, `pre-commit.yml`, `scorecard.yml`, `secret-scan.yml` e `socket.yml`; `release.yml` cuida das releases. Não há workflow de Pages neste repositório: painel e broker rodam na rede de quem opera.
Não publique com CI vermelho.

## Saúde e verificação

Confira o painel abrindo com console limpo, o broker Mosquitto aceitando a conexão do simulador e o ciclo de estados coerente com o cenário. No aparelho, leitura do sensor e limiares relativos sobre a baseline, nunca ppm absoluto.
O `docs/SLO.md` pede demonstração e serviço disponíveis e íntegros,
com orçamento de erro mensal de 1% das verificações de uptime.
Falha de uptime só fecha com recuperação verificada, nunca por
silêncio.

## Incidente

- Alerta que não chega: separe as camadas, sensor MQ-2, máquina de estados do ESP32, servo e buzzer locais, MQTT e painel. O corte local não depende do painel.
- Estado `falha` persistente: trate como sensor desconectado até prova contrária, nunca como ambiente seguro.
- Roteiro geral em `docs/INCIDENT-RESPONSE.md`.
- Registre o observado, o commit em produção e o horário antes de
  corrigir. Correção entra pelo fluxo normal, com CI verde, nunca por
  edição direta no artefato publicado.
- Vulnerabilidade ou segredo exposto nunca vai para issue pública:
  siga o canal privado de `SECURITY.md`.

## Rollback

- Identifique a última release ou tag boa em GitHub Releases.
- Restaure o artefato dela: no Pages, redeploy do commit da tag; no
  serviço, a imagem ou o binário da release, sem tocar dado do
  usuário, conforme `docs/ROLLBACK.md`.
- Verifique depois: demonstração abrindo, console limpo e suíte
  verde no commit restaurado.
- Registre causa e correção no `CHANGELOG.md` antes de nova release.
- Exercite este roteiro a cada release maior, como pede
  `docs/ROLLBACK.md`.

## Contatos e papéis

- Mantenedor: conta `ManoelVictorD` no GitHub, dona do repositório.
- Dúvida de uso e bug: templates de issue do repositório, sem dado
  pessoal nem segredo, conforme `SUPPORT.md`.
- Segurança: somente o relato privado descrito em `SECURITY.md`.
- Não há plantão, telefone nem e-mail de suporte publicados neste
  repositório; não prometa prazo fora de `SUPPORT.md` e `docs/SLO.md`.
