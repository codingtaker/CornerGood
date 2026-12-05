import {
  BadRequestException,
  CanActivate,
  Controller,
  ExecutionContext,
  Get,
  HttpException,
  Injectable,
  Query,
  Res,
  UseGuards,
} from '@nestjs/common';
import type { Request, Response } from 'express';
import { InvalidInputError } from '../auth/account-input';
import { Roles, RolesGuard, SessionGuard } from '../auth/auth.guard';
import { clientKey, tooManyAttemptsMessage } from '../auth/throttle';
import { ThrottleService } from '../auth/throttle.service';
import { readSearchQuery } from './search-input';
import type { SearchQuery } from './search-input';
import { SearchService } from './search.service';
import type { SearchPage } from './search.service';

/** Every search counts: 60 per minute per address (§9). */
@Injectable()
export class SearchThrottleGuard implements CanActivate {
  constructor(private readonly throttle: ThrottleService) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const http = context.switchToHttp();
    const key = `search:ip:${clientKey(http.getRequest<Request>().ip)}`;
    const seconds = await this.throttle.retryAfter([key]);
    if (seconds > 0) {
      http.getResponse<Response>().setHeader('Retry-After', String(seconds));
      throw new HttpException(
        { message: tooManyAttemptsMessage(seconds) },
        429,
      );
    }
    await this.throttle.record(key, this.throttle.policies.searchIp);
    return true;
  }
}

@Controller('search')
export class SearchController {
  constructor(private readonly searchService: SearchService) {}

  @Get()
  @UseGuards(SearchThrottleGuard)
  async search(
    @Query() raw: Record<string, unknown>,
    @Res({ passthrough: true }) response: Response,
  ): Promise<SearchPage> {
    let query: SearchQuery;
    try {
      query = readSearchQuery(raw);
    } catch (error) {
      if (error instanceof InvalidInputError) {
        throw new BadRequestException({
          message: 'Vérifiez votre recherche.',
          fields: error.problems,
        });
      }
      throw error;
    }
    // Short cache (ADR-022). A position is personal: no shared cache then.
    response.setHeader(
      'Cache-Control',
      query.near ? 'private, max-age=60' : 'public, max-age=60',
    );
    return this.searchService.search(query);
  }
}

/** The two methods compared to measure H4 (ADR-016, ADR-075). */
export const SEARCH_METHODS = ['multicriteria', 'keyword'] as const;
export type SearchMethod = (typeof SEARCH_METHODS)[number];

/**
 * The evaluation of H4 (ADR-016, ADR-075): the same query by the
 * multi-criteria ranking used by the public, or by keywords alone. For the
 * team only; the public search stays the multi-criteria one.
 */
@Controller('admin/evaluation')
@UseGuards(SessionGuard, RolesGuard)
@Roles('MODERATOR', 'ADMIN')
export class SearchEvaluationController {
  constructor(private readonly searchService: SearchService) {}

  @Get('search')
  async search(
    @Query() raw: Record<string, unknown>,
    @Res({ passthrough: true }) response: Response,
  ): Promise<SearchPage & { method: SearchMethod }> {
    const { method: rawMethod, ...rest } = raw;
    const method = SEARCH_METHODS.find((value) => value === rawMethod);
    const problems: Record<string, string> = {};
    if (!method) problems.method = 'Méthode multicriteria ou keyword.';
    let query: SearchQuery | null = null;
    try {
      query = readSearchQuery(rest);
    } catch (error) {
      if (!(error instanceof InvalidInputError)) throw error;
      Object.assign(problems, error.problems);
    }
    // The keyword-only method has nothing to search without words.
    if (query && query.words.length === 0) {
      problems.q = 'Tapez les mots de la requête de référence.';
    }
    if (!method || !query || Object.keys(problems).length > 0) {
      throw new BadRequestException({
        message: 'Vérifiez votre recherche.',
        fields: problems,
      });
    }
    response.setHeader('Cache-Control', 'no-store');
    const page =
      method === 'keyword'
        ? await this.searchService.keywordSearch(query)
        : await this.searchService.search(query);
    return { ...page, method };
  }
}
