export default function ScadaLoading() {
  return (
    <div className="space-y-6 animate-pulse" aria-busy="true" aria-label="Đang tải dữ liệu SCADA">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="space-y-2">
          <div className="h-5 w-44 rounded-full bg-muted" />
          <div className="h-8 w-80 max-w-full rounded-xl bg-muted" />
          <div className="h-4 w-96 max-w-full rounded-lg bg-muted/70" />
        </div>
        <div className="h-9 w-36 rounded-xl bg-muted" />
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {[1, 2, 3, 4].map((i) => (
          <div key={i} className="h-32 rounded-2xl border bg-card/60 p-4 space-y-3">
            <div className="h-4 w-24 rounded bg-muted" />
            <div className="h-7 w-32 rounded bg-muted" />
            <div className="h-2 w-full rounded bg-muted/70" />
          </div>
        ))}
      </div>

      <div className="h-80 rounded-2xl border bg-card/60" />
    </div>
  );
}
