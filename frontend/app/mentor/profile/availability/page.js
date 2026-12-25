"use client";
import RouteSkeleton from "../../../../components/shared/RouteSkeleton";
import { useEffect } from "react";
import { useRouter } from "next/navigation";

export default function OldAvailabilityRedirect() {
  const router = useRouter();
  useEffect(() => { router.replace("/mentor/availability"); }, [router]);
  return <RouteSkeleton nested />;
}
