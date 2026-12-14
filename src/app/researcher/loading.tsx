export default function ResearcherLoading() {
  return (
    <div className="animate-pulse space-y-4 p-6">
      <div className="h-7 w-48 rounded-lg bg-[#e6efeb]" />
      <div className="h-4 w-72 rounded bg-[#f2f8f5]" />
      <div className="grid gap-4 pt-2 sm:grid-cols-2 lg:grid-cols-3">
        <div className="h-32 rounded-2xl border border-[#d4e3dc] bg-white" />
        <div className="h-32 rounded-2xl border border-[#d4e3dc] bg-white" />
        <div className="h-32 rounded-2xl border border-[#d4e3dc] bg-white" />
      </div>
    </div>
  );
}
