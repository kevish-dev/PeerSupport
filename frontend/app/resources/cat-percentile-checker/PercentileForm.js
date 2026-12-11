"use client";

import { useState } from "react";
import { catSections, compareCatPercentiles } from "../../../lib/catPercentileCutoffs.mjs";

import workspace from "../../../components/shared/Workspace.module.css";
import styles from "../../../components/public/Public.module.css";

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
    <div className={`${workspace.panel} ${workspace.panelPadding} ${styles.toolForm} mt-4`}>
      <form onSubmit={checkPercentiles} onInput={() => { setResults(null); setError(false); }}>
        <fieldset aria-describedby="percentile-instructions">
          <legend className="font-semibold text-[var(--ink)]">Your CAT percentiles</legend>
          <p id="percentile-instructions" className="text-sm text-[var(--muted)]">Enter four percentiles from 0 to 100. The checker runs in your browser.</p>
          <div className={`mt-3 ${workspace.workspaceSummary}`}>
            {catSections.map(({ key, label }) => (
              <label key={key} className="text-sm font-semibold text-[var(--ink)]">
                {label}
                <input name={`percentile-${key}`} type="number" min="0" max="100" step="any" inputMode="decimal" required
                  className="mt-1 block w-full font-normal" />
              </label>
            ))}
          </div>
        </fieldset>
        <button type="submit" className={`${workspace.primary} mt-4`}>Compare percentiles</button>
      </form>
      <div role="status">
        {error && <p className="mt-4 text-red-700">Enter a valid percentile for all four fields.</p>}
        {results && (
          <ul className="mt-4 divide-y divide-[var(--rule)]">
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
