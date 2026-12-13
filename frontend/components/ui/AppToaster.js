"use client";

import { Toaster } from "sonner";
import { CircleAlert, CircleCheck, Info, TriangleAlert, X } from "lucide-react";
import brand from "../../app/landingTheme.module.css";
import styles from "./AppToaster.module.css";

const mobileInset = "max(0.75rem, env(safe-area-inset-left), env(safe-area-inset-right))";

export default function AppToaster() {
  return (
    <Toaster
      position="top-right"
      className={`${brand.theme} ${styles.toaster}`}
      closeButton
      toastOptions={{ closeButtonAriaLabel: "Dismiss notification" }}
      mobileOffset={{ top: "max(0.75rem, env(safe-area-inset-top))", left: mobileInset, right: mobileInset }}
      icons={{
        success: <CircleCheck size={17} aria-hidden="true" />,
        error: <CircleAlert size={17} aria-hidden="true" />,
        info: <Info size={17} aria-hidden="true" />,
        warning: <TriangleAlert size={17} aria-hidden="true" />,
        close: <X size={16} aria-hidden="true" />,
      }}
    />
  );
}
