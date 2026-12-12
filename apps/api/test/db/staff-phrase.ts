/**
 * The columns of a team member who has chosen their secret phrase (ADR-100):
 * without one, the back-office refuses them. Spread into the row of every
 * team member a test creates; the sealed bytes are not read here.
 */
export function phraseChosen(role: string): {
  security_phrase_sealed?: Buffer;
  security_phrase_set_at?: Date;
} {
  return role === 'PROFESSIONAL'
    ? {}
    : {
        security_phrase_sealed: Buffer.from('phrase de test'),
        security_phrase_set_at: new Date(),
      };
}
