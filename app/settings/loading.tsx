// Drawn from the Settings page itself (same width, header, Profile card, Appearance
// cards), so opening Settings from the avatar menu glides in instead of jumping.
function Bar({className = ''}: {className?: string}) {
  return <div aria-hidden className={`skel-bone rounded-md ${className}`} />;
}

export default function Loading() {
  return (
    <div className="skel-shell mx-auto flex w-full max-w-3xl flex-col gap-10 px-4 py-8 md:px-6 md:py-10" role="status" aria-busy="true" aria-label="Loading settings">
      <div className="flex flex-col gap-2">
        <Bar className="h-8 w-36" />
        <Bar className="h-4 w-72" />
      </div>
      <div className="flex flex-col gap-3">
        <Bar className="h-4 w-20" />
        <Bar className="h-3.5 w-80 max-w-full" />
        <div className="flex flex-col gap-6 rounded-xl border bg-card p-5 sm:p-6">
          <div className="flex flex-col items-start gap-5 sm:flex-row sm:items-center">
            <Bar className="size-[88px] shrink-0 rounded-full" />
            <div className="flex flex-1 flex-col gap-3">
              <Bar className="h-5 w-48" />
              <Bar className="h-3.5 w-64 max-w-full" />
              <Bar className="h-8 w-32 rounded-lg" />
            </div>
          </div>
          <div className="h-px bg-border" />
          <div className="flex flex-col gap-2">
            <Bar className="h-3.5 w-24" />
            <Bar className="h-10 w-full max-w-md rounded-lg" />
            <Bar className="h-3 w-72 max-w-full" />
          </div>
        </div>
      </div>
      <div className="flex flex-col gap-3">
        <Bar className="h-4 w-28" />
        <Bar className="h-3.5 w-72 max-w-full" />
        <div className="grid grid-cols-3 gap-3 rounded-xl border bg-card p-4 sm:p-5">
          {[0, 1, 2].map((i) => (
            <div key={i} className="flex flex-col gap-2 rounded-xl border p-2">
              <Bar className="aspect-[5/3] w-full rounded-lg" />
              <Bar className="h-3.5 w-16" />
              <Bar className="h-3 w-24 max-w-full" />
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
