export function ReaderSkeleton() {
  return (
    <div className="flex min-h-dvh flex-col bg-background">
      <div className="border-b px-4 py-4">
        <div className="mx-auto h-9 max-w-3xl animate-pulse rounded-md bg-muted" />
      </div>
      <div className="mx-auto w-full max-w-[42rem] flex-1 space-y-3 px-5 py-10">
        <div className="h-10 w-2/3 animate-pulse rounded bg-muted" />
        <div className="h-4 w-full animate-pulse rounded bg-muted" />
        <div className="h-4 w-11/12 animate-pulse rounded bg-muted" />
        <div className="h-4 w-4/5 animate-pulse rounded bg-muted" />
      </div>
    </div>
  );
}
