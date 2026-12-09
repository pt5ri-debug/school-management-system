export function GlobalSearchForm({
  locale,
  placeholder,
  label,
}: {
  locale: string;
  placeholder: string;
  label: string;
}) {
  return (
    <form action={`/${locale}/admin/search`} method="get" className="flex min-w-0 flex-1 gap-2">
      <label className="sr-only" htmlFor="dashboard-search">
        {label}
      </label>
      <input
        id="dashboard-search"
        name="q"
        type="search"
        placeholder={placeholder}
        className="min-w-0 flex-1 rounded-xl border border-ink/15 bg-white px-3 py-2 text-sm outline-none focus:border-brand"
      />
      <button
        type="submit"
        className="rounded-xl bg-brand px-4 py-2 text-sm font-semibold text-white transition hover:bg-brand-dark"
      >
        {label}
      </button>
    </form>
  );
}
