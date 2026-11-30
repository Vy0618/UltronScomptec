import { useMemo } from "react";
import { Link, useNavigate } from "react-router-dom";
import {
  Activity,
  AlertTriangle,
  ArrowRight,
  Factory,
  PauseCircle,
  Siren,
  WifiOff,
} from "lucide-react";
import MachineCard from "../../components/machineCard/machineCard";
import AlertCard from "../../components/alertCard/alertCard";
import OccurrenceCard from "../../components/occurrenceCard/occurrenceCard";
import DeferredHealth from "../../components/charts/deferredHealth";
import FailureDistribution from "../../components/charts/failureDistribution";
import EmptyState from "../../components/emptyState/emptyState";
import { useMachines, useDashboardSummary } from "../../hooks/useMachines";
import { useAlerts } from "../../hooks/useAlerts";
import { useMonitoring, SCOPE_TYPES } from "../../contexts/monitoringContext";

import api, { STATIC_DEMO } from "../../services/api";
import { useApiQuery } from "../../hooks/useApiQuery";
import { readingEvent } from "../../services/telemetry";
import FleetSignalOutputs from "../../components/signalOutputs/fleetSignalOutputs";

function MetricButton({
  label,
  value,
  icon: Icon,
  tone,
  onClick,
  isPrimary = false,
}) {
  return (
    <button
      onClick={onClick}
      className={`group relative flex items-center gap-2.5 sm:gap-3.5 p-3 sm:p-4 text-left transition-all duration-200 hover:bg-base-cardHover ${
        isPrimary ? "bg-accent/[0.04]" : ""
      }`}
    >
      <div
        className={`flex h-9 w-9 sm:h-10 sm:w-10 shrink-0 items-center justify-center rounded-xl border transition-transform duration-200 group-hover:scale-105 ${tone.border} ${tone.bg} ${tone.text}`}
      >
        <Icon size={16} className="sm:size-[18px]" strokeWidth={2.2} />
      </div>

      <div className="min-w-0 flex-1">
        <strong
          className={`data-mono block text-xl sm:text-2xl font-extrabold tracking-tight ${tone.text}`}
        >
          {value}
        </strong>
        <span className="block text-xs font-semibold leading-tight text-text-muted">
          {label}
        </span>
      </div>

      <ArrowRight
        size={14}
        className="ml-auto hidden text-text-muted opacity-0 transition-all duration-200 group-hover:translate-x-1 group-hover:opacity-100 group-hover:text-accent xl:block"
      />
    </button>
  );
}

export default function Dashboard() {
  const navigate = useNavigate();
  const { machines } = useMachines();
  const { summary } = useDashboardSummary();
  const { alerts } = useAlerts();
  const {
    demoMode,
    loading,
    connectionError,
    dataWarning,
    activeCompany,
    selectedScope,
    allMachines,
    companies,
    units,
    recentEvents: demoEvents = [],
  } = useMonitoring();

  const recent = useApiQuery(
    demoMode ? null : "recent-readings",
    (signal) => api.getFleetHistory({ limit: 9 }, { signal }),
    15000,
  );
  const recentEvents = useMemo(() => {
    if (demoMode) return demoEvents;
    const byId = new Map(
      machines.map((machine) => [machine.backendId, machine]),
    );
    return (recent.data?.items || []).flatMap((reading) => {
      const machine = byId.get(reading.machine_id);
      return machine ? [readingEvent(reading, machine)] : [];
    });
  }, [demoMode, demoEvents, recent.data, machines]);

  const openStatus = (status) => {
    navigate(`/maquinas?status=${status}`);
  };

  const isGlobal = selectedScope.type === SCOPE_TYPES.GLOBAL;

  return (
    <div className="space-y-6 sm:space-y-8 animate-fadeUp">
      {/* Top Header */}
      <div className="flex flex-col justify-between gap-3 sm:gap-4 lg:flex-row lg:items-center">
        <div>
          <div className="flex items-center gap-2">
            <span className="eyebrow text-accent">
              {isGlobal
                ? "Visão Global SCOMPTEC"
                : `Monitoramento · ${activeCompany?.name}`}
            </span>
            <span className="inline-flex items-center gap-1.5 rounded-full border border-accent/30 bg-accent-soft px-2.5 py-0.5 text-[10px] font-bold text-accent">
              <span className="relative flex h-1.5 w-1.5">
                <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-accent opacity-75" />
                <span className="relative inline-flex h-1.5 w-1.5 rounded-full bg-accent" />
              </span>
              {STATIC_DEMO ? "DEMONSTRAÇÃO" : "TEMPO REAL"}
            </span>
          </div>
          <p className="mt-1 text-xs text-text-muted">
            {isGlobal
              ? "Estados, comunicação e alertas das máquinas monitoradas."
              : `Visão operacional dedicada para ${activeCompany?.name} (${machines.length} máquinas monitoradas).`}
          </p>
        </div>
      </div>

      {/* ------------------------------------------------------------- */}
      {/* 11: OPERATIONAL HEALTH STATUS STRIP (Resumo de Saúde)         */}
      {/* ------------------------------------------------------------- */}
      <section className="panel p-3.5 sm:p-4 bg-base-surface/80 border-base-border">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3 text-xs">
          <div className="flex items-center gap-2 font-bold uppercase tracking-wider text-text-muted">
            <span className="h-2 w-2 rounded-full bg-accent animate-pulse" />
            <span>Status da Operação CNC:</span>
          </div>

          <div className="flex flex-wrap items-center gap-2 sm:gap-3 font-medium">
            <span className="inline-flex items-center gap-1.5 rounded-md border border-accent/30 bg-accent/10 px-2.5 py-1 text-accent font-semibold">
              <span className="h-1.5 w-1.5 rounded-full bg-accent shadow-[0_0_6px_#10B981]" />
              <strong>{summary.operating}</strong> normais
            </span>

            {summary.stopped > 0 && (
              <span className="inline-flex items-center gap-1.5 rounded-md border border-base-border bg-base-cardHover px-2.5 py-1 text-text-secondary">
                <span className="h-1.5 w-1.5 rounded-full bg-slate-400" />
                <strong>{summary.stopped}</strong> paradas
              </span>
            )}

            {summary.alarms > 0 && (
              <span className="inline-flex items-center gap-1.5 rounded-md border border-orange-500/30 bg-orange-500/10 px-2.5 py-1 text-orange-400 font-semibold">
                <span className="h-1.5 w-1.5 rounded-full bg-orange-400 shadow-[0_0_6px_#f97316]" />
                <strong>{summary.alarms}</strong> em alarme
              </span>
            )}

            {summary.emergencies > 0 && (
              <span className="inline-flex items-center gap-1.5 rounded-md border border-rose-500/40 bg-rose-500/15 px-2.5 py-1 text-rose-400 font-bold shadow-glowGreenSm">
                <span className="h-1.5 w-1.5 rounded-full bg-rose-500 shadow-[0_0_8px_#f43f5e] animate-ping" />
                <strong>{summary.emergencies}</strong> em emergência
              </span>
            )}

            {summary.offline > 0 && (
              <span className="inline-flex items-center gap-1.5 rounded-md border border-base-border bg-base-cardHover px-2.5 py-1 text-text-secondary">
                <WifiOff size={12} />
                <strong>{summary.offline}</strong> sem comunicação
              </span>
            )}
          </div>
        </div>
      </section>

      {/* Top Metric Telemetry Ribbon */}
      <section className="panel overflow-hidden">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between border-b border-base-border/70 p-4 sm:p-5 bg-base-surface/40">
          <div className="flex items-center gap-3 sm:gap-3.5">
            <div className="flex h-10 w-10 sm:h-11 sm:w-11 items-center justify-center rounded-xl bg-accent/15 border border-accent/30 text-accent shadow-glowGreenSm">
              <Factory size={20} className="sm:size-[22px]" strokeWidth={2.2} />
            </div>
            <div>
              <span className="eyebrow text-accent">
                {isGlobal
                  ? "Total Geral de CNCs Monitoradas"
                  : `Parque CNC · ${activeCompany?.name}`}
              </span>
              <div className="flex items-baseline gap-2">
                <strong className="data-mono text-2xl sm:text-3xl font-extrabold text-text-primary">
                  {summary.total}
                </strong>
                <span className="text-xs font-semibold text-text-muted">
                  Máquinas Ativas
                </span>
              </div>
            </div>
          </div>

          <div className="mt-2.5 sm:mt-0 flex items-center gap-2 font-mono text-xs text-text-muted">
            <span className="h-2 w-2 rounded-full bg-accent shadow-[0_0_8px_#10B981]" />
            <span>Taxa de Atividade:</span>
            <strong className="text-accent font-bold">
              {summary.total > 0
                ? Math.round((summary.operating / summary.total) * 100)
                : 0}
              %
            </strong>
          </div>
        </div>

        <div className="grid grid-cols-2 divide-x divide-y divide-base-border/70 sm:grid-cols-3 xl:grid-cols-5 xl:divide-y-0 [&>*:last-child]:col-span-2 xl:[&>*:last-child]:col-span-1">
          <MetricButton
            label="Operando"
            value={summary.operating}
            icon={Activity}
            isPrimary={true}
            tone={{
              bg: "bg-accent/15",
              border: "border-accent/30",
              text: "text-accent",
            }}
            onClick={() => openStatus("OPERANDO")}
          />
          <MetricButton
            label="Paradas"
            value={summary.stopped}
            icon={PauseCircle}
            tone={{
              bg: "bg-base-cardHover",
              border: "border-base-border",
              text: "text-text-secondary",
            }}
            onClick={() => openStatus("PARADA")}
          />
          <MetricButton
            label="Alarmes"
            value={summary.alarms}
            icon={AlertTriangle}
            tone={{
              bg: "bg-amber-500/10",
              border: "border-amber-500/20",
              text: "text-amber-400",
            }}
            onClick={() => openStatus("ALARME")}
          />
          <MetricButton
            label="Emergências"
            value={summary.emergencies}
            icon={Siren}
            tone={{
              bg: "bg-rose-500/10",
              border: "border-rose-500/30",
              text: "text-rose-400",
            }}
            onClick={() => openStatus("EMERGENCIA")}
          />
          <MetricButton
            label="Offline"
            value={summary.offline}
            icon={WifiOff}
            tone={{
              bg: "bg-base-cardHover",
              border: "border-base-border",
              text: "text-text-secondary",
            }}
            onClick={() => openStatus("SEM_COMUNICACAO")}
          />
        </div>
      </section>

      <FailureDistribution />

      {/* Main Charts & Attention Section */}
      <div className="grid gap-6 xl:grid-cols-3">
        {/* Utilization Chart */}
        <section className="panel order-2 p-4 sm:p-5 xl:order-1 xl:col-span-2 space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 border-b border-base-border/70 pb-3">
            <div>
              <h2 className="text-sm font-bold text-text-primary">
                Alertas e Saúde das Máquinas
              </h2>
              <p className="text-xs text-text-muted">
                Operação normal na base. Alarmes e emergências elevam a curva.
              </p>
            </div>
            <div className="flex items-center gap-2">
              <span className="rounded-md border border-accent/20 bg-accent/5 px-2 py-1 text-[10px] font-mono font-bold text-accent">
                HISTÓRICO RELATIVO
              </span>
            </div>
          </div>
          <DeferredHealth
            machines={machines}
            demoMode={demoMode}
            loading={loading}
            error={connectionError}
          />
        </section>

        {/* Attention Required / Active Alerts */}
        <section className="panel order-1 p-4 sm:p-5 xl:order-2 flex flex-col justify-between space-y-4">
          <div>
            <div className="flex items-center justify-between border-b border-base-border/70 pb-3">
              <div className="flex items-center gap-2">
                <h2 className="text-sm font-bold text-text-primary">
                  Atenção Imediata
                </h2>
                <span className="rounded-full bg-rose-500/15 border border-rose-500/30 px-2 py-0.5 text-[10px] font-bold text-rose-400">
                  {alerts.length}
                </span>
              </div>
              <Link
                to="/alertas"
                className="text-xs font-semibold text-accent hover:underline"
              >
                Ver todos
              </Link>
            </div>

            <div className="mt-3.5">
              {alerts.length === 0 ? (
                <EmptyState
                  title={
                    loading
                      ? "Carregando alertas"
                      : connectionError || dataWarning
                        ? "Alertas sem confirmação atual"
                        : "Nenhum problema ativo"
                  }
                  description={
                    loading || connectionError || dataWarning
                      ? "Aguarde a atualização da comunicação para confirmar o estado das máquinas."
                      : "Nenhum problema ativo identificado na última atualização."
                  }
                />
              ) : (
                <div className="space-y-2.5">
                  {alerts.slice(0, 5).map((alert) => (
                    <AlertCard key={alert.id} alert={alert} />
                  ))}
                </div>
              )}
            </div>
          </div>

          <div className="border-t border-base-border/70 pt-3">
            <Link
              to="/alertas"
              className="btn-secondary !py-2 text-xs w-full justify-between"
            >
              <span>Central de Alertas e Notificações</span>
              <ArrowRight size={13} className="text-accent" />
            </Link>
          </div>
        </section>
      </div>

      {/* CNC Machines Fleet */}
      <FleetSignalOutputs
        machines={machines}
        loading={loading}
        error={connectionError}
      />

      <section className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-base font-extrabold tracking-tight text-text-primary">
              Status das Máquinas CNC
            </h2>
            <p className="text-xs text-text-muted">
              Monitoramento ao vivo dos controladores e sensores
            </p>
          </div>
          <Link
            to="/maquinas"
            className="inline-flex items-center gap-1.5 text-xs font-semibold text-accent hover:underline"
          >
            <span>Ver todas as {machines.length} máquinas</span>
            <ArrowRight size={13} />
          </Link>
        </div>

        <div className="machine-grid">
          {machines.slice(0, 8).map((machine) => (
            <MachineCard
              key={machine.id}
              machine={machine}
              contextLabel={
                isGlobal
                  ? [
                      companies.find((item) => item.id === machine.companyId)
                        ?.name,
                      units.find((item) => item.id === machine.unitId)?.name,
                    ]
                      .filter(Boolean)
                      .join(" · ")
                  : ""
              }
            />
          ))}
        </div>
      </section>

      {/* Recent Occurrences / Event Timeline */}
      <section className="space-y-4">
        <div>
          <h2 className="text-base font-extrabold tracking-tight text-text-primary">
            Últimas Leituras Recebidas
          </h2>
          <p className="text-xs text-text-muted">
            Leituras persistidas mais recentes. Cada leitura representa um
            snapshot da máquina.
          </p>
        </div>

        {recent.error && (
          <p role="status" className="text-sm text-amber-500">
            Histórico sem atualização: {recent.error}
          </p>
        )}
        <div className="grid gap-3.5 md:grid-cols-2 xl:grid-cols-3">
          {recentEvents.slice(0, 9).map((event) => (
            <OccurrenceCard
              key={event.id}
              event={event}
              machine={allMachines.find(
                (machine) => machine.id === event.machineId,
              )}
            />
          ))}
        </div>
      </section>
    </div>
  );
}
