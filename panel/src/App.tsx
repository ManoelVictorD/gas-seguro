import { useCallback, useEffect, useState } from "react";

type Estado = "normal" | "atencao" | "alerta" | "emergencia" | "falha";

interface Telemetry {
  gas_ppm: number | null;
  gas_ratio: number;
  peso_kg: number;
  pct_restante: number;
  dias_restantes: number | null;
  estado: Estado;
  ts: string;
}

interface GasEvent {
  tipo: string;
  detalhe: string;
  ts: string;
}

const STATE_LABEL: Record<Estado, string> = {
  normal: "Seguro — sem vazamento",
  atencao: "Atenção — gás elevado",
  alerta: "Alerta — vazamento suspeito",
  emergencia: "Crítico — gás cortado",
  falha: "Crítico — falha no sensor",
};

const STATE_ICON: Record<Estado, string> = {
  normal: "✓",
  atencao: "▲",
  alerta: "⚠",
  emergencia: "✕",
  falha: "⚠",
};

const STATE_COLOR: Record<Estado, string> = {
  normal: "#22c55e",
  atencao: "#fb923c",
  alerta: "#fb923c",
  emergencia: "#dc2626",
  falha: "#dc2626",
};

function Sparkline({ points, color }: { points: number[]; color: string }) {
  if (points.length < 2) return <div className="spark-empty">aguardando dados…</div>;
  const max = Math.max(...points, 1);
  const min = Math.min(...points, 0);
  const w = 100;
  const h = 36;
  const step = w / (points.length - 1);
  const y = (v: number) => h - 4 - ((v - min) / (max - min || 1)) * (h - 8);
  const d = points.map((v, i) => `${i === 0 ? "M" : "L"}${(i * step).toFixed(1)},${y(v).toFixed(1)}`).join(" ");
  return (
    <svg viewBox={`0 0 ${w} ${h}`} preserveAspectRatio="none" className="spark" role="img" aria-label="gráfico">
      <path d={d} fill="none" stroke={color} strokeWidth="1.5" vectorEffect="non-scaling-stroke" />
    </svg>
  );
}

export default function App() {
  const [telemetry, setTelemetry] = useState<Telemetry | null>(null);
  const [events, setEvents] = useState<GasEvent[]>([]);
  const [history, setHistory] = useState<Telemetry[]>([]);
  const [msg, setMsg] = useState("");
  const [loading, setLoading] = useState(false);
  const [carregandoDados, setCarregandoDados] = useState(true);
  const [erroConexao, setErroConexao] = useState(false);

  const refresh = useCallback(async () => {
    try {
      const [s, h] = await Promise.all([
        fetch("/api/state").then((r) => r.json()),
        fetch("/api/history").then((r) => r.json()),
      ]);
      if (s.telemetry) setTelemetry(s.telemetry);
      if (s.events) setEvents(s.events);
      if (h.history) setHistory(h.history);
      setErroConexao(false);
    } catch {
      // Sem servidor: estado de erro explícito com recuperação (A95),
      // nunca "seguro" silencioso sem telemetria.
      setErroConexao(true);
    } finally {
      setCarregandoDados(false);
    }
  }, []);

  useEffect(() => {
    refresh();
    const id = setInterval(refresh, 2000);
    return () => clearInterval(id);
  }, [refresh]);

  async function command(acao: string) {
    setLoading(true);
    setMsg("");
    try {
      const r = await fetch("/api/command", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ acao }),
      });
      const data = await r.json();
      setMsg(r.ok ? `Comando enviado: ${acao} (${data.via ?? ""})` : `Erro: ${data.error ?? "falha"}`);
    } catch {
      setMsg("Erro: painel sem conexão com o servidor.");
    } finally {
      setLoading(false);
      refresh();
    }
  }

  const estado: Estado = telemetry?.estado ?? "normal";
  const hasData = telemetry !== null;
  const gasPoints = history.map((h) => h.gas_ratio);
  const pesoPoints = history.map((h) => h.peso_kg);

  return (
    <div className="page">
      <div className="topbar" aria-hidden="true" />
      <div className="disclaimer" role="alert">
        <strong>⚠ Auxílio de segurança em protótipo — NÃO é um detector certificado.</strong> Não
        substitui detector certificado nem a inspeção do botijão/regulador. Em caso de cheiro de
        gás, ventile o ambiente e chame os bombeiros: <strong>193</strong>.
      </div>

      <header className="header">
        <div>
          <p className="eyebrow">Sala de controle · GLP · Monitor em tempo real</p>
          <h1>gas-seguro</h1>
          <p>Detecção de vazamento de GLP • nível do botijão • corte automático</p>
        </div>
        <div className={`state-badge st-${estado}`} style={{ borderColor: STATE_COLOR[estado] }}>
          <span className="state-icon" aria-hidden="true">{STATE_ICON[estado]}</span>
          {hasData ? STATE_LABEL[estado] : "Sem dados — inicie o simulador"}
        </div>
      </header>

      <main className="grid">
        <section className="card" aria-label="Estado atual">
          <h2>Estado atual</h2>
          {carregandoDados && !hasData ? (
            <p className="muted" data-estado="carregando" role="status" aria-busy="true">
              Carregando a telemetria do botijão…
            </p>
          ) : erroConexao && !hasData ? (
            <div data-estado="erro" role="alert">
              <p className="muted">
                Erro: painel sem conexão com o servidor de telemetria. Sem leitura, nada é
                afirmado como seguro.
              </p>
              <button type="button" onClick={() => { setCarregandoDados(true); refresh(); }}>
                Tentar conectar de novo
              </button>
            </div>
          ) : hasData ? (
            <dl className="metrics">
              <div>
                <dt>Gás (razão sobre a baseline)</dt>
                <dd>{telemetry!.gas_ratio.toFixed(2)}×</dd>
              </div>
              <div>
                <dt>Peso do botijão</dt>
                <dd>{telemetry!.peso_kg.toFixed(2)} kg</dd>
              </div>
              <div>
                <dt>GLP restante</dt>
                <dd>{telemetry!.pct_restante.toFixed(1)}%</dd>
              </div>
              <div>
                <dt>Dias estimados</dt>
                <dd>{telemetry!.dias_restantes === null ? "—" : `~${telemetry!.dias_restantes} dias`}</dd>
              </div>
            </dl>
          ) : (
            <p className="muted">
              Nenhuma telemetria ainda. Rode o simulador:{" "}
              <code>npm run sim -- --scenario leak</code> em <code>simulator/</code> com o broker
              MQTT no ar (ver README).
            </p>
          )}
          <p className="fineprint">
            O valor em "ppm" é uma estimativa educativa a partir da subida relativa do MQ-2 —
            nunca uma medição certificada. Limiares: atenção 1,5× · alerta 2,5× por 30 s ·
            emergência 4,0× ou subida rápida.
          </p>
        </section>

        <section className="card" aria-label="Gráficos">
          <h2>Gás e peso — últimas leituras</h2>
          <h3>Razão de gás (× baseline)</h3>
          <Sparkline points={gasPoints} color="#ea580c" />
          <h3>Peso do botijão (kg)</h3>
          <Sparkline points={pesoPoints} color="#f9fafb" />
        </section>

        <section className="card" aria-label="Comandos">
          <h2>Comandos</h2>
          <div className="buttons">
            <button disabled={loading} onClick={() => command("teste_buzzer")}>
              Testar buzzer
            </button>
            <button disabled={loading} onClick={() => command("simular_vazamento")}>
              Simular vazamento
            </button>
            <button disabled={loading} onClick={() => command("silenciar")}>
              Silenciar buzzer (5 min)
            </button>
            <button disabled={loading} className="danger" onClick={() => command("rearmar")}>
              Rearmar sistema
            </button>
          </div>
          {msg && <p className="msg" role="status">{msg}</p>}
          <p className="fineprint">
            O rearme é manual e só funciona com o gás abaixo do limiar — a válvula nunca reabre
            sozinha. O corte local funciona mesmo sem Wi-Fi.
          </p>
        </section>

        <section className="card wide" aria-label="Histórico de eventos">
          <h2>Histórico de eventos</h2>
          {events.length === 0 ? (
            <p className="muted" data-estado="vazio">Nenhum evento registrado ainda. Quando o nível de gás mudar, o evento aparece aqui.</p>
          ) : (
            <table>
              <thead>
                <tr>
                  <th>Quando</th>
                  <th>Tipo</th>
                  <th>Detalhe</th>
                </tr>
              </thead>
              <tbody>
                {events.map((e, i) => (
                  <tr key={`${e.ts}-${i}`}>
                    <td>{new Date(e.ts).toLocaleString("pt-BR")}</td>
                    <td>{e.tipo}</td>
                    <td>{e.detalhe}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </section>
      </main>

      <footer className="footer">
        gas-seguro v1 • ESP32 + MQTT + simulador • Em caso de cheiro de gás: ventile e ligue 193.
      </footer>
    </div>
  );
}
