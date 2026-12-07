import { Logger } from '@nestjs/common';
import {
  AFRICASMS_SEND_URL,
  AFRICASMS_TIMEOUT_MS,
  AfricaSmsSender,
} from './africasms.sender';

const KEY = 'sk_live_abc123:secret_xyz789';
const TO = '+22890123456';
const TEXT = 'CornerGood : votre code est 482931.';

function answer(status: number, body: unknown): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });
}

const ACCEPTED = {
  success: true,
  message: 'SMS traités',
  data: { batch_id: 'batch-1', total: 1, accepted: 1, rejected: 0 },
};

describe('AfricaSmsSender', () => {
  let fetchMock: jest.Mock<Promise<Response>, Parameters<typeof fetch>>;
  let sender: AfricaSmsSender;

  beforeEach(() => {
    jest.spyOn(Logger.prototype, 'log').mockImplementation(() => undefined);
    fetchMock = jest.fn<Promise<Response>, Parameters<typeof fetch>>();
    sender = new AfricaSmsSender(KEY, 'CornerGood', fetchMock);
  });

  afterEach(() => jest.restoreAllMocks());

  it('posts the number, the message and the sender with the key', async () => {
    fetchMock.mockResolvedValue(answer(200, ACCEPTED));

    await sender.send(TO, TEXT);

    expect(fetchMock).toHaveBeenCalledTimes(1);
    const [url, init] = fetchMock.mock.calls[0];
    expect(url).toBe(AFRICASMS_SEND_URL);
    expect(url).toMatch(/^https:\/\//);
    expect(init?.method).toBe('POST');
    expect(init?.headers).toEqual({
      Authorization: `Bearer ${KEY}`,
      'Content-Type': 'application/json',
    });
    expect(JSON.parse(init?.body as string)).toEqual({
      to: TO,
      message: TEXT,
      sender: 'CornerGood',
    });
  });

  it('gives up after a delay, so a stalled provider holds nothing', async () => {
    const timeout = jest.spyOn(AbortSignal, 'timeout');
    fetchMock.mockResolvedValue(answer(200, ACCEPTED));

    await sender.send(TO, TEXT);

    expect(timeout).toHaveBeenCalledWith(AFRICASMS_TIMEOUT_MS);
  });

  it('fails on a refusal, without the number, the text or the key', async () => {
    fetchMock.mockResolvedValue(
      answer(402, {
        success: false,
        message: 'Solde insuffisant',
        error: 'insufficient_balance',
      }),
    );

    const failure = sender.send(TO, TEXT);

    await expect(failure).rejects.toThrow(
      'AfricaSMS refused the SMS: HTTP 402, insufficient_balance',
    );
    const message = await failure.catch((error: Error) => error.message);
    expect(message).not.toContain(TO);
    expect(message).not.toContain('482931');
    expect(message).not.toContain('secret');
  });

  it('fails when the provider answers but rejects the number', async () => {
    fetchMock.mockResolvedValue(
      answer(200, {
        success: true,
        data: { batch_id: 'batch-2', total: 1, accepted: 0, rejected: 1 },
      }),
    );

    await expect(sender.send(TO, TEXT)).rejects.toThrow(
      'AfricaSMS refused the SMS: HTTP 200',
    );
  });

  it('fails when the provider cannot be reached', async () => {
    fetchMock.mockRejectedValue(
      Object.assign(new Error('timed out'), { name: 'TimeoutError' }),
    );

    await expect(sender.send(TO, TEXT)).rejects.toThrow(
      'AfricaSMS could not be reached: TimeoutError',
    );
  });
});
