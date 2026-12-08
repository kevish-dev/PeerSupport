"use client";

import { useEffect } from "react";
import { reportBrowserException } from "../components/observability/reportBrowserException";

export default function ErrorPage({ error, reset }) {
  useEffect(() => {
    reportBrowserException(error, "react_boundary");
  }, [error]);

  return (
    <main className="mx-auto max-w-xl px-6 py-24 text-center">
      <h1 className="text-2xl font-bold text-gray-900">Something went wrong</h1>
      <p className="mt-3 text-gray-600">This page couldn’t finish loading.</p>
      <button type="button" onClick={reset}
        className="mt-6 rounded-lg bg-[#5061E4] px-5 py-2.5 font-semibold text-white hover:bg-[#4453cc]">
        Try again
      </button>
    </main>
  );
}
