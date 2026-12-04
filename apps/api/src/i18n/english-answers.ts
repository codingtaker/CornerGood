import type { NextFunction, Request, Response } from 'express';
import { englishBody, wantsEnglish } from './english-messages';

/**
 * Answers in English for a visitor who chose it (ADR-070): every JSON answer
 * of this request, refusals included, has its `message` and `fields`
 * translated on the way out. Registered first, so the answers of the other
 * middlewares (same-origin refusal) are translated too.
 */
export function englishAnswers() {
  return (request: Request, response: Response, next: NextFunction): void => {
    if (wantsEnglish(request.headers.cookie)) {
      const json = response.json.bind(response);
      response.json = (body?: unknown) => json(englishBody(body));
    }
    next();
  };
}
