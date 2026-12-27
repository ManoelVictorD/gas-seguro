# Privacidade — gas-seguro

- **Telemetria de terceiros: nenhuma.** Sem analytics, pixel ou fonte
  externa rastreável na demonstração.
- **Dado local fica local.** O que a interface guarda no navegador
  (localStorage/IndexedDB, quando usa) serve só ao funcionamento no
  próprio dispositivo, com expiração e caminho de apagar/exportar na
  própria interface quando há dado do usuário.
- **Minimização:** só o campo necessário à tarefa; nada de CPF, senha
  ou dado sensível em log, URL ou armazenamento em claro.
- **Base legal e finalidade:** execução da tarefa pedida pelo usuário;
  nenhum compartilhamento com terceiros além do serviço que o próprio
  usuário configurar explicitamente.
- **Direitos:** apagar os dados locais do navegador encerra o
  tratamento local; dúvidas pelo canal do SECURITY.md.

## Programa de governança em privacidade (LGPD, art. 50), 2026-12-27

O aparelho publica razão de gás, peso do botijão, percentual restante, dias estimados, estado e eventos como válvula fechada e rearme; o painel guarda histórico local. Nenhum nome de morador é coletado, mas o padrão de consumo e os eventos revelam presença e rotina da casa, e é esse o risco tratado. Boas práticas: broker com TLS e autenticação, comando assinado, painel só na rede local, telemetria sanitizada por campo e faixa, e retenção do histórico sob controle do dono. Incidente: se credencial do broker vazar, trocar usuário e senha, girar o segredo de comando, avaliar comunicação pelo art. 48 e registrar no `SECURITY.md`; o corte local segue funcionando sem rede. Efetividade demonstrável: testes adversariais do painel e do MQTT seguro no CI e revisão do programa a cada rotação.
