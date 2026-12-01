import { Logger } from '@nestjs/common';
import {
  BREVO_SEND_URL,
  BREVO_TIMEOUT_MS,
  BrevoSmsSender,
} from './brevo.sender';

const KEY = 'xkeysib-0123456789abcdef';
const TO = '+22890123456';
const TEXT = 'CornerGood : votre code est 482931.';

function answer(status: number, body: unknown): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });
}

describe('BrevoSmsSender', () => {
  let fetchMock: jest.Mock<Promise<Response>, Parameters<typeof fetch>>;
  let sender: BrevoSmsSender;

  beforeEach(() => {
    jest.spyOn(Logger.prototype, 'log').mockImplementation(() => undefined);
    fetchMock = jest.fn<Promise<Response>, Parameters<typeof fetch>>();
    sender = new BrevoSmsSender(KEY, 'CornerGood', fetchMock);
  });

  afterEach(() => jest.restoreAllMocks());

  it('posts a transactional SMS with the key in the api-key header', async () => {
    fetchMock.mockResolvedValue(answer(201, { messageId: 1511882900176220 }));

    await sender.send(TO, TEXT);

    expect(fetchMock).toHaveBeenCalledTimes(1);
    const [url, init] = fetchMock.mock.calls[0];
    expect(url).toBe(BREVO_SEND_URL);
    expect(url).toMatch(/^https:\/\//);
    expect(init?.method).toBe('POST');
    expect(init?.headers).toEqual({
      'api-key': KEY,
      'Content-Type': 'application/json',
      Accept: 'application/json',
    });
    expect(JSON.parse(init?.body as string)).toEqual({
      sender: 'CornerGood',
      recipient: '22890123456',
      content: TEXT,
      type: 'transactional',
    });
  });

  it('gives up after a delay, so a stalled provider holds nothing', async () => {
    const timeout = jest.spyOn(AbortSignal, 'timeout');
    fetchMock.mockResolvedValue(answer(201, { messageId: 1 }));

    await sender.send(TO, TEXT);

    expect(timeout).toHaveBeenCalledWith(BREVO_TIMEOUT_MS);
    expect(fetchMock.mock.calls[0][1]?.signal).toBe(
      timeout.mock.results[0].value,
    );
  });

  it("logs Brevo's id, never the number or the text", async () => {
    const log = jest.spyOn(Logger.prototype, 'log');
    fetchMock.mockResolvedValue(answer(201, { messageId: 1511882900176220 }));

    await sender.send(TO, TEXT);

    expect(log).toHaveBeenCalledTimes(1);
    const line = String(log.mock.calls[0][0]);
    expect(line).toContain('1511882900176220');
    expect(line).not.toContain('90123456');
    expect(line).not.toContain('482931');
  });

  it("fails with Brevo's error code", async () => {
    fetchMock.mockResolvedValue(
      answer(400, {
        code: 'not_enough_credits',
        message: 'Not enough credits',
      }),
    );

    await expect(sender.send(TO, TEXT)).rejects.toThrow(
      'Brevo refused the SMS: HTTP 400, not_enough_credits',
    );
  });

  it('fails when the answer is not JSON', async () => {
    fetchMock.mockResolvedValue(new Response('<html>', { status: 502 }));

    await expect(sender.send(TO, TEXT)).rejects.toThrow(
      'Brevo refused the SMS: HTTP 502, unknown',
    );
  });

  it('fails when Brevo cannot be reached', async () => {
    fetchMock.mockRejectedValue(
      Object.assign(new Error('timed out'), { name: 'TimeoutError' }),
    );

    await expect(sender.send(TO, TEXT)).rejects.toThrow(
      'Brevo could not be reached: TimeoutError',
    );
  });

  it('never puts the key, the number or the code in an error', async () => {
    fetchMock.mockResolvedValueOnce(
      answer(400, {
        code: 'invalid_parameter',
        message: `${KEY} ${TO} ${TEXT}`,
      }),
    );
    const refused = await sender.send(TO, TEXT).catch((e: Error) => e);
    expect(refused).toBeInstanceOf(Error);
    expect((refused as Error).message).not.toMatch(/xkeysib|90123456|482931/);

    fetchMock.mockRejectedValueOnce(new Error(`fetch ${KEY} ${TO} ${TEXT}`));
    const unreachable = await sender.send(TO, TEXT).catch((e: Error) => e);
    expect((unreachable as Error).message).not.toMatch(
      /xkeysib|90123456|482931/,
    );
  });
});
