import { ArtDrawing, avatarArt } from "@/components/category-art";

/**
 * The icon beside a listing's name, as its professional chose it: its photo
 * ('photo', when a photo can be shown), a CornerGood drawing ('art:<key>'),
 * or by default the drawing of its category.
 */
export function ListingIcon({
  avatar,
  category,
  photoUrl = null,
  size = 56,
  label,
}: {
  avatar: string | null;
  category: { slug: string; parentSlug?: string | null };
  /** The photo to show for 'photo'; without one, the drawing stands in. */
  photoUrl?: string | null;
  size?: number;
  label?: string;
}) {
  if (avatar === "photo" && photoUrl) {
    return (
      // A small round picture: no next/image optimisation for it.
      // eslint-disable-next-line @next/next/no-img-element
      <img
        src={photoUrl}
        alt={label ?? ""}
        width={size}
        height={size}
        data-avatar="photo"
        className="shrink-0 rounded-full border border-line bg-cream object-cover"
        style={{ width: size, height: size }}
      />
    );
  }
  return (
    <ArtDrawing
      art={avatarArt(avatar, category.slug, category.parentSlug)}
      size={size}
      label={label}
      className="shrink-0"
    />
  );
}
