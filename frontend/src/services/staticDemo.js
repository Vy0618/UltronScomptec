import snapshot from "../data/staticDemo.json" with { type: "json" };
import { summarizeFailures } from "./failureDistribution.js";

export const STATIC_DEMO_REFERENCE = snapshot.as_of;
export const STATIC_DEMO_DATE = new Date(snapshot.as_of).toLocaleString("pt-BR", { timeZone: "America/Sao_Paulo" });

// Read-only local adapter: chart and history share the same frozen observations.
export function staticDemoRequest(path, options = {}) {
  if (options.signal?.aborted) throw new DOMException("Consulta cancelada", "AbortError");
  if (options.method && options.method !== "GET") throw new Error("A demonstração estática permite somente consultas.");
  const url = new URL(path, "https://demo.invalid");
  const route = url.pathname;
  const machine = snapshot.machine;
  const machinePath = `/cncs/${machine.id}`;
  let result;
  if (route === "/cncs" || route === "/cncs/statuses") result = [machine];
  else if (route === machinePath || route === `${machinePath}/status`) result = machine;
  else if (route === `${machinePath}/failure-distribution`) {
    const days = Number(url.searchParams.get("days") || 30);
    if (!Number.isInteger(days) || days < 1 || days > 90) throw new Error("Período inválido.");
    result = { machine_id: machine.id, code: machine.code, ...summarizeFailures(snapshot.readings, days, snapshot.as_of) };
  } else if (route === "/cncs/history" || route === `${machinePath}/history`) {
    const page = Math.max(1, Number(url.searchParams.get("page") || 1));
    const limit = Math.min(500, Math.max(1, Number(url.searchParams.get("limit") || 50)));
    const start = url.searchParams.has("start") ? Date.parse(url.searchParams.get("start")) : -Infinity;
    const end = Math.min(Date.parse(url.searchParams.get("end") || snapshot.as_of), Date.parse(snapshot.as_of));
    const id = url.searchParams.get("machine_id");
    const rows = snapshot.readings.filter((row) => (!id || row.machine_id === id) && Date.parse(row.timestamp) >= start && Date.parse(row.timestamp) <= end);
    result = { items: rows.slice((page - 1) * limit, page * limit), total: rows.length, page, limit };
  } else if (route === `${machinePath}/utilization`) result = snapshot.utilization;
  else if (route === "/devices" || route === `${machinePath}/incidents`) result = [];
  else throw new Error("Esta função exige a API; não está disponível na demonstração estática.");
  return structuredClone(result);
}
