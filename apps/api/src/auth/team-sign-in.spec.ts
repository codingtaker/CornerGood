import {
  maskEmail,
  maskPhone,
  readChannel,
  readTeamSignIn,
  teamCodeMessage,
} from './team-sign-in';

describe('the team sign-in (ADR-101)', () => {
  it('reads the three elements, or nothing', () => {
    expect(
      readTeamSignIn({
        email: ' Kodjo@Gmail.com ',
        phone: '90 12 34 56',
        password: 'mot de passe',
      }),
    ).toEqual({
      email: 'kodjo@gmail.com',
      phone: '+22890123456',
      password: 'mot de passe',
    });
    expect(
      readTeamSignIn({ phone: '90 12 34 56', password: 'mot de passe' }),
    ).toBeNull();
    expect(
      readTeamSignIn({
        email: 'pas-une-adresse',
        phone: '90 12 34 56',
        password: 'x',
      }),
    ).toBeNull();
    expect(
      readTeamSignIn({ email: 'a@b.tg', phone: '12', password: 'x' }),
    ).toBeNull();
    expect(readTeamSignIn(null)).toBeNull();
    expect(readChannel({ channel: 'SMS' })).toBe('SMS');
    expect(readChannel({ channel: 'EMAIL' })).toBe('EMAIL');
    expect(readChannel({ channel: 'PIGEON' })).toBeNull();
  });

  it('shows only part of the e-mail and the phone', () => {
    expect(maskEmail('kodjo@gmail.com')).toBe('k•••@gmail.com');
    expect(maskPhone('+22890123456')).toBe('+228 90 •• •• 56');
  });

  it('puts the phrase first, and keeps it out of the logs', () => {
    const message = teamCodeMessage('Hello, administrateur fainéant', '482913');
    expect(message.text.split('\n')).toEqual([
      'Hello, administrateur fainéant',
      'Votre code CornerGood : 482 913 (valable 10 minutes).',
      'CornerGood ne vous demandera JAMAIS ce code, votre mot de passe ou une clé, ni par téléphone, ni par message.',
    ]);
    expect(message.logText).not.toContain('fainéant');
    expect(message.logText).toContain('[phrase secrète]');
    expect(teamCodeMessage('<b>Moi & toi</b>', '000001').html).toContain(
      '&lt;b&gt;Moi &amp; toi&lt;/b&gt;',
    );
    expect(teamCodeMessage(null, '123456').text).toMatch(
      /^Vous n’avez pas encore de phrase secrète/,
    );
  });
});
