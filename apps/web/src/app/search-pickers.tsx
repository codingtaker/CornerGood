"use client";

import { useState } from "react";
import { CategoryArt } from "@/components/category-art";
import { Icon } from "@/components/icon";
import { useUi } from "@/components/lang-provider";
import { PickerRow, PickerSheet } from "@/components/picker-sheet";
import { groupCategories } from "@/lib/categories";
import type { CatalogueService, Category, Commune } from "@/lib/listings";
import { categoryName } from "@/lib/ui-text";

/*
 * The choices of the search page as panels rising from the bottom, made for
 * people who seldom use apps: large rows, the category drawings, one step at
 * a time. A pill opens each panel; a choice closes it and searches.
 */

/** The pill: the choice's name in orange once made, its label until then. */
function PickerPill({
  label,
  chosen,
  onClick,
}: {
  label: string;
  chosen: string | null;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      aria-haspopup="dialog"
      onClick={onClick}
      className={`flex h-10 w-full min-w-0 items-center justify-between gap-1.5 rounded-full border pr-2.5 pl-3.5 text-sm font-medium ${
        chosen
          ? "border-accent bg-brand/10 text-accent"
          : "border-line bg-surface text-brown"
      }`}
    >
      <span className="sr-only">{label} : </span>
      <span className="truncate">{chosen ?? label}</span>
      <Icon
        name="chevronDown"
        size={16}
        className={chosen ? "shrink-0 text-accent" : "shrink-0 text-muted"}
      />
    </button>
  );
}

/**
 * The activity in two steps: the first-level categories with their
 * drawings, then the subcategories of the one tapped, with "the whole
 * category" first (ADR-065). `value` and `onChange` use slugs.
 */
export function CategoryPicker({
  categories,
  value,
  onChange,
}: {
  categories: Category[];
  value: string;
  onChange: (slug: string) => void;
}) {
  const ui = useUi();
  const [open, setOpen] = useState(false);
  const [group, setGroup] = useState<string | null>(null);
  const groups = groupCategories(categories);
  const selected = categories.find((c) => c.slug === value) ?? null;
  const parentOf = (category: Category) =>
    categories.find((c) => c.id === category.parentId) ?? null;
  const current = groups.find((g) => g.category.id === group) ?? null;

  function choose(slug: string) {
    setOpen(false);
    setGroup(null);
    onChange(slug);
  }
  function close() {
    setOpen(false);
    setGroup(null);
  }

  return (
    <>
      <PickerPill
        label={ui.search.activity}
        chosen={selected ? categoryName(ui, selected) : null}
        onClick={() => {
          // Reopened on a subcategory: straight to its group.
          setGroup(selected?.parentId ?? null);
          setOpen(true);
        }}
      />
      {open && (
        <PickerSheet
          title={
            current
              ? categoryName(ui, current.category)
              : ui.search.pickActivity
          }
          closeLabel={ui.search.close}
          onClose={close}
          leading={
            current && (
              <button
                type="button"
                onClick={() => setGroup(null)}
                aria-label={ui.search.back}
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
                <PickerRow
                  picture={
                    <CategoryArt slug={current.category.slug} size={36} />
                  }
                  label={ui.search.wholeCategory(
                    categoryName(ui, current.category),
                  )}
                  selected={value === current.category.slug}
                  onClick={() => choose(current.category.slug)}
                />
                {current.children.map((child) => (
                  <PickerRow
                    key={child.id}
                    label={child.name}
                    selected={value === child.slug}
                    onClick={() => choose(child.slug)}
                  />
                ))}
              </>
            ) : (
              <>
                <PickerRow
                  picture={
                    <span className="flex h-9 w-9 items-center justify-center rounded-full bg-cream text-accent">
                      <Icon name="list" size={18} />
                    </span>
                  }
                  label={ui.search.anyActivity}
                  selected={value === ""}
                  onClick={() => choose("")}
                />
                {groups.map(({ category, children }) => {
                  const holds =
                    selected !== null &&
                    (selected.id === category.id ||
                      parentOf(selected)?.id === category.id);
                  return (
                    <PickerRow
                      key={category.id}
                      picture={<CategoryArt slug={category.slug} size={36} />}
                      label={categoryName(ui, category)}
                      hint={
                        children.length > 0
                          ? ui.search.choices(children.length + 1)
                          : undefined
                      }
                      selected={holds}
                      opens={children.length > 0}
                      onClick={() =>
                        children.length > 0
                          ? setGroup(category.id)
                          : choose(category.slug)
                      }
                    />
                  );
                })}
              </>
            )}
          </ul>
        </PickerSheet>
      )}
    </>
  );
}

/** The commune, grouped by prefecture, "all of Greater Lomé" first. */
export function CommunePicker({
  communes,
  value,
  onChange,
}: {
  communes: Commune[];
  value: string;
  onChange: (slug: string) => void;
}) {
  const ui = useUi();
  const [open, setOpen] = useState(false);
  const selected = communes.find((c) => c.slug === value) ?? null;
  const prefectures = [...new Set(communes.map((c) => c.prefecture))];

  function choose(slug: string) {
    setOpen(false);
    onChange(slug);
  }

  return (
    <>
      <PickerPill
        label={ui.search.commune}
        chosen={selected?.name ?? null}
        onClick={() => setOpen(true)}
      />
      {open && (
        <PickerSheet
          title={ui.search.pickCommune}
          closeLabel={ui.search.close}
          onClose={() => setOpen(false)}
        >
          <ul className="divide-y divide-line">
            <PickerRow
              picture={
                <Icon name="map" size={22} className="shrink-0 text-accent" />
              }
              label={ui.search.allCommunes}
              selected={value === ""}
              onClick={() => choose("")}
            />
          </ul>
          {prefectures.map((prefecture) => (
            <section key={prefecture} aria-label={prefecture}>
              <h3 className="bg-cream px-4 py-1.5 text-xs font-medium tracking-wide text-muted uppercase">
                {prefecture}
              </h3>
              <ul className="divide-y divide-line">
                {communes
                  .filter((c) => c.prefecture === prefecture)
                  .map((commune) => (
                    <PickerRow
                      key={commune.slug}
                      picture={
                        <Icon
                          name="pin"
                          size={22}
                          className="shrink-0 text-accent"
                        />
                      }
                      label={commune.name}
                      selected={value === commune.slug}
                      onClick={() => choose(commune.slug)}
                    />
                  ))}
              </ul>
            </section>
          ))}
        </PickerSheet>
      )}
    </>
  );
}

/** A service of the chosen activity, "all services" first. */
export function ServicePicker({
  services,
  value,
  onChange,
}: {
  services: CatalogueService[];
  value: string;
  onChange: (slug: string) => void;
}) {
  const ui = useUi();
  const [open, setOpen] = useState(false);
  const selected = services.find((s) => s.slug === value) ?? null;

  function choose(slug: string) {
    setOpen(false);
    onChange(slug);
  }

  return (
    <>
      <PickerPill
        label={ui.search.service}
        chosen={selected?.name ?? null}
        onClick={() => setOpen(true)}
      />
      {open && (
        <PickerSheet
          title={ui.search.pickService}
          closeLabel={ui.search.close}
          onClose={() => setOpen(false)}
        >
          <ul className="divide-y divide-line">
            <PickerRow
              label={ui.search.allServices}
              selected={value === ""}
              onClick={() => choose("")}
            />
            {services.map((service) => (
              <PickerRow
                key={service.slug}
                picture={
                  <Icon
                    name="checkCircle"
                    size={20}
                    className="shrink-0 text-accent"
                  />
                }
                label={service.name}
                selected={value === service.slug}
                onClick={() => choose(service.slug)}
              />
            ))}
          </ul>
        </PickerSheet>
      )}
    </>
  );
}
