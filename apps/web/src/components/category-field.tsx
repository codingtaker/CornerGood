"use client";

import { useId, useState, type ReactNode } from "react";
import { CategoryArt } from "@/components/category-art";
import { CategorySheet } from "@/components/category-sheet";
import { Icon } from "@/components/icon";
import { useT, useUi } from "@/components/lang-provider";
import type { Category } from "@/lib/listings";
import { categoryName } from "@/lib/ui-text";

/*
 * The category of a listing, in the professionals' forms: a large button showing the choice with
 * its drawing, which opens the two-step panel (CategorySheet). The chosen id
 * goes with the form in a hidden field named \`name\`.
 */
export function CategoryField({
  name,
  categories,
  defaultValue = "",
  error,
}: {
  name: string;
  /** The categories this listing may take (by its kind, ADR-065). */
  categories: Category[];
  defaultValue?: string;
  /** The field's error message, under it. */
  error?: ReactNode;
}) {
  const labelId = useId();
  const ui = useUi();
  const t = useT();
  const [value, setValue] = useState(defaultValue);
  const [open, setOpen] = useState(false);
  // A category of the other kind of listing (the kind changed) is no choice.
  const selected = categories.find((c) => c.id === value) ?? null;
  const parent = selected?.parentId
    ? (categories.find((c) => c.id === selected.parentId) ?? null)
    : null;

  return (
    <div className="flex flex-col gap-1">
      <span id={labelId} className="font-medium">
        {t("Catégorie", "Category")}
      </span>
      <button
        type="button"
        aria-labelledby={labelId}
        aria-haspopup="dialog"
        aria-describedby={selected ? `${labelId}-choice` : undefined}
        onClick={() => setOpen(true)}
        className="field flex min-h-14 items-center gap-3 text-left"
      >
        {selected ? (
          <CategoryArt
            slug={selected.slug}
            parentSlug={parent?.slug ?? null}
            size={36}
          />
        ) : (
          <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-cream text-accent">
            <Icon name="list" size={18} />
          </span>
        )}
        <span id={`${labelId}-choice`} className="flex min-w-0 flex-1 flex-col">
          {selected ? (
            <>
              <span className="truncate font-medium text-brown">
                {categoryName(ui, selected)}
              </span>
              {parent && (
                <span className="truncate text-sm text-muted">
                  {categoryName(ui, parent)}
                </span>
              )}
            </>
          ) : (
            <span className="text-muted">
              {t("Choisissez une catégorie", "Choose a category")}
            </span>
          )}
        </span>
        <span className="shrink-0 text-sm font-medium text-accent">
          {selected ? t("Changer", "Change") : t("Choisir", "Choose")}
        </span>
      </button>
      <input type="hidden" name={name} value={selected ? value : ""} />
      {error}
      {open && (
        <CategorySheet
          categories={categories}
          value={selected ? value : ""}
          keyOf="id"
          wholeFirst={false}
          nameOf={(category) => categoryName(ui, category)}
          text={{
            title: t("Choisir une catégorie", "Choose a category"),
            back: t("Retour aux catégories", "Back to the categories"),
            close: t("Fermer", "Close"),
            whole: (category) =>
              t(`${category} (autre)`, `${category} (other)`),
            choices: (count) =>
              t(
                `${count} choix`,
                `${count} ${count === 1 ? "choice" : "choices"}`,
              ),
          }}
          onChoose={(id) => {
            setValue(id);
            setOpen(false);
          }}
          onClose={() => setOpen(false)}
        />
      )}
    </div>
  );
}
