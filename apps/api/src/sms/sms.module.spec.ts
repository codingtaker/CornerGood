import { Logger } from '@nestjs/common';
import { AfricaSmsSender } from './africasms.sender';
import { ConsoleSmsSender, createSmsSender } from './sms.module';

const keys = {
  AFRICASMS_API_KEY: 'sk_live_abc123:secret_xyz789',
  AFRICASMS_SENDER: 'CornerGood',
};

describe('createSmsSender', () => {
  afterEach(() => jest.restoreAllMocks());

  it('writes in the logs with the console provider', () => {
    expect(
      createSmsSender({ SMS_PROVIDER: 'console', ...keys }),
    ).toBeInstanceOf(ConsoleSmsSender);
  });

  it('sends through AfricaSMS with its key and sender', async () => {
    jest.spyOn(Logger.prototype, 'log').mockImplementation(() => undefined);
    const fetchSpy = jest
      .spyOn(globalThis, 'fetch')
      .mockResolvedValue(
        new Response(
          '{"success":true,"data":{"batch_id":"b1","accepted":1,"rejected":0}}',
          { status: 200 },
        ),
      );
    const sender = createSmsSender({ SMS_PROVIDER: 'africasms', ...keys });
    expect(sender).toBeInstanceOf(AfricaSmsSender);

    await sender.send('+22890123456', 'text');

    const [url, init] = fetchSpy.mock.calls[0];
    expect(url).toContain('africasms.com');
    expect((init?.headers as Record<string, string>).Authorization).toBe(
      'Bearer sk_live_abc123:secret_xyz789',
    );
    expect(JSON.parse(init?.body as string)).toMatchObject({
      sender: 'CornerGood',
    });
  });
});
