# Política de Segurança (SECURITY.md)

## Reporte de vulnerabilidade

Encontrou uma falha de segurança? Escreva para **victorduarterabelo@gmail.com** com o assunto `[gas-seguro] vulnerabilidade`. Não abra issue pública com detalhes da falha antes de combinarmos a correção.

- Resposta inicial em até 7 dias.
- Divulgação coordenada: a correção sai antes de qualquer publicação.

## Rotação de segredos

Se um segredo vazar, rotacione-o imediatamente (procedimento por segredo em
`docs/THREAT-MODEL.md`, seção "Rotação de segredos"). Nenhum segredo está
hardcoded — Wi-Fi e MQTT vivem no `secrets.h` (nunca commitado) e o resto em
variáveis de ambiente.

## Escopo

Este projeto lida com segurança física (corte de gás) em protótipo. Levamos a sério:

- Fail-safe do firmware (sensor falho → `falha`, nunca "normal").
- Segredos fora do código (`secrets.h` / `.env`, Gitleaks no CI).
- Dependências atualizadas (Dependabot + Trivy no CI).

## Ressalva

O MQ-2 **não é um dispositivo de segurança certificado**. Este projeto é um auxílio em protótipo e **não substitui detector certificado nem inspeção do botijão/regulador**. Em caso de cheiro de gás, ventile e chame os bombeiros (193).
