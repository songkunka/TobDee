import { TobDeeMark } from '@/components/selling-replica/components/Icons';

export default function GlobalLoading() {
  return (
    <div
      className="flex min-h-screen flex-col items-center justify-center px-4 text-[#1d2b26]"
      style={{
        background:
          'radial-gradient(circle at 50% 35%, #ffffff 0%, #fafcfb 52%, #e6efeb 100%)',
      }}
    >
      <div className="flex flex-col items-center gap-3">
        <div className="animate-pulse">
          <TobDeeMark size={40} />
        </div>
        <p className="text-xs font-medium text-[#4b6359]">กำลังโหลด...</p>
      </div>
    </div>
  );
}
