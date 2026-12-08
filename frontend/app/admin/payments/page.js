import { Suspense } from "react";
import FinanceWorkspace from "../../../components/admin/finance/FinanceWorkspace";

export default function AdminFinancePage() {
  return (
    <Suspense fallback={<p role="status" className="text-sm text-zinc-500">Loading finance…</p>}>
      <FinanceWorkspace />
    </Suspense>
  );
}
