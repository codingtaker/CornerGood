import type { Request, Response } from 'express';
import { englishAnswers } from './english-answers';

/** Runs the middleware, then answers with `body` as a route would. */
function answer(cookie: string | undefined, body: unknown): unknown {
  let sent: unknown;
  const response = {
    json(value: unknown) {
      sent = value;
      return this;
    },
  } as unknown as Response;
  const request = { headers: { cookie } } as Request;
  englishAnswers()(request, response, () => undefined);
  response.json(body);
  return sent;
}

describe('englishAnswers', () => {
  const refusal = { message: 'Fiche introuvable.' };

  it('answers in English when the cookie asks for it', () => {
    expect(answer('cornergood-lang=en', refusal)).toEqual({
      message: 'Listing not found.',
    });
  });

  it('keeps French otherwise', () => {
    expect(answer(undefined, refusal)).toEqual(refusal);
    expect(answer('cornergood-lang=fr', refusal)).toEqual(refusal);
  });
});
