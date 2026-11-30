import { Logger } from '@nestjs/common';
import { EsmsAfricaSmsSender } from './esms-africa.sender';
import { ConsoleSmsSender, createSmsSender } from './sms.module';

describe('createSmsSender', () => {
  it('writes in the logs with the console provider', () => {
    expect(
      createSmsSender({
        SMS_PROVIDER: 'console',
        ESMS_API_KEY: '',
        ESMS_SENDER_ID: 'CornerGood',
      }),
    ).toBeInstanceOf(ConsoleSmsSender);
  });

  it('sends through eSMS Africa with its key and sender ID', async () => {
    const sender = createSmsSender({
      SMS_PROVIDER: 'esmsafrica',
      ESMS_API_KEY: 'esms_live_key',
      ESMS_SENDER_ID: 'CornerGood',
    });
    expect(sender).toBeInstanceOf(EsmsAfricaSmsSender);

    jest.spyOn(Logger.prototype, 'log').mockImplementation(() => undefined);
    const fetchSpy = jest
      .spyOn(globalThis, 'fetch')
      .mockResolvedValue(new Response('{"id":"msg_1"}', { status: 200 }));
    try {
      await sender.send('+22890123456', 'text');
      const init = fetchSpy.mock.calls[0][1];
      expect(init?.headers).toMatchObject({
        Authorization: 'Bearer esms_live_key',
      });
      expect(JSON.parse(init?.body as string)).toMatchObject({
        sender_id: 'CornerGood',
      });
    } finally {
      jest.restoreAllMocks();
    }
  });
});
