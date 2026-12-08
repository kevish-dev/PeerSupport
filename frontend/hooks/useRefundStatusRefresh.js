import { useEffect } from "react";

export default function useRefundStatusRefresh(active, refresh) {
  useEffect(() => {
    if (!active) return;

    let stopped = false;
    let timer;
    const check = async () => {
      try {
        if (document.visibilityState === "visible") await refresh();
      } finally {
        if (!stopped) timer = setTimeout(check, 15_000);
      }
    };

    timer = setTimeout(check, 15_000);
    return () => {
      stopped = true;
      clearTimeout(timer);
    };
  }, [active, refresh]);
}
