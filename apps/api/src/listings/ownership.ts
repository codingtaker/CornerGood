import { sql } from 'kysely';

/**
 * The listings a user works on from their pro space: their own, and those
 * an administrator created for an actor without an account (ADR-012), which
 * have no owner and stay in their creator's hands. A listing whose owner
 * deleted their account keeps its owner_id and is archived, so a live
 * listing without an owner is always an assisted one.
 */
export function ownedBy(userId: string) {
  return sql<boolean>`(establishments.owner_id = ${userId} OR (establishments.owner_id IS NULL AND establishments.created_by_id = ${userId}))`;
}

/** Written in the log when an assisted listing is created (ADR-012). */
export const ACTOR_CONSENT_NOTE =
  'Fiche créée pour un acteur sans compte, qui a accepté que ses informations soient publiées sur CornerGood.';
