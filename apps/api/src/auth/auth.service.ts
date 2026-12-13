import { ConflictException, Inject, Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type { AppEnvironment } from '../config/env.validation';
import { Kysely, sql } from 'kysely';
import { KYSELY } from '../database/database.module';
import { Database } from '../database/database.types';
import { SignInInput, SignUpInput, TERMS_VERSION } from './account-input';
import {
  AUTHENTICATED_USER_COLUMNS,
  AuthenticatedUser,
  checkCredentials,
  toAuthenticatedUser,
} from './credentials';
import { hashPassword, verifyPassword } from './password-hasher';
import { InvalidInputError } from './account-input';
import {
  PhraseInput,
  PhraseSealer,
  phraseRevealsPassword,
} from './security-phrase';

@Injectable()
export class AuthService {
  private readonly sealer: PhraseSealer;

  constructor(
    @Inject(KYSELY) private readonly db: Kysely<Database>,
    config: ConfigService<AppEnvironment, true>,
  ) {
    this.sealer = new PhraseSealer(config.get('OTP_SECRET', { infer: true }));
  }

  /** When the secret phrase was chosen, or null; never the phrase itself. */
  async phraseSetAt(userId: string): Promise<Date | null> {
    const row = await this.db
      .selectFrom('users')
      .select('security_phrase_set_at')
      .where('id', '=', userId)
      .executeTakeFirst();
    return row?.security_phrase_set_at ?? null;
  }

  /**
   * A team member chooses or changes their secret phrase (ADR-100), confirmed
   * by their password. Null when the password is wrong.
   */
  async setPhrase(
    userId: string,
    { phrase, password }: PhraseInput,
  ): Promise<AuthenticatedUser | null> {
    const row = await this.db
      .selectFrom('users')
      .select('password_hash')
      .where('id', '=', userId)
      .where('is_active', '=', true)
      .executeTakeFirst();
    if (!row || !(await verifyPassword(password, row.password_hash))) {
      return null;
    }
    if (phraseRevealsPassword(phrase, password)) {
      throw new InvalidInputError({
        phrase: 'Votre phrase ne doit pas contenir votre mot de passe.',
      });
    }
    const user = await this.db
      .updateTable('users')
      .set({
        security_phrase_sealed: this.sealer.seal(phrase),
        security_phrase_set_at: sql<Date>`now()`,
      })
      .where('id', '=', userId)
      .returning(AUTHENTICATED_USER_COLUMNS)
      .executeTakeFirstOrThrow();
    return toAuthenticatedUser(user);
  }

  /** Public sign-up only ever creates PROFESSIONAL accounts (ADR-047). */
  async signUp(input: SignUpInput): Promise<AuthenticatedUser> {
    // Duplicates first: a refused sign-up must not cost a scrypt, or repeated
    // sign-ups with a taken number would exhaust the server cheaply. The 409
    // already says the number has an account, so timing reveals nothing more.
    const taken = await this.db
      .selectFrom('users')
      .select(['phone'])
      .where((eb) =>
        eb.or([
          eb('phone', '=', input.phone),
          ...(input.email ? [eb(sql`lower(email)`, '=', input.email)] : []),
        ]),
      )
      .executeTakeFirst();
    if (taken) throw this.alreadyUsed(taken.phone === input.phone);

    const passwordHash = await hashPassword(input.password);
    try {
      const user = await this.db
        .insertInto('users')
        .values({
          full_name: input.fullName,
          phone: input.phone,
          email: input.email,
          password_hash: passwordHash,
          role: 'PROFESSIONAL',
          terms_accepted_at: sql<Date>`now()`,
          terms_version: TERMS_VERSION,
        })
        .returning(AUTHENTICATED_USER_COLUMNS)
        .executeTakeFirstOrThrow();
      return toAuthenticatedUser(user);
    } catch (error) {
      // Two sign-ups with the same number at the same time: the unique
      // constraint decides, and the loser gets the same answer as above.
      if ((error as { code?: string }).code === '23505') {
        throw this.alreadyUsed(
          (error as { constraint?: string }).constraint !==
            'users_email_unique',
        );
      }
      throw error;
    }
  }

  async signIn(input: SignInInput): Promise<AuthenticatedUser | null> {
    const user = await checkCredentials(this.db, input.phone, input.password);
    // The team's sign-in is counted once its code is right (ADR-101).
    if (user?.role === 'PROFESSIONAL') {
      await this.db
        .updateTable('users')
        .set({ last_login_at: sql<Date>`now()` })
        .where('id', '=', user.id)
        .execute();
    }
    return user;
  }

  /** New password for an active account (after a PASSWORD_RESET code). */
  async setPassword(
    userId: string,
    password: string,
  ): Promise<AuthenticatedUser> {
    const passwordHash = await hashPassword(password);
    const user = await this.db
      .updateTable('users')
      .set({ password_hash: passwordHash, last_login_at: sql<Date>`now()` })
      .where('id', '=', userId)
      .where('is_active', '=', true)
      .returning(AUTHENTICATED_USER_COLUMNS)
      .executeTakeFirstOrThrow();
    return toAuthenticatedUser(user);
  }

  /**
   * Records that the professional accepted the conditions in force
   * (ADR-089): an account created by the team, or after a new version.
   */
  async acceptTerms(userId: string): Promise<AuthenticatedUser> {
    const user = await this.db
      .updateTable('users')
      .set({
        terms_accepted_at: sql<Date>`now()`,
        terms_version: TERMS_VERSION,
      })
      .where('id', '=', userId)
      .where('is_active', '=', true)
      .returning(AUTHENTICATED_USER_COLUMNS)
      .executeTakeFirstOrThrow();
    return toAuthenticatedUser(user);
  }

  /** The address of the account, or null (ADR-082). */
  async getEmail(userId: string): Promise<string | null> {
    const row = await this.db
      .selectFrom('users')
      .select('email')
      .where('id', '=', userId)
      .executeTakeFirst();
    return row?.email ?? null;
  }

  /**
   * Sets or removes the address of one's account. Team members receive the
   * alerts there (ADR-082). An address of another account is refused.
   */
  async setEmail(userId: string, email: string | null): Promise<string | null> {
    try {
      await this.db
        .updateTable('users')
        .set({ email })
        .where('id', '=', userId)
        .execute();
    } catch (error) {
      if (
        (error as { code?: string }).code === '23505' &&
        (error as { constraint?: string }).constraint === 'users_email_unique'
      ) {
        throw this.alreadyUsed(false);
      }
      throw error;
    }
    return email;
  }

  private alreadyUsed(phone: boolean): ConflictException {
    return new ConflictException({
      message: phone
        ? 'Ce numéro a déjà un compte. Connectez-vous.'
        : 'Cette adresse e-mail a déjà un compte.',
      field: phone ? 'phone' : 'email',
    });
  }
}
