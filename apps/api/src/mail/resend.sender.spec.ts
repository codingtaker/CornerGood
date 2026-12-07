import { Logger } from '@nestjs/common';
import { ConsoleMailSender, createMailSender } from './mail.module';
import {
  RESEND_SEND_URL,
  RESEND_TIMEOUT_MS,
  ResendMailSender,
} from './resend.sender';

const KEY = 're_test_0123456789';
const FROM = 'CornerGood <onboarding@resend.dev>';
const MESSAGE = {
  to: 'afi@example.org',
  subject: 'Une fiche attend',
  text: 'Bonjour',
  html: '<p>Bonjour</p>',
};

function answer(status: number, body: unknown): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });
}

describe('ResendMailSender', () => {
  let fetchMock: jest.Mock<Promise<Response>, Parameters<typeof fetch>>;
  let sender: ResendMailSender;

  beforeEach(() => {
    jest.spyOn(Logger.prototype, 'log').mockImplementation(() => undefined);
    fetchMock = jest.fn<Promise<Response>, Parameters<typeof fetch>>();
    sender = new ResendMailSender(KEY, FROM, fetchMock);
  });

  afterEach(() => jest.restoreAllMocks());

  it('posts the sender, the address, the subject and both bodies', async () => {
    const timeout = jest.spyOn(AbortSignal, 'timeout');
    fetchMock.mockResolvedValue(answer(200, { id: 'email-1' }));

    await sender.send(MESSAGE);

    const [url, init] = fetchMock.mock.calls[0];
    expect(url).toBe(RESEND_SEND_URL);
    expect(init?.method).toBe('POST');
    expect(init?.headers).toEqual({
      Authorization: `Bearer ${KEY}`,
      'Content-Type': 'application/json',
    });
    expect(JSON.parse(init?.body as string)).toEqual({
      from: FROM,
      to: ['afi@example.org'],
      subject: 'Une fiche attend',
      text: 'Bonjour',
      html: '<p>Bonjour</p>',
    });
    expect(timeout).toHaveBeenCalledWith(RESEND_TIMEOUT_MS);
  });

  it('fails on a refusal, without the address or the key', async () => {
    fetchMock.mockResolvedValue(
      answer(403, { name: 'validation_error', message: 'domain not verified' }),
    );

    const message = await sender
      .send(MESSAGE)
      .catch((error: Error) => error.message);

    expect(message).toBe(
      'Resend refused the e-mail: HTTP 403, validation_error',
    );
    expect(message).not.toContain('afi@example.org');
    expect(message).not.toContain(KEY);
  });

  it('fails when Resend cannot be reached', async () => {
    fetchMock.mockRejectedValue(
      Object.assign(new Error('x'), { name: 'TimeoutError' }),
    );

    await expect(sender.send(MESSAGE)).rejects.toThrow(
      'Resend could not be reached: TimeoutError',
    );
  });
});

describe('createMailSender', () => {
  it('picks the sender MAIL_PROVIDER names', () => {
    const env = { RESEND_API_KEY: KEY, MAIL_FROM: FROM };
    expect(
      createMailSender({ MAIL_PROVIDER: 'console', ...env }),
    ).toBeInstanceOf(ConsoleMailSender);
    expect(
      createMailSender({ MAIL_PROVIDER: 'resend', ...env }),
    ).toBeInstanceOf(ResendMailSender);
  });
});
