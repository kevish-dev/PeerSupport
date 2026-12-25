"use client";

import LoadingSkeleton from "../../shared/LoadingSkeleton";
import { useEffect, useState } from "react";
import { adminApi } from "../../../lib/api";
import { CandlestickChart } from "../devclub/candlestick-chart";
import { border, muted, secondary } from "../bookings/bookingDisplay";

const titles = {
  payments: "Payment activity",
  payouts: "Completed payout activity",
};
const intervals = { day: "Daily", week: "Weekly", month: "Monthly" };

export default function FinanceCandles({ kind = "payments", from, to, period, revision }) {
  const key = [kind, from, to, period, revision].join("/");
  const [result, setResult] = useState(null);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    const controller = new AbortController();
    adminApi.getFinanceCandles({ kind, from, to, period, signal: controller.signal }).then(({ data }) => {
      if (!controller.signal.aborted) setResult({ key, data });
    }).catch(() => {
      if (!controller.signal.aborted) setResult({ key, error: true });
    });
    return () => controller.abort();
  }, [key, kind, from, to, period, attempt]);

  const current = result?.key === key ? result : null;
  const title = titles[kind];

  if (!current?.data?.candles?.length) {
    return (
      <section aria-label={title} className={`rounded-xl border bg-white p-4 dark:bg-zinc-900 ${border}`}>
        <h2 className="text-sm font-semibold">{title}</h2>
        {current?.error ? (
          <div role="alert" className={`mt-2 flex flex-wrap items-center gap-3 text-sm ${muted}`}>
            <p>Could not load finance activity.</p>
            <button type="button" className={secondary} onClick={() => { setResult(null); setAttempt((value) => value + 1); }}>Retry</button>
          </div>
        ) : current ? (
          <p role="status" className={`mt-2 text-sm ${muted}`}>No activity in this period.</p>
        ) : <LoadingSkeleton kind="chart" className="mt-2" label="Loading finance activity" />}
      </section>
    );
  }

  return (
    <section aria-label={title} className="min-w-0 space-y-2">
      <CandlestickChart
        key={key}
        title={title}
        description={`${intervals[current.data.interval]} · IST`}
        data={current.data.candles}
        valuePrefix="₹"
        showVolume={false}
        className="sm:max-w-none rounded-xl p-4 shadow-none dark:shadow-none"
      />
      <p className={`px-1 text-xs ${muted}`}>
        {kind === "payouts"
          ? "Running total of completed net payouts within the selected range."
          : "Running total of captured payments less confirmed Cashfree refunds within the selected range."} Only periods with activity are shown.
      </p>
    </section>
  );
}
