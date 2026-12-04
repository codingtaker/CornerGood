import type {
  DraftLocationInput,
  ListingDetailsInput,
  ListingServiceInput,
} from './listing-input';

/*
 * A change to a published listing (ADR-008, ADR-023): the listing stays
 * public as it is, and the change waits in establishment_revisions until the
 * administrator decides. One revision waits at a time per listing; each part
 * the professional saves (details, location, services) is added to it,
 * replacing the same part sent before.
 *
 * A request to delete the published listing waits the same way, alone: it
 * replaces any change waiting, and no change can join it.
 */

export const REVISION_PARTS = ['details', 'location', 'services'] as const;
export type RevisionPart = (typeof REVISION_PARTS)[number];

export interface ProposedChanges {
  details?: ListingDetailsInput;
  location?: DraftLocationInput;
  services?: ListingServiceInput[];
  /** The professional asks for the listing to be deleted (archived). */
  deletion?: true;
}

/** As stored in proposed_changes (jsonb): dates as ISO strings. */
export function storedChanges(changes: ProposedChanges): string {
  return JSON.stringify(changes);
}

/** Back from proposed_changes; unknown parts are left out. */
export function readStoredChanges(json: unknown): ProposedChanges {
  const stored = (
    typeof json === 'string' ? JSON.parse(json) : (json ?? {})
  ) as Record<string, unknown>;
  const changes: ProposedChanges = {};
  if (stored.details) changes.details = stored.details as ListingDetailsInput;
  if (stored.location) {
    const location = stored.location as DraftLocationInput & {
      capturedAt: string | Date | null;
    };
    changes.location = {
      ...location,
      capturedAt: location.capturedAt ? new Date(location.capturedAt) : null,
    };
  }
  if (stored.services) {
    changes.services = stored.services as ListingServiceInput[];
  }
  if (stored.deletion === true) changes.deletion = true;
  return changes;
}
