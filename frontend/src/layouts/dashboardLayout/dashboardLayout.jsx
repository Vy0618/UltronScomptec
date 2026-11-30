import { useCallback, useState } from "react";
import { Outlet } from "react-router-dom";
import Sidebar from "../../components/sidebar/sidebar";
import Header from "../../components/header/header";
import Breadcrumb from "../../components/breadcrumb/breadcrumb";
import ToastCenter from "../../components/toastCenter/toastCenter";
import ConnectionNotice from "../../components/connectionNotice/connectionNotice";
import { usePreferences } from "../../services/preferences";
import { STATIC_DEMO } from "../../services/api";
import { STATIC_DEMO_DATE } from "../../services/staticDemo";

export default function DashboardLayout() {
  const preferences = usePreferences();
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const closeSidebar = useCallback(() => setSidebarOpen(false), []);

  return (
    <div
      data-theme={preferences.theme}
      data-reduce-motion={preferences.reduceMotion}
      className="dashboard-theme relative flex min-h-screen bg-base-bg font-sans text-text-primary selection:bg-accent/20 selection:text-accent-100"
    >
      {/* Glow highlight top background */}
      <div className="pointer-events-none fixed inset-x-0 top-0 h-96 bg-gradient-to-b from-accent/[0.04] via-transparent to-transparent" />

      <ToastCenter />
      <Sidebar open={sidebarOpen} onClose={closeSidebar} />

      <div inert={sidebarOpen} className="flex min-w-0 flex-1 flex-col">
        <Header onMenuClick={() => setSidebarOpen(true)} />
        <ConnectionNotice />
        <main className="relative mx-auto w-full max-w-7xl flex-1 px-3.5 py-4 sm:px-6 sm:py-6 lg:px-8 lg:py-8">
          <div className="mb-4 sm:mb-6">
            <Breadcrumb />
          </div>
          {STATIC_DEMO && <p className="mb-6 rounded-xl border border-accent/20 bg-accent/5 p-3 text-xs text-text-muted">Demonstração estática · Dados simulados da CNC-001 · Referência: {STATIC_DEMO_DATE} (Brasília). Histórico e gráficos usam a mesma base; não há conexão com a máquina.</p>}
          <Outlet />
        </main>
      </div>
    </div>
  );
}
