import UiIcon from "./ui-icon";

type EmptyKind = "empty" | "filtered" | "unavailable";

const defaults = {
  empty: { icon: "inbox", title: "Aucune donnée pour le moment" },
  filtered: { icon: "search", title: "Aucun résultat" },
  unavailable: { icon: "circle-alert", title: "Données indisponibles" }
} as const;

export default function EmptyState({ kind = "empty", title, description, children }: {
  kind?: EmptyKind;
  title?: string;
  description?: string;
  children?: React.ReactNode;
}) {
  return (
    <div className="hh-empty">
      <UiIcon name={defaults[kind].icon} className="size-7" />
      <strong>{title ?? defaults[kind].title}</strong>
      {description && <p>{description}</p>}
      {children}
    </div>
  );
}
