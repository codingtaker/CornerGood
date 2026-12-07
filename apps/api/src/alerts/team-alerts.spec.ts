import {
  alertEmail,
  alertLink,
  alertRoles,
  alertSms,
  type TeamAlert,
} from './team-alerts';

const WEB = 'https://cornergood.example/';
const submitted: TeamAlert = {
  kind: 'LISTING_SUBMITTED',
  listingId: '11111111-1111-1111-1111-111111111111',
  listingName: 'Atelier Kodjo',
};

describe('team alerts (ADR-082)', () => {
  it('tells the administrator of listings, the whole team of reports', () => {
    expect(alertRoles(submitted)).toEqual(['ADMIN']);
    expect(alertRoles({ ...submitted, kind: 'CHANGE_PROPOSED' })).toEqual([
      'ADMIN',
    ]);
    expect(alertRoles({ ...submitted, kind: 'DELETION_REQUESTED' })).toEqual([
      'ADMIN',
    ]);
    expect(
      alertRoles({
        kind: 'REPORT_RECEIVED',
        reportId: 'r1',
        listingName: 'x',
      }),
    ).toEqual(['ADMIN', 'MODERATOR']);
  });

  it('links to the listing, or to the report, in the back-office', () => {
    expect(alertLink(submitted, WEB)).toBe(
      'https://cornergood.example/admin/fiches/11111111-1111-1111-1111-111111111111',
    );
    expect(
      alertLink(
        { kind: 'REPORT_RECEIVED', reportId: 'r1', listingName: 'x' },
        WEB,
      ),
    ).toBe('https://cornergood.example/admin/signalements/r1');
  });

  it('names the listing and the action in the e-mail', () => {
    const email = alertEmail(submitted, WEB);
    expect(email.subject).toBe(
      'CornerGood · Nouvelle fiche à valider : Atelier Kodjo',
    );
    expect(email.text).toContain('« Atelier Kodjo » a été envoyée');
    expect(email.text).toContain(
      'Examiner la fiche : https://cornergood.example/admin/fiches/',
    );
    expect(email.html).toContain('<strong>Atelier Kodjo</strong>');
  });

  it('escapes a name written to break the e-mail', () => {
    const email = alertEmail(
      {
        ...submitted,
        listingName: '<img src=x onerror=alert(1)>\r\nBcc: x@y.z',
      },
      WEB,
    );
    expect(email.html).not.toContain('<img');
    expect(email.html).toContain('&lt;img src=x onerror=alert(1)&gt;');
    // One line: no header can be added through the subject.
    expect(email.subject).not.toMatch(/[\r\n]/);
  });

  it('keeps the SMS short: how much waits, and where', () => {
    expect(alertSms(1, WEB)).toBe(
      "CornerGood : 1 élément attend l'équipe (fiches, modifications ou signalements). https://cornergood.example/admin",
    );
    expect(alertSms(3, WEB)).toContain('3 éléments attendent');
    expect(alertSms(3, WEB).length).toBeLessThanOrEqual(160);
  });
});
