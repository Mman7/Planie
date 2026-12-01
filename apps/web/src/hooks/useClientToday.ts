import { startTransition, useEffect, useState } from "react";
import { format } from "date-fns";

export function useClientToday() {
  const [today, setToday] = useState<string | null>(null);

  useEffect(() => {
    startTransition(() => {
      setToday(format(new Date(), "yyyy-MM-dd"));
    });
  }, []);

  return today;
}
