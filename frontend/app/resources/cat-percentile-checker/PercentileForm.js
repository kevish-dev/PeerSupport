"use client";

import { useState } from "react";
import { catSections, compareCatPercentiles } from "../../../lib/catPercentileCutoffs.mjs";

export default function PercentileForm() {
  const [results, setResults] = useState(null);
  const [error, setError] = useState(false);

  function checkPercentiles(event) {
    event.preventDefault();
    const comparison = compareCatPercentiles(Object.fromEntries(catSections.map(({ key }) => [
      key, event.currentTarget.elements.namedItem(`percentile-${key}`).value,
    ])));
    setResults(comparison);
    setError(comparison === null);
  }

  return (
    <div className="mt-4 rounded-xl border border-gray-200 p-5 sm:p-6">
      <form onSubmit={checkPercentiles} onInput={() => { setResults(null); setError(false); }}>
        <fieldset aria-describedby="percentile-instructions">
          <legend className="font-semibold text-gray-900">Your CAT percentiles</legend>
          <p id="percentile-instructions" className="text-sm text-gray-600">Enter four percentiles from 0 to 100. The checker runs in your browser.</p>
          <div className="mt-3 grid grid-cols-2 gap-3 sm:grid-cols-4">
            {catSections.map(({ key, label }) => (
              <label key={key} className="text-sm font-semibold text-gray-900">
                {label}
                <input id={`percentile-${key}`} type="number" min="0" max="100" step="any" inputMode="decimal" required
                  className="mt-1 block w-full rounded-md border border-gray-300 px-3 py-2 font-normal" />
              </label>
            ))}
          </div>
        </fieldset>
        <button type="submit" className="mt-4 rounded-lg bg-[#5061E4] px-4 py-2 font-semibold text-white hover:bg-[#4453cc]">Compare percentiles</button>
      </form>
      <div role="status">
        {error && <p className="mt-4 text-red-700">Enter a valid percentile for all four fields.</p>}
        {results && (
          <ul className="mt-4 divide-y divide-gray-200">
            {results.map(({ school, belowMinimum }) => (
              <li key={school} className="py-2">
                <strong>{school}</strong>
                <p>{belowMinimum.length
                  ? `Below the published minimum for ${belowMinimum.map(({ label, minimum }) => `${label} (minimum ${minimum})`).join(", ")}.`
                  : "Meets all four published percentile minimums."}</p>
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  );
}
