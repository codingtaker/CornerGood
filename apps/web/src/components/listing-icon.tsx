import { ArtDrawing, avatarArt } from "@/components/category-art";

/**
 * The icon beside a listing's name, as its professional chose it: its cover
 * photo ('photo') or an imported image ('image') when it can be shown, a
 * CornerGood drawing ('art:<key>'), or by default its category's drawing.
 */
export function ListingIcon({
  avatar,
  category,
  photoUrl = null,
  imageUrl = null,
  size = 56,
  label,
}: {
  avatar: string | null;
  category: { slug: string; parentSlug?: string | null };
  /** The photo to show for 'photo'; without one, the drawing stands in. */
  photoUrl?: string | null;
  /** The imported image to show for 'image'; the same. */
  imageUrl?: string | null;
  size?: number;
  label?: string;
}) {
  const picture =
    avatar === "photo" ? photoUrl : avatar === "image" ? imageUrl : null;
  if (picture) {
    return (
      // A small round picture: no next/image optimisation for it.
      // eslint-disable-next-line @next/next/no-img-element
      <img
        src={picture}
        alt={label ?? ""}
        width={size}
        height={size}
        data-avatar={avatar ?? undefined}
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
