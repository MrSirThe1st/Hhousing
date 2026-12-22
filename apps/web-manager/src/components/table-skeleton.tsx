type Layout = "list" | "detail" | "form" | "wizard" | "report" | "overview" | "messages" | "panel" | "rows";

function Rows({ count = 5 }: { count?: number }) {
  return (
    <div className="hh-table-frame divide-y divide-slate-100 dark:divide-slate-800">
      <div className="hidden h-10 bg-slate-50 md:block dark:bg-slate-800" />
      {Array.from({ length: count }, (_, index) => (
        <div key={index} className="flex min-h-14 items-center gap-6 p-4">
          <div className="h-4 w-1/3 rounded bg-slate-200" />
          <div className="hidden h-4 flex-1 rounded bg-slate-100 md:block" />
          <div className="ml-auto h-5 w-20 rounded-full bg-slate-200" />
        </div>
      ))}
    </div>
  );
}

function Panel({ fields = false }: { fields?: boolean }) {
  return (
    <div className="hh-card space-y-5">
      <div className="h-5 w-2/5 rounded bg-slate-200" />
      {Array.from({ length: 4 }, (_, i) => (
        <div className="space-y-2" key={i}>
          <div className="h-3 w-1/4 rounded bg-slate-200" />
          <div className={fields ? "h-11 rounded-lg bg-slate-100" : "h-4 w-2/3 rounded bg-slate-100"} />
        </div>
      ))}
    </div>
  );
}

export default function TableSkeleton({ layout = "list", title, inset = false }: {
  layout?: Layout;
  title?: string;
  /** The parent layout already provides workspace padding. */
  inset?: boolean;
} = {}) {
  const section = layout === "rows" || layout === "panel";
  const width = layout === "form" ? "workspace-form" : layout === "wizard" ? "workspace-workflow" : "";
  return (
    <div role="status" className={`min-w-0 space-y-6 ${inset || section ? "" : "workspace-page"} ${width}`}>
      <span className="sr-only">Chargement en cours</span>
      {title && <h1 className="text-2xl font-semibold">{title}</h1>}
      <div aria-hidden="true" className="hh-skeleton space-y-5 motion-safe:animate-pulse">
        {!title && !section && <div className="h-8 w-2/5 max-w-64 rounded bg-slate-200" />}
        {layout === "list" && <div className="h-11 w-full max-w-md rounded-lg bg-slate-100" />}
        {(layout === "overview" || layout === "report") && (
          <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
            {[0, 1, 2, 3].map(i => (
              <div key={i} className="hh-card space-y-3">
                <div className="h-4 w-2/3 rounded bg-slate-200" />
                <div className="h-8 w-1/2 rounded bg-slate-100" />
              </div>
            ))}
          </div>
        )}
        {layout === "form" ? <Panel fields /> : layout === "panel" ? <Panel /> : layout === "detail" ? (
          <div className="grid gap-5 lg:grid-cols-2"><Panel /><Rows /></div>
        ) : layout === "wizard" ? (
          <>
            <div className="h-12 rounded-lg bg-slate-100" />
            <div className="workspace-columns"><Panel fields /><Panel /></div>
          </>
        ) : layout === "messages" ? (
          <div className="grid gap-4 lg:grid-cols-[390px_1fr]"><Rows /><Panel /></div>
        ) : <Rows count={layout === "rows" ? 3 : 5} />}
      </div>
    </div>
  );
}
