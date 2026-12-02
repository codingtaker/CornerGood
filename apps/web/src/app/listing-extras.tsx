import {
  DAY_LABELS,
  DAYS,
  type Day,
  type ListedService,
  type OpeningHours,
} from "@/lib/listings";

/** "08:00" → "8 h", "14:30" → "14 h 30", as written in Lomé. */
export function frenchTime(time: string): string {
  const [hours, minutes] = time.split(":");
  return `${Number(hours)} h${minutes === "00" ? "" : ` ${minutes}`}`;
}

/**
 * The week, day by day. Days not said are left out, unless `unknown` names
 * them (the public page shows all seven). `today` stands out, with its
 * label; closed and unknown days are greyed.
 */
export function OpeningHoursTable({
  hours,
  days: dayLabels = DAY_LABELS,
  closed = "Fermé",
  caption = "Horaires d'ouverture",
  time = frenchTime,
  today = null,
  todayLabel = "Aujourd'hui",
  unknown,
}: {
  hours: OpeningHours;
  days?: Record<Day, string>;
  closed?: string;
  caption?: string;
  time?: (time: string) => string;
  today?: Day | null;
  todayLabel?: string;
  unknown?: string;
}) {
  const days = unknown ? DAYS : DAYS.filter((day) => hours[day] !== undefined);
  return (
    <table className="w-full text-left text-sm">
      <caption className="sr-only">{caption}</caption>
      <tbody>
        {days.map((day) => {
          const ranges = hours[day];
          const isToday = day === today;
          const text =
            ranges === undefined
              ? unknown
              : ranges.length === 0
                ? closed
                : ranges
                    .map(([from, to]) => `${time(from)} – ${time(to)}`)
                    .join(", ");
          const quiet = ranges === undefined || ranges.length === 0;
          return (
            <tr
              key={day}
              aria-current={isToday ? "date" : undefined}
              className={`border-b border-line last:border-0 ${
                isToday ? "bg-brand/10" : ""
              }`}
            >
              <th
                scope="row"
                className={`py-2 pr-3 pl-2 align-top ${
                  isToday ? "font-semibold text-brown" : "font-medium"
                }`}
              >
                {dayLabels[day]}
                {isToday && (
                  <span className="ml-2 rounded-full bg-brand/15 px-1.5 py-0.5 text-[0.6875rem] font-medium text-accent">
                    {todayLabel}
                  </span>
                )}
              </th>
              <td
                className={`py-2 pr-2 text-right tabular-nums ${
                  quiet ? "text-muted" : isToday ? "font-semibold" : ""
                }`}
              >
                {text}
              </td>
            </tr>
          );
        })}
      </tbody>
    </table>
  );
}

export function ServicesList({ services }: { services: ListedService[] }) {
  return (
    <ul className="flex flex-col gap-1">
      {services.map((service) => (
        <li key={service.id}>
          <span className="font-medium">{service.name}</span>
          {service.details && (
            <span className="text-muted"> : {service.details}</span>
          )}
        </li>
      ))}
    </ul>
  );
}
