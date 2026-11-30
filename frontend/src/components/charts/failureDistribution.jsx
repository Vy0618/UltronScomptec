import { useState } from "react";
import demo from "../../data/failureDemo.json";
import { summarizeFailures } from "../../services/failureDistribution";
import { ChartPie, CalendarDays, TrendingUp } from "lucide-react";

const colors = { alarm: "#F59E0B", emergency: "#F87171", door_emergency: "#818CF8", activity_conflict: "#38BDF8" };
const percent = (value) => value.toLocaleString("pt-BR", { maximumFractionDigits: 1 });

export default function FailureDistribution() {
  const [days, setDays] = useState(30);
  const { items, total } = summarizeFailures(demo.readings, days, demo.asOf);
  const failures = items.map((item) => ({ ...item, color: colors[item.type] }));
  const leading = failures[0];
  const topTwo = failures.slice(0, 2).reduce((sum, item) => sum + item.percent, 0);
  let offset = 0;

  return (
    <section className="panel overflow-hidden" aria-labelledby="failure-distribution-title">
      <div className="flex flex-wrap items-center justify-between gap-4 border-b border-base-border/70 px-5 py-4 sm:px-7">
        <div className="flex items-center gap-3">
          <div className="rounded-xl border border-accent/20 bg-accent/10 p-2.5 text-accent">
            <ChartPie size={20} />
          </div>
          <div>
            <h2 id="failure-distribution-title" className="text-sm font-bold text-text-primary">Falhas mais frequentes</h2>
            <p className="mt-1 text-xs text-text-muted">CNC-001 <span className="mx-1.5 text-text-dim">/</span> Distribuição por tipo de falha</p>
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-3">
          <span className="flex items-center gap-1.5 text-xs text-text-muted"><CalendarDays size={13} /><select aria-label="Período das falhas" value={days} onChange={(event) => setDays(Number(event.target.value))} className="rounded-md border border-base-border bg-base-surface px-2 py-1 text-text-primary">{[7, 15, 30].map((value) => <option key={value} value={value}>Últimos {value} dias</option>)}</select></span>
          <span className="rounded-md border border-base-border bg-base-bg/50 px-2 py-1 text-[9px] font-bold uppercase tracking-widest text-text-muted">Histórico simulado</span>
        </div>
      </div>

      <div className="grid items-center gap-6 p-5 sm:p-7 lg:grid-cols-[1fr_1.2fr_0.8fr] lg:gap-8">
        <div className="relative mx-auto h-60 w-60 sm:h-64 sm:w-64">
          <svg viewBox="0 0 240 240" className="h-full w-full -rotate-90" role="img" aria-label={`Histórico simulado: ${total} falhas. ${failures.map((item) => `${item.label}: ${percent(item.percent)}%`).join("; ")}`}>
            {!total && <circle cx="120" cy="120" r="96" fill="none" stroke="currentColor" strokeWidth="30" className="text-base-border" />}
            {failures.map((failure) => {
              const start = offset;
              offset += failure.percent;
              return <circle key={failure.label} cx="120" cy="120" r="96" fill="none" stroke={failure.color} strokeWidth="30" pathLength="100" strokeDasharray={`${Math.max(failure.percent * 0.8, failure.percent - 1.3)} ${100 - Math.max(failure.percent * 0.8, failure.percent - 1.3)}`} strokeDashoffset={-start} />;
            })}
          </svg>
          <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center">
            <span className="text-[10px] font-semibold uppercase tracking-[0.2em] text-text-muted">Total de falhas</span>
            <strong className="my-1 font-mono text-5xl font-bold tracking-tight text-text-primary">{total}</strong>
            <span className="text-xs text-text-muted">ocorrências no período</span>
          </div>
        </div>

        <div>
          <div className="mb-5 flex justify-between text-[9px] font-bold uppercase tracking-[0.16em] text-text-muted">
            <span>Tipo de falha</span><span>Ocorrências / %</span>
          </div>
          <ul className="space-y-4">
            {failures.map((failure) => (
              <li key={failure.label}>
                <div className="mb-2 flex items-center justify-between gap-3 text-xs">
                  <span className="flex items-center gap-2 text-text-secondary"><span className="h-2 w-2 shrink-0 rounded-full" style={{ backgroundColor: failure.color }} />{failure.label}</span>
                  <span className="flex shrink-0 items-center gap-3 font-mono"><span className="text-text-muted">{failure.count}</span><strong className="w-9 text-right text-text-primary">{percent(failure.percent)}%</strong></span>
                </div>
                <div className="ml-4 h-1 rounded-full bg-base-cardHover"><div className="h-full rounded-full" style={{ width: `${failure.percent}%`, backgroundColor: failure.color }} /></div>
              </li>
            ))}
          </ul>
        </div>

        <div className="rounded-2xl border border-amber-500/20 bg-amber-500/[0.05] p-5">
          <div className="flex items-center gap-2 text-[10px] font-bold uppercase tracking-widest text-amber-500"><TrendingUp size={15} />Maior recorrência</div>
          <p className="mb-2 mt-5 font-mono text-4xl font-bold tracking-tight text-text-primary">{leading ? percent(leading.percent) : "—"}<span className="ml-1 text-xl text-text-muted">%</span></p>
          <h3 className="text-sm font-semibold text-text-primary">{leading?.label || "Sem ocorrências"}</h3>
          <p className="mt-2 text-xs leading-relaxed text-text-muted">{leading?.count || 0} das {total} ocorrências do histórico simulado.</p>
          <div className="mt-5 border-t border-amber-500/15 pt-4 text-xs leading-relaxed text-text-muted">Os {Math.min(2, failures.length)} tipos mais frequentes concentram <strong className="text-text-primary">{percent(topTwo)}%</strong> das ocorrências.</div>
        </div>
      </div>
      <p className="border-t border-base-border/70 px-7 py-3 text-[10px] text-text-muted">Histórico simulado dos sinais da IHM/CLP · Referência: {new Date(demo.asOf).toLocaleDateString("pt-BR", { timeZone: "America/Sao_Paulo" })} · Cada ocorrência conta uma vez, pela primeira leitura com falha. Em combinações: porta aberta com emergência → emergência → alarme → conflito de atividade.</p>
    </section>
  );
}
