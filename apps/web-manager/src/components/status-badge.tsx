const tones = {
  positive: "bg-emerald-50 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-200",
  pending: "bg-amber-50 text-amber-800 dark:bg-amber-950 dark:text-amber-200",
  negative: "bg-red-50 text-red-800 dark:bg-red-950 dark:text-red-200",
  neutral: "bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-300"
};

export default function StatusBadge({ tone = "neutral", children }: {
  tone?: keyof typeof tones;
  children: React.ReactNode;
}) {
  return <span className={`hh-badge ${tones[tone]}`}>{children}</span>;
}
