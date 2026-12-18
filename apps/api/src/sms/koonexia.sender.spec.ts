import { Logger } from '@nestjs/common';
import { KOONEXIA_BASE_URL, KoonexiaSender } from './koonexia.sender';

const whatsapp = { template: 'code_connexion', language: 'fr', from: '' };

/** A fetch that answers once, and keeps what it was asked. */
function answering(status: number, body: unknown) {
  return jest.fn((url: string, init: RequestInit) => {
    void url;
    void init;
    return Promise.resolve(
      new Response(JSON.stringify(body), {
        status,
        headers: { 'Content-Type': 'application/json' },
      }),
    );
  });
}

const accepted = {
  success: true,
  data: { messageId: 'msg_1', to: '+22890123456', duplicate: false },
  requestId: 'req_1',
};

describe('KoonexiaSender (ADR-121)', () => {
  beforeEach(() => {
    jest.spyOn(Logger.prototype, 'log').mockImplementation(() => undefined);
  });
  afterEach(() => jest.restoreAllMocks());

  it('sends an SMS with its key, the approved sender and the text', async () => {
    const fetch = answering(200, accepted);
    const sender = new KoonexiaSender(
      'sk_live_abc123',
      'CornerGood',
      whatsapp,
      fetch as unknown as typeof globalThis.fetch,
    );

    await sender.send('+22890123456', 'Votre code est 123456');

    const [url, init] = fetch.mock.calls[0];
    expect(url).toBe(`${KOONEXIA_BASE_URL}/messages`);
    expect(init.method).toBe('POST');
    expect((init.headers as Record<string, string>)['X-Api-Key']).toBe(
      'sk_live_abc123',
    );
    expect(JSON.parse(init.body as string)).toEqual({
      sender: 'CornerGood',
      to: '+22890123456',
      body: 'Votre code est 123456',
      channel: 'sms',
    });
  });

  it('sends a WhatsApp code through the approved template', async () => {
    const fetch = answering(200, accepted);
    const sender = new KoonexiaSender(
      'sk_live_abc123',
      'CornerGood',
      { ...whatsapp, from: 'pn_1' },
      fetch as unknown as typeof globalThis.fetch,
    );

    await sender.sendCode('+22890123456', '482913');

    const [url, init] = fetch.mock.calls[0];
    expect(url).toBe(`${KOONEXIA_BASE_URL}/whatsapp/messages`);
    expect(JSON.parse(init.body as string)).toEqual({
      to: '+22890123456',
      template: { name: 'code_connexion', language: 'fr' },
      otpCode: '482913',
      from: 'pn_1',
    });
  });

  it('leaves out the sending number when the account has only one', async () => {
    const fetch = answering(200, accepted);
    const sender = new KoonexiaSender(
      'sk_live_abc123',
      'CornerGood',
      whatsapp,
      fetch as unknown as typeof globalThis.fetch,
    );
    await sender.sendCode('+22890123456', '482913');
    const body = JSON.parse(fetch.mock.calls[0][1].body as string) as object;
    expect(body).not.toHaveProperty('from');
  });

  it('refuses to send by WhatsApp without a template, and calls nobody', async () => {
    const fetch = answering(200, accepted);
    const sender = new KoonexiaSender(
      'sk_live_abc123',
      'CornerGood',
      { ...whatsapp, template: '' },
      fetch as unknown as typeof globalThis.fetch,
    );
    expect(sender.whatsappEnabled).toBe(false);
    await expect(sender.sendCode('+22890123456', '482913')).rejects.toThrow(
      'not configured',
    );
    expect(fetch).not.toHaveBeenCalled();
  });

  it("fails with Koonexia's code, never the number nor the text", async () => {
    const fetch = answering(402, {
      success: false,
      code: 4001,
      error: 'INSUFFICIENT_CREDIT',
      message: 'Crédit insuffisant pour +22890123456',
    });
    const sender = new KoonexiaSender(
      'sk_live_abc123',
      'CornerGood',
      whatsapp,
      fetch as unknown as typeof globalThis.fetch,
    );
    const sending = sender.send('+22890123456', 'Votre code est 123456');
    await expect(sending).rejects.toThrow(
      'Koonexia refused the SMS: HTTP 402, INSUFFICIENT_CREDIT',
    );
    await expect(
      sender.send('+22890123456', 'Votre code est 123456'),
    ).rejects.not.toThrow(/22890123456|123456/);
  });

  it('fails when Koonexia cannot be reached, without the number', async () => {
    const fetch = jest.fn(() => Promise.reject(new TypeError('fetch failed')));
    const sender = new KoonexiaSender(
      'sk_live_abc123',
      'CornerGood',
      whatsapp,
      fetch,
    );
    await expect(sender.sendCode('+22890123456', '482913')).rejects.toThrow(
      'Koonexia could not be reached for a WhatsApp: TypeError',
    );
  });
});
