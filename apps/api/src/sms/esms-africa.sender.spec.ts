import { Logger } from '@nestjs/common';
import {
  ESMS_SEND_URL,
  ESMS_TIMEOUT_MS,
  EsmsAfricaSmsSender,
} from './esms-africa.sender';

const KEY = 'esms_test_0123456789abcdef';
const TO = '+22890123456';
const TEXT = 'CornerGood : votre code est 482931.';

function answer(status: number, body: unknown, headers = {}): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json', ...headers },
  });
}

describe('EsmsAfricaSmsSender', () => {
  let fetchMock: jest.Mock<Promise<Response>, Parameters<typeof fetch>>;
  let sender: EsmsAfricaSmsSender;

  beforeEach(() => {
    jest.spyOn(Logger.prototype, 'log').mockImplementation(() => undefined);
    fetchMock = jest.fn<Promise<Response>, Parameters<typeof fetch>>();
    sender = new EsmsAfricaSmsSender(KEY, 'CornerGood', fetchMock);
  });

  afterEach(() => jest.restoreAllMocks());

  it('posts the number, the text and the sender ID with the key', async () => {
    fetchMock.mockResolvedValue(
      answer(200, { id: 'msg_abc123', status: 'submitted' }),
    );

    await sender.send(TO, TEXT);

    expect(fetchMock).toHaveBeenCalledTimes(1);
    const [url, init] = fetchMock.mock.calls[0];
    expect(url).toBe(ESMS_SEND_URL);
    expect(url).toMatch(/^https:\/\//);
    expect(init?.method).toBe('POST');
    expect(init?.headers).toEqual({
      Authorization: `Bearer ${KEY}`,
      'Content-Type': 'application/json',
    });
    expect(JSON.parse(init?.body as string)).toEqual({
      to: TO,
      text: TEXT,
      sender_id: 'CornerGood',
    });
  });

  it('gives up after a delay, so a stalled provider holds nothing', async () => {
    const timeout = jest.spyOn(AbortSignal, 'timeout');
    fetchMock.mockResolvedValue(answer(200, { id: 'msg_abc123' }));

    await sender.send(TO, TEXT);

    expect(timeout).toHaveBeenCalledWith(ESMS_TIMEOUT_MS);
    expect(fetchMock.mock.calls[0][1]?.signal).toBe(
      timeout.mock.results[0].value,
    );
  });

  it("logs the provider's id, never the number or the text", async () => {
    const log = jest.spyOn(Logger.prototype, 'log');
    fetchMock.mockResolvedValue(answer(200, { id: 'msg_abc123' }));

    await sender.send(TO, TEXT);

    expect(log).toHaveBeenCalledTimes(1);
    const line = String(log.mock.calls[0][0]);
    expect(line).toContain('msg_abc123');
    expect(line).not.toContain(TO);
    expect(line).not.toContain('482931');
  });

  it("fails with the provider's error code and request id", async () => {
    fetchMock.mockResolvedValue(
      answer(403, {
        error: {
          code: 'sender_id_required',
          message: 'A registered sender ID is required for TG.',
          request_id: '3f9a1c2b',
        },
      }),
    );

    await expect(sender.send(TO, TEXT)).rejects.toThrow(
      'eSMS Africa refused the SMS: HTTP 403, sender_id_required (request 3f9a1c2b)',
    );
  });

  it('takes the request id from the header when the body has none', async () => {
    fetchMock.mockResolvedValue(
      answer(502, 'Bad gateway', { 'X-Request-Id': 'req-42' }),
    );

    await expect(sender.send(TO, TEXT)).rejects.toThrow(
      'HTTP 502, unknown (request req-42)',
    );
  });

  it('fails when the answer is not JSON', async () => {
    fetchMock.mockResolvedValue(new Response('<html>', { status: 500 }));

    await expect(sender.send(TO, TEXT)).rejects.toThrow(
      'HTTP 500, unknown (request none)',
    );
  });

  it('fails when the provider cannot be reached', async () => {
    fetchMock.mockRejectedValue(
      Object.assign(new Error('timed out'), { name: 'TimeoutError' }),
    );

    await expect(sender.send(TO, TEXT)).rejects.toThrow(
      'eSMS Africa could not be reached: TimeoutError',
    );
  });

  it('never puts the key, the number or the code in an error', async () => {
    const failures = [
      answer(401, {
        error: { code: 'unauthorized', message: `Invalid API key ${KEY}` },
      }),
      answer(400, {
        error: { code: 'invalid_phone', message: `${TO} ${TEXT}` },
      }),
    ];
    for (const failure of failures) {
      fetchMock.mockResolvedValueOnce(failure);
      const error = await sender.send(TO, TEXT).catch((e: Error) => e);
      expect(error).toBeInstanceOf(Error);
      const message = (error as Error).message;
      expect(message).not.toContain(KEY);
      expect(message).not.toContain(TO);
      expect(message).not.toContain('482931');
    }
    fetchMock.mockRejectedValueOnce(new Error(`fetch ${KEY} ${TO} ${TEXT}`));
    const unreachable = await sender.send(TO, TEXT).catch((e: Error) => e);
    expect((unreachable as Error).message).not.toMatch(
      /esms_test|\+228|482931/,
    );
  });
});
