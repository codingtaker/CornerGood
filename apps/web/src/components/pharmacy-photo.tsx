import { Icon } from "@/components/icon";

/** The front of a pharmacy, or the green pharmacy sign when there is none. */
export function PharmacyPhoto({
  url,
  className,
}: {
  url: string | null;
  className: string;
}) {
  return url ? (
    // eslint-disable-next-line @next/next/no-img-element
    <img
      src={url}
      alt=""
      loading="lazy"
      decoding="async"
      className={`rounded-xl bg-line object-cover ${className}`}
    />
  ) : (
    <span
      className={`flex items-center justify-center rounded-xl bg-ok-bg text-ok ${className}`}
    >
      <Icon name="pharmacy" size={40} />
    </span>
  );
}
