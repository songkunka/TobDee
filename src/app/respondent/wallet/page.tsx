"use client";

import React, { useEffect, useState } from "react";
import { Loading, LoadError } from '@/components/profile-ui/WorkspaceUI';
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

  if (loading) return <Loading />;
  if (!wallet) return <LoadError label="รางวัลทดลอง" />;

  const withdrawals = wallet.withdrawals;
  return (
    <div className="space-y-6">
      <h1>รางวัลทดลอง (Sandbox)</h1>
      <section className="td-panel space-y-2">
        <h2>ยอดทดลอง</h2>
        <p className="text-2xl font-bold">{(wallet.availableSatang / 100).toFixed(2)} บาท</p>
        <p className="td-muted">ยอดนี้ใช้ทดสอบระบบเท่านั้น ยังรับ โอน หรือถอนเป็นเงินจริงไม่ได้</p>
      </section>
      <section className="space-y-3">
        <h2>ประวัติคำขอถอนเงินทดลอง</h2>
        {withdrawals.length === 0 ? (
          <div className="rounded-2xl border border-[var(--tb-border)] bg-[var(--tb-surface)] p-6 text-center text-sm text-[var(--tb-text-secondary)]">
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
                    ยอดทดลอง {(w.amount_satang / 100).toFixed(2)} ฿
                  </p>
                  <p className="text-sm text-[var(--tb-text-secondary)]">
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
