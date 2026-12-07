"use client";

import { useState, type FormEvent, type ReactNode } from "react";
import { Icon } from "@/components/icon";
import { useT } from "@/components/lang-provider";
import type { Translate } from "@/lib/ui-text";
import { Badge, Panel } from "../admin-ui";

export interface CatalogueServiceEntry {
  id: string;
  name: string;
  slug: string;
  isActive: boolean;
  listings: number;
}

export interface CatalogueCategory {
  id: string;
  parentId: string | null;
  name: string;
  slug: string;
  applicableTo: "BUSINESS" | "COMMUNITY";
  isActive: boolean;
  listings: number;
  children: CatalogueCategory[];
  services: CatalogueServiceEntry[];
}

const BASE = "/api/v1/admin/catalogue";

/**
 * Sends one change of the catalogue. The API answers with the whole
 * catalogue, or with the reason it refuses (a twin name, a category still
 * used by listings).
 */
async function send(
  method: "POST" | "PATCH",
  url: string,
  body: Record<string, unknown>,
  t: Translate,
): Promise<{ categories: CatalogueCategory[] } | { error: string }> {
  try {
    const response = await fetch(url, {
      method,
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    });
    const answer = (await response.json().catch(() => ({}))) as {
      categories?: CatalogueCategory[];
      message?: string;
      fields?: Record<string, string>;
    };
    if (response.ok && answer.categories) {
      return { categories: answer.categories };
    }
    const field = answer.fields ? Object.values(answer.fields)[0] : null;
    return {
      error:
        answer.message && field && answer.message.startsWith("Vérifiez")
          ? `${answer.message} ${field}`
          : (answer.message ??
            t(
              "Une erreur est survenue. Réessayez.",
              "Something went wrong. Try again.",
            )),
    };
  } catch {
    return {
      error: t(
        "Connexion impossible. Vérifiez votre réseau et réessayez.",
        "Cannot connect. Check your network and try again.",
      ),
    };
  }
}

/**
 * The catalogue of categories, subcategories and services (UC12, ADR-083).
 * The administrator adds, renames, reorders and switches entries on and off;
 * nothing is deleted, so old listings keep their words. A moderator reads it.
 */
export function CatalogueEditor({
  initial,
  admin,
}: {
  initial: CatalogueCategory[];
  admin: boolean;
}) {
  const t = useT();
  const [categories, setCategories] = useState(initial);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  /** Runs one change; returns true when the API took it. */
  async function change(
    method: "POST" | "PATCH",
    path: string,
    body: Record<string, unknown>,
  ): Promise<boolean> {
    setBusy(true);
    setError(null);
    const result = await send(method, BASE + path, body, t);
    setBusy(false);
    if ("error" in result) {
      setError(result.error);
      return false;
    }
    setCategories(result.categories);
    return true;
  }

  return (
    <div className="flex flex-col gap-6">
      {error && (
        <p role="alert" className="notice-error">
          {error}
        </p>
      )}
      {admin && (
        <Panel title={t("Nouvelle catégorie", "New category")}>
          <NewCategoryForm
            busy={busy}
            onSubmit={(name, applicableTo) =>
              change("POST", "/categories", { name, applicableTo })
            }
          />
        </Panel>
      )}
      {categories.map((category, index) => (
        <Panel
          key={category.id}
          title={category.name}
          aside={
            <span className="flex flex-wrap items-center gap-1">
              <Badge tone="accent">
                {category.applicableTo === "BUSINESS"
                  ? t("Entreprises", "Businesses")
                  : t("Communauté", "Community")}
              </Badge>
              <Listings count={category.listings} t={t} />
              {!category.isActive && (
                <Badge>{t("Désactivée", "Switched off")}</Badge>
              )}
            </span>
          }
        >
          {admin && (
            <EntryActions
              name={category.name}
              isActive={category.isActive}
              busy={busy}
              first={index === 0}
              last={index === categories.length - 1}
              onRename={(name) =>
                change("PATCH", `/categories/${category.id}`, { name })
              }
              onToggle={() =>
                change("PATCH", `/categories/${category.id}`, {
                  isActive: !category.isActive,
                })
              }
              onMove={(direction) =>
                change("POST", `/categories/${category.id}/move`, {
                  direction,
                })
              }
            />
          )}

          <Section title={t("Sous-catégories", "Subcategories")}>
            {category.children.length === 0 && (
              <p className="text-sm text-muted">
                {t("Aucune sous-catégorie.", "No subcategory.")}
              </p>
            )}
            <ul className="flex flex-col divide-y divide-foreground/10">
              {category.children.map((child, childIndex) => (
                <Row
                  key={child.id}
                  name={child.name}
                  slug={child.slug}
                  listings={child.listings}
                  isActive={child.isActive}
                  t={t}
                >
                  {admin && (
                    <EntryActions
                      name={child.name}
                      isActive={child.isActive}
                      busy={busy}
                      first={childIndex === 0}
                      last={childIndex === category.children.length - 1}
                      onRename={(name) =>
                        change("PATCH", `/categories/${child.id}`, { name })
                      }
                      onToggle={() =>
                        change("PATCH", `/categories/${child.id}`, {
                          isActive: !child.isActive,
                        })
                      }
                      onMove={(direction) =>
                        change("POST", `/categories/${child.id}/move`, {
                          direction,
                        })
                      }
                    />
                  )}
                </Row>
              ))}
            </ul>
            {admin && (
              <NameForm
                label={t("Nouvelle sous-catégorie", "New subcategory")}
                action={t("Ajouter", "Add")}
                busy={busy}
                onSubmit={(name) =>
                  change("POST", "/categories", {
                    name,
                    parentId: category.id,
                  })
                }
              />
            )}
          </Section>

          <Section title={t("Services", "Services")}>
            {category.services.length === 0 && (
              <p className="text-sm text-muted">
                {t("Aucun service.", "No service.")}
              </p>
            )}
            <ul className="flex flex-col divide-y divide-foreground/10">
              {category.services.map((service) => (
                <Row
                  key={service.id}
                  name={service.name}
                  slug={service.slug}
                  listings={service.listings}
                  isActive={service.isActive}
                  t={t}
                >
                  {admin && (
                    <EntryActions
                      name={service.name}
                      isActive={service.isActive}
                      busy={busy}
                      onRename={(name) =>
                        change("PATCH", `/services/${service.id}`, { name })
                      }
                      onToggle={() =>
                        change("PATCH", `/services/${service.id}`, {
                          isActive: !service.isActive,
                        })
                      }
                    />
                  )}
                </Row>
              ))}
            </ul>
            {admin && (
              <NameForm
                label={t("Nouveau service", "New service")}
                action={t("Ajouter", "Add")}
                busy={busy}
                onSubmit={(name) =>
                  change("POST", `/categories/${category.id}/services`, {
                    name,
                  })
                }
              />
            )}
          </Section>
        </Panel>
      ))}
    </div>
  );
}

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <div className="flex flex-col gap-2">
      <h3 className="text-sm font-semibold text-muted">{title}</h3>
      {children}
    </div>
  );
}

function Listings({ count, t }: { count: number; t: Translate }) {
  return (
    <Badge>
      {count === 0
        ? t("Aucune fiche", "No listing")
        : count === 1
          ? t("1 fiche", "1 listing")
          : t(`${count} fiches`, `${count} listings`)}
    </Badge>
  );
}

function Row({
  name,
  slug,
  listings,
  isActive,
  t,
  children,
}: {
  name: string;
  slug: string;
  listings: number;
  isActive: boolean;
  t: Translate;
  children?: ReactNode;
}) {
  return (
    <li className="flex flex-col gap-2 py-2">
      <div className="flex flex-wrap items-center gap-2">
        <span className={isActive ? "font-medium" : "font-medium text-muted"}>
          {name}
        </span>
        <code className="text-xs text-muted">{slug}</code>
        <Listings count={listings} t={t} />
        {!isActive && <Badge>{t("Désactivé", "Switched off")}</Badge>}
      </div>
      {children}
    </li>
  );
}

/** Rename, move up or down, switch off or on: what the administrator does. */
function EntryActions({
  name,
  isActive,
  busy,
  first,
  last,
  onRename,
  onToggle,
  onMove,
}: {
  name: string;
  isActive: boolean;
  busy: boolean;
  first?: boolean;
  last?: boolean;
  onRename: (name: string) => Promise<boolean>;
  onToggle: () => Promise<boolean>;
  onMove?: (direction: "up" | "down") => Promise<boolean>;
}) {
  const t = useT();
  const [renaming, setRenaming] = useState(false);

  if (renaming) {
    return (
      <NameForm
        label={t("Nouveau nom", "New name")}
        action={t("Renommer", "Rename")}
        initial={name}
        busy={busy}
        onSubmit={async (value) => {
          const done = await onRename(value);
          if (done) setRenaming(false);
          return done;
        }}
        onCancel={() => setRenaming(false)}
      />
    );
  }
  return (
    <div className="flex flex-wrap gap-2">
      <SmallButton
        onClick={() => setRenaming(true)}
        disabled={busy}
        label={t(`Renommer ${name}`, `Rename ${name}`)}
      >
        <Icon name="pencil" size={16} />
        {t("Renommer", "Rename")}
      </SmallButton>
      {onMove && (
        <>
          <SmallButton
            onClick={() => void onMove("up")}
            disabled={busy || first}
            label={t(`Monter ${name}`, `Move ${name} up`)}
          >
            ↑
          </SmallButton>
          <SmallButton
            onClick={() => void onMove("down")}
            disabled={busy || last}
            label={t(`Descendre ${name}`, `Move ${name} down`)}
          >
            ↓
          </SmallButton>
        </>
      )}
      <SmallButton
        onClick={() => void onToggle()}
        disabled={busy}
        label={
          isActive
            ? t(`Désactiver ${name}`, `Switch off ${name}`)
            : t(`Réactiver ${name}`, `Switch on ${name}`)
        }
      >
        {isActive ? t("Désactiver", "Switch off") : t("Réactiver", "Switch on")}
      </SmallButton>
    </div>
  );
}

function SmallButton({
  onClick,
  disabled,
  label,
  children,
}: {
  onClick: () => void;
  disabled?: boolean;
  label: string;
  children: ReactNode;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      aria-label={label}
      className="inline-flex min-h-10 items-center gap-1 rounded-lg border border-foreground/15 px-3 text-sm font-medium hover:bg-foreground/5 disabled:opacity-40"
    >
      {children}
    </button>
  );
}

function NameForm({
  label,
  action,
  initial = "",
  busy,
  onSubmit,
  onCancel,
}: {
  label: string;
  action: string;
  initial?: string;
  busy: boolean;
  onSubmit: (name: string) => Promise<boolean>;
  onCancel?: () => void;
}) {
  const t = useT();
  const [name, setName] = useState(initial);
  async function submit(event: FormEvent) {
    event.preventDefault();
    if (await onSubmit(name)) setName(initial);
  }
  return (
    <form
      method="post"
      onSubmit={(event) => void submit(event)}
      className="flex flex-wrap items-end gap-2"
    >
      <label className="flex min-w-48 flex-1 flex-col gap-1">
        <span className="text-sm font-medium">{label}</span>
        <input
          value={name}
          onChange={(event) => setName(event.target.value)}
          maxLength={60}
          required
          className="field"
        />
      </label>
      <button type="submit" disabled={busy} className="btn-secondary">
        {action}
      </button>
      {onCancel && (
        <button
          type="button"
          onClick={onCancel}
          className="min-h-10 px-3 text-sm font-medium text-muted"
        >
          {t("Annuler", "Cancel")}
        </button>
      )}
    </form>
  );
}

function NewCategoryForm({
  busy,
  onSubmit,
}: {
  busy: boolean;
  onSubmit: (
    name: string,
    applicableTo: "BUSINESS" | "COMMUNITY",
  ) => Promise<boolean>;
}) {
  const t = useT();
  const [name, setName] = useState("");
  const [applicableTo, setApplicableTo] = useState<"BUSINESS" | "COMMUNITY">(
    "BUSINESS",
  );
  async function submit(event: FormEvent) {
    event.preventDefault();
    if (await onSubmit(name, applicableTo)) setName("");
  }
  return (
    <form
      method="post"
      onSubmit={(event) => void submit(event)}
      className="flex flex-wrap items-end gap-2"
    >
      <label className="flex min-w-48 flex-1 flex-col gap-1">
        <span className="text-sm font-medium">{t("Nom", "Name")}</span>
        <input
          value={name}
          onChange={(event) => setName(event.target.value)}
          maxLength={60}
          required
          className="field"
        />
      </label>
      <label className="flex flex-col gap-1">
        <span className="text-sm font-medium">{t("Pour", "For")}</span>
        <select
          value={applicableTo}
          onChange={(event) =>
            setApplicableTo(event.target.value as "BUSINESS" | "COMMUNITY")
          }
          className="field"
        >
          <option value="BUSINESS">{t("Entreprises", "Businesses")}</option>
          <option value="COMMUNITY">{t("Communauté", "Community")}</option>
        </select>
      </label>
      <button type="submit" disabled={busy} className="btn-primary">
        {t("Ajouter", "Add")}
      </button>
    </form>
  );
}
