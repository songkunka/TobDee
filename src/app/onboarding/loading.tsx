import { TobDeeWordmark } from '@/components/selling-replica/components/Icons';

export default function LoginLoading() {
  return (
    <div
      className="flex min-h-screen flex-col items-center px-4 py-6 text-[#1d2b26]"
      style={{
        fontFamily:
          'var(--font-noto-sans-thai), "Google Sans", "Noto Sans Thai", system-ui, -apple-system, sans-serif',
        background:
          'radial-gradient(circle at 50% 35%, #ffffff 0%, #fafcfb 52%, #e6efeb 100%)',
      }}
    >
      <header className="flex w-full justify-center pt-2">
        <TobDeeWordmark />
      </header>

      <main className="my-auto w-full max-w-[400px] py-8 pb-10">
        <section className="w-full rounded-[24px] border border-[#d4e3dc] bg-white px-7 py-8 shadow-[0_14px_36px_rgba(29,43,38,0.08)]">
          <div className="animate-pulse space-y-4">
            <div className="h-7 w-44 rounded-lg bg-[#e6efeb]" />
            <div className="h-4 w-56 rounded bg-[#f2f8f5]" />
            <div className="space-y-2.5 pt-2">
              <div className="h-11 w-full rounded-full bg-[#f2f8f5]" />
              <div className="h-11 w-full rounded-full bg-[#f2f8f5]" />
              <div className="h-11 w-full rounded-full bg-[#f2f8f5]" />
              <div className="h-11 w-full rounded-full bg-[#e6efeb]" />
            </div>
          </div>
        </section>
      </main>
    </div>
  );
}
