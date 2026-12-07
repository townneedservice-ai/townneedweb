export default function Loading() {
  return (
    <main className="grid min-h-screen place-items-center bg-white px-6">
      <div className="flex flex-col items-center" role="status" aria-label="Loading TownNeed">
        <img src="/logo.png" alt="TownNeed" className="h-auto w-[190px]" />
        <div className="mt-7 h-9 w-9 animate-spin rounded-full border-[3px] border-tn-blue-tint border-t-tn-blue" />
        <p className="mt-4 text-sm font-medium text-tn-muted">Loading TownNeed...</p>
      </div>
    </main>
  );
}
