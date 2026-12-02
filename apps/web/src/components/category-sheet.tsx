"use client";

import { useState } from "react";
import { CategoryArt } from "@/components/category-art";
import { Icon } from "@/components/icon";
import { PickerRow, PickerSheet } from "@/components/picker-sheet";
import { groupCategories } from "@/lib/categories";
import type { Category } from "@/lib/listings";

/** The words of the panel, in the language of the page using it. */
export interface CategorySheetText {
  title: string;
  back: string;
  close: string;
  /** "Toute la catégorie X" (search) or "X (autre)" (a listing's form). */
  whole: (name: string) => string;
  /** "12 choix". */
  choices: (count: number) => string;
  /** A first row that clears the choice (search only). */
  any?: string;
}

/**
 * A category in two steps, for people who seldom use apps: the first-level
 * categories with their drawings and how many choices each holds, then the
 * subcategories of the one tapped (ADR-065). The first-level category itself
 * is a choice too: first in a search ("the whole category"), last in a
 * listing's form ("other"). `value` and `onChoose` use the key given (id or
 * slug); "" is no choice.
 */
export function CategorySheet({
  categories,
  value,
  keyOf,
  text,
  wholeFirst,
  nameOf = (category) => category.name,
  onChoose,
  onClose,
}: {
  categories: Category[];
  value: string;
  keyOf: "id" | "slug";
  text: CategorySheetText;
  wholeFirst: boolean;
  nameOf?: (category: Category) => string;
  onChoose: (key: string) => void;
  onClose: () => void;
}) {
  const groups = groupCategories(categories);
  const selected = categories.find((c) => c[keyOf] === value) ?? null;
  // Opened on a subcategory: straight to its group.
  const [group, setGroup] = useState<string | null>(selected?.parentId ?? null);
  const current = groups.find((g) => g.category.id === group) ?? null;

  const wholeRow = current && (
    <PickerRow
      key="whole"
      picture={<CategoryArt slug={current.category.slug} size={36} />}
      label={text.whole(nameOf(current.category))}
      selected={value === current.category[keyOf]}
      onClick={() => onChoose(current.category[keyOf])}
    />
  );

  return (
    <PickerSheet
      title={current ? nameOf(current.category) : text.title}
      closeLabel={text.close}
      onClose={onClose}
      leading={
        current && (
          <button
            type="button"
            onClick={() => setGroup(null)}
            aria-label={text.back}
            className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full text-brown hover:bg-brand/10"
          >
            <Icon name="arrowLeft" size={22} />
          </button>
        )
      }
    >
      <ul className="divide-y divide-line">
        {current ? (
          <>
            {wholeFirst && wholeRow}
            {current.children.map((child) => (
              <PickerRow
                key={child.id}
                label={nameOf(child)}
                selected={value === child[keyOf]}
                onClick={() => onChoose(child[keyOf])}
              />
            ))}
            {!wholeFirst && wholeRow}
          </>
        ) : (
          <>
            {text.any !== undefined && (
              <PickerRow
                picture={
                  <span className="flex h-9 w-9 items-center justify-center rounded-full bg-cream text-accent">
                    <Icon name="list" size={18} />
                  </span>
                }
                label={text.any}
                selected={value === ""}
                onClick={() => onChoose("")}
              />
            )}
            {groups.map(({ category, children }) => {
              const holds =
                selected !== null &&
                (selected.id === category.id ||
                  selected.parentId === category.id);
              return (
                <PickerRow
                  key={category.id}
                  picture={<CategoryArt slug={category.slug} size={36} />}
                  label={nameOf(category)}
                  hint={
                    children.length > 0
                      ? text.choices(children.length + 1)
                      : undefined
                  }
                  selected={holds}
                  opens={children.length > 0}
                  onClick={() =>
                    children.length > 0
                      ? setGroup(category.id)
                      : onChoose(category[keyOf])
                  }
                />
              );
            })}
          </>
        )}
      </ul>
    </PickerSheet>
  );
}
