import {
  ConflictException,
  Inject,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { Kysely } from 'kysely';
import { KYSELY } from '../database/database.module';
import type { Database, UserRole } from '../database/database.types';

export interface TeamMember {
  id: string;
  fullName: string;
  phone: string | null;
  role: UserRole;
  /** When the account was created, not when the role was given. */
  createdAt: Date;
}

/**
 * The moderation team (ADR-010, ADR-076). A moderator is a person who signed
 * up like everyone, chose their password and accepted the terms; the
 * administrator gives them the role by their phone number and may take it
 * back. The role is read again on every request (SessionService), so a
 * change applies at once. Administrators are created on the command line
 * only (ADR-047): never here.
 */
@Injectable()
export class TeamService {
  constructor(@Inject(KYSELY) private readonly db: Kysely<Database>) {}

  /** The administrators first, then the moderators, by name. */
  async list(): Promise<TeamMember[]> {
    const rows = await this.db
      .selectFrom('users')
      .select(['id', 'full_name', 'phone', 'role', 'created_at'])
      .where('role', 'in', ['ADMIN', 'MODERATOR'])
      .where('is_active', '=', true)
      .orderBy('role')
      .orderBy('full_name')
      .execute();
    return rows.map((row) => ({
      id: row.id,
      fullName: row.full_name,
      phone: row.phone,
      role: row.role,
      createdAt: row.created_at,
    }));
  }

  /** PROFESSIONAL → MODERATOR, for the active account with this phone. */
  async promote(phone: string): Promise<TeamMember> {
    return this.db.transaction().execute(async (trx) => {
      const user = await trx
        .selectFrom('users')
        .select(['id', 'role'])
        .where('phone', '=', phone)
        .where('is_active', '=', true)
        .forUpdate()
        .executeTakeFirst();
      if (!user) {
        throw new NotFoundException({
          message:
            "Aucun compte actif ne porte ce numéro : la personne doit d'abord s'inscrire sur CornerGood.",
        });
      }
      if (user.role !== 'PROFESSIONAL') {
        throw new ConflictException({
          code: 'ALREADY_IN_TEAM',
          message:
            user.role === 'ADMIN'
              ? 'Ce compte est administrateur.'
              : 'Ce compte est déjà modérateur.',
        });
      }
      const row = await trx
        .updateTable('users')
        .set({ role: 'MODERATOR' })
        .where('id', '=', user.id)
        .returning(['id', 'full_name', 'phone', 'role', 'created_at'])
        .executeTakeFirstOrThrow();
      return {
        id: row.id,
        fullName: row.full_name,
        phone: row.phone,
        role: row.role,
        createdAt: row.created_at,
      };
    });
  }

  /** MODERATOR → PROFESSIONAL: the account and its listings stay. */
  async demote(id: string): Promise<void> {
    const changed = await this.db
      .updateTable('users')
      .set({ role: 'PROFESSIONAL' })
      .where('id', '=', id)
      .where('role', '=', 'MODERATOR')
      .returning('id')
      .executeTakeFirst();
    if (!changed) {
      throw new NotFoundException({
        message: "Ce compte n'est pas modérateur.",
      });
    }
  }
}
