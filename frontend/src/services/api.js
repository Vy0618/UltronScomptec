// Camada de acesso à API REST (FastAPI), configurada pelo .env do frontend.
import {
  machines,
  alerts,
  companies,
  units,
  sectors,
  devices,
  historyLog,
  recentEvents,
  utilizationSeries,
  getDashboardSummary,
} from "../data/mockData";
import { readingEvent } from "./telemetry";
import { loadMachines, loadMachineStatuses } from "./machineData";
import { resolveApiBase } from "./apiConfig";

const BASE_URL = resolveApiBase(
  import.meta.env.VITE_API_BASE_URL,
  window.location.protocol,
);
const SIMULATED_DELAY = 250;
export const USE_MOCKS = import.meta.env.VITE_USE_MOCKS === "true";
export const STATIC_DEMO = import.meta.env.VITE_STATIC_DEMO === "true";

function friendlyApiMessage(message) {
  if (!message) return "Não foi possível completar a solicitação.";
  const lower = message.toLowerCase();
  if (
    lower.includes("valid email") ||
    lower.includes("email address") ||
    lower.includes("@-sign")
  ) {
    return "Digite um e-mail válido, por exemplo nome@empresa.com.br.";
  }
  if (
    lower.includes("string should have at least 8 characters") ||
    lower.includes("at least 8")
  ) {
    return "A senha precisa ter pelo menos 8 caracteres.";
  }
  if (
    lower.includes("string should have at least 2 characters") ||
    lower.includes("at least 2")
  ) {
    return "O nome precisa ter pelo menos 2 caracteres.";
  }
  return message;
}

function mockResponse(data) {
  return new Promise((resolve) =>
    setTimeout(() => resolve(data), SIMULATED_DELAY),
  );
}

async function request(path, options = {}) {
  if (STATIC_DEMO) {
    const { staticDemoRequest } = await import("./staticDemo.js");
    return staticDemoRequest(path, options);
  }
  const token = localStorage.getItem("scomptec_access_token");
  const controller = new AbortController();
  const abort = () => controller.abort();
  const timer = setTimeout(abort, 10000);
  options.signal?.addEventListener("abort", abort, { once: true });
  if (options.signal?.aborted) abort();
  try {
    const response = await fetch(`${BASE_URL}${path}`, {
      ...options,
      signal: controller.signal,
      headers: {
        ...(options.body ? { "Content-Type": "application/json" } : {}),
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
        ...options.headers,
      },
    });
    if (!response.ok) {
      let message = "Não foi possível completar a solicitação.";
      try {
        const payload = await response.json();
        if (typeof payload.detail === "string") {
          message = payload.detail;
        } else if (Array.isArray(payload.detail) && payload.detail.length) {
          message = payload.detail
            .map((item) => item.msg)
            .filter(Boolean)
            .join(" ");
        }
      } catch {
        message = `API ${response.status}`;
      }
      const error = new Error(
        friendlyApiMessage(message || `API ${response.status}`),
      );
      error.status = response.status;
      throw error;
    }
    return response.status === 204 ? null : await response.json();
  } finally {
    clearTimeout(timer);
    options.signal?.removeEventListener("abort", abort);
  }
}

export const api = {
  getFailureDistribution: (id, days, options = {}) =>
    request(`/cncs/${encodeURIComponent(id)}/failure-distribution?days=${days}`, options),
  getMachineStatuses: (previous = [], options = {}) =>
    loadMachineStatuses((path) => request(path, options), previous),
  getMachineHistory: (id, params = {}, options = {}) =>
    request(
      `/cncs/${encodeURIComponent(id)}/history?${new URLSearchParams(params)}`,
      options,
    ),
  getFleetHistory: (params = {}, options = {}) =>
    request(`/cncs/history?${new URLSearchParams(params)}`, options),
  getMachineUtilization: (id, options = {}) =>
    request(`/cncs/${encodeURIComponent(id)}/utilization`, options),
  getMachineIncidents: (id) =>
    request(`/cncs/${encodeURIComponent(id)}/incidents`),
  me: () => request("/auth/me"),
  getAdminState: () => request("/admin/state"),
  deleteAdminUser: (id) =>
    request(`/admin/users/${encodeURIComponent(id)}`, { method: "DELETE" }),
  createAdminUser: (payload) =>
    request("/admin/users", { method: "POST", body: JSON.stringify(payload) }),
  updateAdminUser: (id, payload) =>
    request(`/admin/users/${encodeURIComponent(id)}`, {
      method: "PATCH",
      body: JSON.stringify(payload),
    }),
  createIncident: (payload) =>
    request("/admin/incidents", {
      method: "POST",
      body: JSON.stringify(payload),
    }),
  updateIncident: (id, payload) =>
    request(`/admin/incidents/${encodeURIComponent(id)}`, {
      method: "PATCH",
      body: JSON.stringify(payload),
    }),
  saveAdminRules: (payload) =>
    request("/admin/rules", { method: "PUT", body: JSON.stringify(payload) }),
  // --- Autenticação ---
  async login(email, password) {
    if (USE_MOCKS) return mockResponse({ token: "mock-token", email });
    const session = await request("/auth/login", {
      method: "POST",
      body: JSON.stringify({ email: email.trim(), password }),
    });
    localStorage.setItem("scomptec_access_token", session.access_token);
    localStorage.setItem("scomptec_user", JSON.stringify(session.user));
    return session;
  },
  async register(payload) {
    if (USE_MOCKS) return mockResponse({ success: true, ...payload });
    const session = await request("/auth/register", {
      method: "POST",
      body: JSON.stringify({
        ...payload,
        name: payload.name.trim(),
        email: payload.email.trim(),
      }),
    });
    localStorage.setItem("scomptec_access_token", session.access_token);
    localStorage.setItem("scomptec_user", JSON.stringify(session.user));
    return session;
  },

  // --- Empresas / Unidades ---
  async getCompanies() {
    return mockResponse(USE_MOCKS ? companies : []);
  },
  async getUnits(companyId) {
    return mockResponse(
      USE_MOCKS ? units.filter((u) => u.companyId === companyId) : [],
    );
  },
  async getSectors(unitId) {
    return mockResponse(
      USE_MOCKS ? sectors.filter((s) => s.unitId === unitId) : [],
    );
  },

  // --- Máquinas ---
  async getMachines(previous = []) {
    if (USE_MOCKS) return mockResponse(machines);
    return loadMachines(request, previous);
  },
  async getMachineById(id) {
    if (USE_MOCKS)
      return mockResponse(machines.find((m) => m.id === id) || null);
    const machines = await this.getMachines();
    return (
      machines.find(
        (machine) => machine.id === id || machine.backendId === id,
      ) || null
    );
  },
  async getDashboardSummary() {
    return getDashboardSummary(await this.getMachines());
  },
  async getUtilizationSeries() {
    return mockResponse(USE_MOCKS ? utilizationSeries : []);
  },

  // --- Alertas ---
  async getAlerts() {
    if (USE_MOCKS) return mockResponse(alerts);
    return (await this.getMachines())
      .filter((machine) =>
        [
          "ALARME",
          "EMERGENCIA",
          "SEM_COMUNICACAO",
          "DADOS_DESATUALIZADOS",
        ].includes(machine.status),
      )
      .map((machine) => ({
        id: machine.id,
        machineId: machine.id,
        machineName: machine.name,
        severity: machine.status,
        occurredAt: machine.stateSince,
      }));
  },

  // --- Histórico / Eventos ---
  async getHistory() {
    if (USE_MOCKS) return mockResponse(historyLog);
    return (await this.getMachines())
      .flatMap((machine) =>
        machine.readings.map((reading) => readingEvent(reading, machine)),
      )
      .sort((a, b) => Date.parse(b.occurredAt) - Date.parse(a.occurredAt));
  },
  async getRecentEvents() {
    return USE_MOCKS ? mockResponse(recentEvents) : this.getHistory();
  },

  // --- Dispositivos ---
  async getDevices() {
    if (USE_MOCKS) return mockResponse(devices);
    return request("/devices");
  },
};

export default api;
