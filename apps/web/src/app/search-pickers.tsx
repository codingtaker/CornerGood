"use client";

import { useState } from "react";
import { CategorySheet } from "@/components/category-sheet";
import { Icon } from "@/components/icon";
import { useUi } from "@/components/lang-provider";
import { PickerRow, PickerSheet } from "@/components/picker-sheet";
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
      className={`flex h-10 max-w-[12rem] min-w-0 shrink-0 items-center justify-between gap-1.5 rounded-full border pr-2.5 pl-3.5 text-sm font-medium whitespace-nowrap ${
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
 * The activity in two steps (CategorySheet): the first-level categories
 * with their drawings, then the subcategories, "the whole category" first.
 * `value` and `onChange` use slugs.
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
  const selected = categories.find((c) => c.slug === value) ?? null;

  return (
    <>
      <PickerPill
        label={ui.search.activity}
        chosen={selected ? categoryName(ui, selected) : null}
        onClick={() => setOpen(true)}
      />
      {open && (
        <CategorySheet
          categories={categories}
          value={value}
          keyOf="slug"
          wholeFirst
          nameOf={(category) => categoryName(ui, category)}
          text={{
            title: ui.search.pickActivity,
            back: ui.search.back,
            close: ui.search.close,
            whole: ui.search.wholeCategory,
            choices: ui.search.choices,
            any: ui.search.anyActivity,
          }}
          onChoose={(slug) => {
            setOpen(false);
            onChange(slug);
          }}
          onClose={() => setOpen(false)}
        />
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
