"use client";

import React, { useEffect, useState } from "react";
import { StatusBadge } from "@/components/profile-ui/StatusBadge";
import { apiRequest } from "@/lib/api/client";

interface WithdrawalItem {
  id: string;
  amount_satang: number;
  fee_satang: number;
  status: string;
  created_at: string;
}

interface WalletResponse {
  currency: string;
  availableSatang: number;
  withdrawals: WithdrawalItem[];
  note: string;
}

export default function RespondentWalletPage() {
  const [loading, setLoading] = useState(true);
  const [wallet, setWallet] = useState<WalletResponse | null>(null);

  useEffect(() => {
    let cancelled = false;
    async function load() {
      const res = await apiRequest<WalletResponse>("/api/v1/respondent/wallet");
      if (cancelled) return;
      if (res.ok) {
        setWallet(res.data);
      }
      setLoading(false);
    }
    load();
    return () => {
      cancelled = true;
    };
  }, []);

  const availableBaht = ((wallet?.availableSatang ?? 0) / 100).toFixed(2);
  const withdrawals = wallet?.withdrawals ?? [];

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h1 className="text-xl font-bold">กระเป๋าเงิน &amp; ถอนเงิน (Sandbox)</h1>
          <p className="mt-0.5 text-xs text-[var(--tb-text-secondary)]">
            ยอด Reward และประวัติคำขอถอนเงินคำนวณจาก Double-Entry Ledger จริงในฐานข้อมูล
          </p>
        </div>
        <StatusBadge label="Sandbox Mode" tone="warning" />
      </div>

      <div className="grid gap-4 sm:grid-cols-2">
        <div className="rounded-2xl border border-[var(--tb-border)] bg-[var(--tb-surface)] p-6">
          <p className="text-xs text-[var(--tb-text-secondary)]">ยอดคงเหลือพร้อมถอน</p>
          <p className="mt-2 text-3xl font-bold">
            {loading ? "..." : `${availableBaht} ฿`}
          </p>
          <p className="mt-1 text-xs text-[var(--tb-text-secondary)]">
            ไม่ใช่เงินจริง — ยังไม่เชื่อมต่อระบบโอนเงิน PromptPay / ธนาคารจริง
          </p>
        </div>

        <div className="rounded-2xl border border-[var(--tb-border)] bg-[var(--tb-surface)] p-6">
          <p className="text-xs text-[var(--tb-text-secondary)]">สถานะช่องทางรับเงิน</p>
          <p className="mt-2 text-base font-semibold">ยังไม่เปิดรับโอนจริง (Not Configured)</p>
          <p className="mt-1 text-xs text-[var(--tb-text-secondary)]">
            เมื่อเชื่อมต่อ Payment Gateway และผ่าน e-KYC แล้ว จึงจะกดถอนเงินจริงได้
          </p>
        </div>
      </div>

      <section className="space-y-3">
        <h2 className="text-sm font-semibold">ประวัติคำขอถอนเงิน ({withdrawals.length})</h2>
        {loading ? (
          <div className="rounded-2xl border border-[var(--tb-border)] bg-[var(--tb-surface)] p-6 text-xs text-[var(--tb-text-secondary)]">
            กำลังโหลด...
          </div>
        ) : withdrawals.length === 0 ? (
          <div className="rounded-2xl border border-[var(--tb-border)] bg-[var(--tb-surface)] p-6 text-center text-xs text-[var(--tb-text-secondary)]">
            ยังไม่มีคำขอถอนเงิน
          </div>
        ) : (
          <div className="divide-y divide-[var(--tb-border)] rounded-2xl border border-[var(--tb-border)] bg-[var(--tb-surface)]">
            {withdrawals.map((w) => (
              <div
                key={w.id}
                className="flex items-center justify-between px-5 py-3.5 text-sm"
              >
                <div>
                  <p className="font-medium">
                    ถอน {(w.amount_satang / 100).toFixed(2)} ฿
                  </p>
                  <p className="text-xs text-[var(--tb-text-secondary)]">
                    {new Date(w.created_at).toLocaleDateString("th-TH")}
                  </p>
                </div>
                <StatusBadge label={w.status} tone="neutral" />
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
