import {
  DAY_LABELS,
  DAYS,
  type ListedService,
  type OpeningHours,
} from "@/lib/listings";

/** "08:00" → "8 h", "14:30" → "14 h 30", as written in Lomé. */
export function frenchTime(time: string): string {
  const [hours, minutes] = time.split(":");
  return `${Number(hours)} h${minutes === "00" ? "" : ` ${minutes}`}`;
}

/** The week, day by day; days not said are left out. */
export function OpeningHoursTable({
  hours,
  days: dayLabels = DAY_LABELS,
  closed = "Fermé",
  caption = "Horaires d'ouverture",
  time = frenchTime,
}: {
  hours: OpeningHours;
  days?: Record<(typeof DAYS)[number], string>;
  closed?: string;
  caption?: string;
  time?: (time: string) => string;
}) {
  const days = DAYS.filter((day) => hours[day] !== undefined);
  return (
    <table className="w-full text-left text-sm">
      <caption className="sr-only">{caption}</caption>
      <tbody>
        {days.map((day) => {
          const ranges = hours[day] ?? [];
          return (
            <tr key={day} className="border-b border-line last:border-0">
              <th scope="row" className="py-1.5 pr-4 font-medium">
                {dayLabels[day]}
              </th>
              <td className="py-1.5">
                {ranges.length === 0
                  ? closed
                  : ranges
                      .map(([from, to]) => `${time(from)} – ${time(to)}`)
                      .join(", ")}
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
