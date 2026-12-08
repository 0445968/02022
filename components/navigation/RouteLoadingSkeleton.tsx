/** A data-free route boundary. Never fetch sessions, staff details or private
 * content to render a loading state. Keeps the existing layout in place. */
export function RouteLoadingSkeleton(){
 return <div data-route-loading role="status" aria-live="polite" className="w-full min-w-0 space-y-4 px-3 py-4 sm:px-5">
  <span className="sr-only"><span lang="en">Loading page.</span> <span lang="es">Cargando página.</span></span>
  <div aria-hidden="true" className="space-y-4 motion-safe:animate-pulse">
   <div className="h-6 w-36 max-w-full rounded-md bg-surface-muted"/>
   <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">{[0,1,2,3].map(i=><div key={i} className="h-16 rounded-xl border border-border bg-white p-3"><div className="h-3 w-2/3 rounded bg-surface-muted"/><div className="mt-3 h-5 w-1/3 rounded bg-surface-muted"/></div>)}</div>
   <div className="space-y-3 rounded-xl border border-border bg-white p-4">{[0,1,2,3,4].map(i=><div key={i} className="flex items-center gap-3"><div className="h-9 w-12 shrink-0 rounded-md bg-surface-muted"/><div className="min-w-0 flex-1 space-y-2"><div className="h-3 w-3/4 rounded bg-surface-muted"/><div className="h-2 w-1/3 rounded bg-surface-muted"/></div></div>)}</div>
  </div>
 </div>;
}
