import { keptQuery, readUsageEvent } from './usage-input';

describe('the anonymous measure of use (ADR-104)', () => {
  it('takes a visit or a contact, and nothing else', () => {
    expect(
      readUsageEvent({ type: 'VISIT', returningWeekly: true, source: 'QR' }),
    ).toEqual({ type: 'VISIT', returningWeekly: true, source: 'QR' });
    expect(readUsageEvent({ type: 'VISIT', returningWeekly: false })).toEqual({
      type: 'VISIT',
      returningWeekly: false,
      source: null,
    });
    expect(
      readUsageEvent({
        type: 'CONTACT_CLICK',
        listing: 'atelier-kossi',
        channel: 'WHATSAPP',
      }),
    ).toEqual({
      type: 'CONTACT_CLICK',
      listing: 'atelier-kossi',
      channel: 'WHATSAPP',
    });
  });

  it('refuses any field out of the list, and any wrong value', () => {
    for (const body of [
      null,
      [],
      'VISIT',
      { type: 'SEARCH', q: 'couture' },
      { type: 'VISIT', returningWeekly: true, userId: 'abc' },
      { type: 'VISIT', returningWeekly: true, lat: 6.13 },
      { type: 'VISIT', returningWeekly: 'oui' },
      { type: 'VISIT', returningWeekly: true, source: 'FACEBOOK' },
      { type: 'CONTACT_CLICK', listing: 'x', channel: 'EMAIL' },
      { type: 'CONTACT_CLICK', listing: '../admin', channel: 'PHONE' },
      { type: 'CONTACT_CLICK', listing: 'x', channel: 'PHONE', phone: '90' },
    ]) {
      expect(readUsageEvent(body)).toBeNull();
    }
  });

  it('masks every digit of the words searched, and cuts them to 100', () => {
    expect(keptQuery(['kossi', '90123456'])).toBe('kossi #');
    expect(keptQuery(['pharmacie', '24h'])).toBe('pharmacie #h');
    expect(keptQuery([])).toBeNull();
    expect(keptQuery(['a'.repeat(150)])).toHaveLength(100);
  });
});
