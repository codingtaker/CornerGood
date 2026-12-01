import { Logger } from '@nestjs/common';
import { BrevoSmsSender } from './brevo.sender';
import { EsmsAfricaSmsSender } from './esms-africa.sender';
import { ConsoleSmsSender, createSmsSender } from './sms.module';

const keys = {
  BREVO_API_KEY: 'xkeysib-key',
  BREVO_SENDER: 'CornerGood',
  ESMS_API_KEY: 'esms_live_key',
  ESMS_SENDER_ID: 'CornerGood',
};

/** The request a sender makes, with fetch stood in for. */
async function requestOf(provider: 'brevo' | 'esmsafrica') {
  jest.spyOn(Logger.prototype, 'log').mockImplementation(() => undefined);
  const fetchSpy = jest
    .spyOn(globalThis, 'fetch')
    .mockResolvedValue(new Response('{"id":"msg_1"}', { status: 200 }));
  try {
    await createSmsSender({ SMS_PROVIDER: provider, ...keys }).send(
      '+22890123456',
      'text',
    );
    const [url, init] = fetchSpy.mock.calls[0];
    return {
      url: url as string,
      headers: init?.headers as Record<string, string>,
      body: JSON.parse(init?.body as string) as Record<string, unknown>,
    };
  } finally {
    jest.restoreAllMocks();
  }
}

describe('createSmsSender', () => {
  it('writes in the logs with the console provider', () => {
    expect(
      createSmsSender({ SMS_PROVIDER: 'console', ...keys }),
    ).toBeInstanceOf(ConsoleSmsSender);
  });

  it('sends through Brevo with its key and sender', async () => {
    expect(createSmsSender({ SMS_PROVIDER: 'brevo', ...keys })).toBeInstanceOf(
      BrevoSmsSender,
    );
    const request = await requestOf('brevo');
    expect(request.url).toContain('api.brevo.com');
    expect(request.headers['api-key']).toBe('xkeysib-key');
    expect(request.body.sender).toBe('CornerGood');
  });

  it('sends through eSMS Africa with its key and sender ID', async () => {
    expect(
      createSmsSender({ SMS_PROVIDER: 'esmsafrica', ...keys }),
    ).toBeInstanceOf(EsmsAfricaSmsSender);
    const request = await requestOf('esmsafrica');
    expect(request.url).toContain('esmsafrica.io');
    expect(request.headers.Authorization).toBe('Bearer esms_live_key');
    expect(request.body.sender_id).toBe('CornerGood');
  });
});
