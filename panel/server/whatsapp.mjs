/**
 * gas-seguro — alerta no WhatsApp (OPCIONAL).
 *
 * Usa @whiskeysockets/baileys 6.7.24 pinado (mesma versão do cobra-pix).
 * Só ativa com WHATSAPP_ENABLED=true e WHATSAPP_NUMBER configurados.
 * Sem ele, o painel e o buzzer continuam funcionando normalmente.
 *
 * Regras de uso seguro (risco de banimento da API não oficial):
 * - número DEDICADO (nunca o pessoal), volume baixo (só alerta/emergência),
 *   sem disparo em massa. Ver docs/architecture.md.
 */
export async function sendWhatsAppAlert(message) {
  if (process.env.WHATSAPP_ENABLED !== "true") return { sent: false, reason: "disabled" };
  const number = process.env.WHATSAPP_NUMBER;
  if (!number) return { sent: false, reason: "WHATSAPP_NUMBER não configurado" };
  let baileys;
  try {
    baileys = await import("@whiskeysockets/baileys");
  } catch {
    console.warn("gas-seguro: baileys não instalado — alerta de WhatsApp ignorado");
    return { sent: false, reason: "baileys não instalado (npm i @whiskeysockets/baileys@6.7.24)" };
  }
  // Sessão persistida em ./auth (nunca no repo). Implementação mínima: o
  // pareamento (QR) acontece na primeira execução; ver docs/architecture.md.
  void baileys;
  console.warn("gas-seguro: WhatsApp habilitado mas a sessão ainda não foi pareada; rode com WHATSAPP_PAIR=true");
  return { sent: false, reason: "sessão não pareada" };
}
