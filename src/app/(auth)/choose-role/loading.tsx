import { TobDeeMark } from '@/components/selling-replica/components/Icons';

export default function ChooseRoleLoading() {
  return (
    <div className="flex min-h-screen flex-col items-center justify-center bg-[#fafcfb] px-4 text-[#1d2b26]">
      <div className="w-full max-w-lg animate-pulse space-y-5 rounded-2xl border border-[#d4e3dc] bg-white p-8">
        <div className="flex justify-center">
          <TobDeeMark size={36} />
        </div>
        <div className="mx-auto h-6 w-52 rounded-lg bg-[#e6efeb]" />
        <div className="grid gap-3 sm:grid-cols-2">
          <div className="h-28 rounded-2xl bg-[#f2f8f5]" />
          <div className="h-28 rounded-2xl bg-[#f2f8f5]" />
        </div>
      </div>
    </div>
  );
}
