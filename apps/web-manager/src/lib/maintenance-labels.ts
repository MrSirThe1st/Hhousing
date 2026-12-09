import type { MaintenancePriority, MaintenanceStatus } from "@hhousing/domain";

export const MAINTENANCE_STATUS_LABELS: Record<MaintenanceStatus, string> = {
  open: "Ouverte",
  in_progress: "En cours",
  resolved: "Résolue",
  cancelled: "Annulée"
};

export const MAINTENANCE_PRIORITY_LABELS: Record<MaintenancePriority, string> = {
  low: "Basse",
  medium: "Moyenne",
  high: "Haute",
  urgent: "Urgente"
};

export function maintenanceStatusLabel(status: string): string {
  return MAINTENANCE_STATUS_LABELS[status as MaintenanceStatus] ?? status;
}

export function maintenancePriorityLabel(priority: string): string {
  return MAINTENANCE_PRIORITY_LABELS[priority as MaintenancePriority] ?? priority;
}
