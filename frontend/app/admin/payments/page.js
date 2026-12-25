import LoadingSkeleton from "../../../components/shared/LoadingSkeleton";
import { Suspense } from "react";
import FinanceWorkspace from "../../../components/admin/finance/FinanceWorkspace";

export default function AdminFinancePage() {
  return (
    <Suspense fallback={<LoadingSkeleton kind="finance" label="Loading finance" />}>
      <FinanceWorkspace />
    </Suspense>
  );
}
