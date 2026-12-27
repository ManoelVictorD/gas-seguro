// Limitação adaptativa da telemetria MQTT (ESP-10, A183): o ESP32 e
// cliente do broker. A telemetria periódica de 2 em 2 segundos conta
// tentados e aceitos numa janela de 5 minutos e, sob recusa do
// broker, recusa localmente a fração excedente sem publicar. Evento
// de emergência e corte de válvula nunca passam por este freio.
export const JANELA_TELEMETRIA_MS = 5 * 60 * 1000;
const FATOR_TELEMETRIA = 2;

export class FreioTelemetria {
  private início: number;
  private tentados = 0;
  private aceitos = 0;
  constructor(inicioMs: number) { this.início = inicioMs; }
  private rolar(agoraMs: number): void {
    if (agoraMs - this.início >= JANELA_TELEMETRIA_MS) {
      this.início = agoraMs; this.tentados = 0; this.aceitos = 0;
    }
  }
  probabilidadeRecusa(agoraMs: number): number {
    this.rolar(agoraMs);
    const excedente = this.tentados - FATOR_TELEMETRIA * this.aceitos;
    return excedente <= 0 ? 0 : Math.min(1, excedente / (this.tentados + 1));
  }
  podePublicar(agoraMs: number, sorteio: number = Math.random()): boolean {
    const p = this.probabilidadeRecusa(agoraMs);
    if (p > 0 && sorteio < p) return false;
    this.tentados += 1;
    return true;
  }
  registrarAceito(agoraMs: number): void { this.rolar(agoraMs); this.aceitos += 1; }
}
