import {GL_PAGE} from '@/src/goldline-ui';

// Drawn from the Settings page itself (full page width, PageHeader, Profile on the left,
// Appearance on the right from xl), so opening Settings from the avatar menu glides in.
function Bar({className = ''}: {className?: string}) {
  return <div aria-hidden className={`skel-bone rounded-md ${className}`} />;
}

function Head({w}: {w: string}) {
  return (
    <div className="mb-3 flex flex-col gap-1.5">
      <Bar className="h-4 w-24" />
      <Bar className={`h-3.5 max-w-full ${w}`} />
    </div>
  );
}

export default function Loading() {
  return (
    <div className={`skel-shell ${GL_PAGE}`} role="status" aria-busy="true" aria-label="Loading settings">
      <div className="flex items-center gap-3.5">
        <Bar className="size-11 rounded-xl" />
        <div className="flex flex-col gap-2">
          <Bar className="h-6 w-32" />
          <Bar className="h-3.5 w-72 max-w-full" />
        </div>
      </div>
      <div className="grid items-start gap-x-6 gap-y-8 xl:grid-cols-[minmax(0,1.1fr)_minmax(0,1fr)]">
        <div>
          <Head w="w-96" />
          <div className="flex flex-col gap-6 rounded-xl border bg-card p-5 sm:p-6">
            <div className="flex flex-col items-start gap-5 sm:flex-row sm:items-center">
              <Bar className="size-[88px] shrink-0 rounded-full" />
              <div className="flex flex-1 flex-col gap-3">
                <Bar className="h-5 w-48" />
                <Bar className="h-3.5 w-64 max-w-full" />
                <Bar className="h-8 w-56 rounded-lg" />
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
        <div>
          <Head w="w-72" />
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
    </div>
  );
}
