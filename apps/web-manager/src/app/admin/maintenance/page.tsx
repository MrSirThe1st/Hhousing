import { createMaintenanceRepositoryFromEnv } from "@hhousing/data-access";
import { MaintenanceAdminPanel } from "../../../components/maintenance-admin-panel";

export default async function AdminMaintenancePage(): Promise<React.ReactElement> {
  let snapshot = null;
  let loadError: string | null = null;

  try {
    const repo = createMaintenanceRepositoryFromEnv(process.env);
    snapshot = await repo.getSnapshot();
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    loadError =
      message === "MAINTENANCE_SCHEMA_UNAVAILABLE"
        ? "Migration 0082 non appliquée — le mode maintenance n'est pas encore disponible en base."
        : "Impossible de charger les réglages de maintenance.";
  }

  return (
    <div className="workspace-settings space-y-6">
      <div>
        <h2 className="text-2xl font-semibold text-[#010a19] dark:text-white">
          Mode maintenance
        </h2>
        <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
          Activez une maintenance globale ou par marque sans redéployer. Les
          administrateurs plateforme conservent l&apos;accès à /admin et /login.
        </p>
      </div>

      {loadError ? (
        <div className="rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-950 dark:border-amber-900/50 dark:bg-amber-950/30 dark:text-amber-100">
          {loadError}
        </div>
      ) : snapshot ? (
        <MaintenanceAdminPanel initialSnapshot={snapshot} />
      ) : null}
    </div>
  );
}
