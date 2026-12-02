"use client";

import { useEffect, useState } from "react";
import { useUi } from "@/components/lang-provider";
import type { Day, OpeningHours } from "@/lib/listings";
import { lomeMoment } from "@/lib/opening";
import { OpeningHoursTable } from "../../listing-extras";

/**
 * The listing's week, all seven days, today highlighted. Today is worked
 * out in the browser (Lomé time), so that a page kept offline (ADR-022)
 * still marks the right day.
 */
export function WeekHours({ hours }: { hours: OpeningHours }) {
  const ui = useUi();
  const [today, setToday] = useState<Day | null>(null);
  useEffect(() => {
    const update = () => setToday(lomeMoment(new Date()).day);
    update();
    const timer = setInterval(update, 60_000);
    return () => clearInterval(timer);
  }, []);
  return (
    <OpeningHoursTable
      hours={hours}
      days={ui.days}
      closed={ui.closedDay}
      caption={ui.hoursCaption}
      time={ui.time}
      today={today}
      todayLabel={ui.today}
      unknown={ui.hoursUnknown}
    />
  );
}
