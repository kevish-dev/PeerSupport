import { border, muted } from "../bookings/bookingDisplay";

export function FinanceFacts({ facts }) {
  return (
    <dl className="grid grid-cols-2 gap-x-4 gap-y-3">
      {facts.filter(([, value]) => value !== undefined && value !== null && value !== "").map(([label, value]) => (
        <div key={label} className="min-w-0">
          <dt className={`text-xs ${muted}`}>{label}</dt>
          <dd className="mt-1 break-words text-sm font-medium">{value}</dd>
        </div>
      ))}
    </dl>
  );
}

export function References({ facts }) {
  return (
    <details className={`rounded-lg border px-3 py-2 ${border}`}>
      <summary className="cursor-pointer rounded text-sm font-semibold focus-visible:outline-2 focus-visible:outline-indigo-500">Technical references</summary>
      <dl className="mt-3 grid gap-x-4 gap-y-2.5 sm:grid-cols-2">
        {facts.filter(([, value]) => value).map(([label, value]) => (
          <div key={label} className="min-w-0">
            <dt className={`text-xs ${muted}`}>{label}</dt>
            <dd className="mt-0.5 break-all font-mono text-xs">{value}</dd>
          </div>
        ))}
      </dl>
    </details>
  );
}
