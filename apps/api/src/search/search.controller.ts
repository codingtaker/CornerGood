import {
  Req,
  BadRequestException,
  CanActivate,
  Controller,
  ExecutionContext,
  Get,
  HttpException,
  Injectable,
  Logger,
  Query,
  Res,
  ServiceUnavailableException,
  UseGuards,
} from '@nestjs/common';
import { readFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import type { Request, Response } from 'express';
import { InvalidInputError } from '../auth/account-input';
import { Roles, RolesGuard, SessionGuard } from '../auth/auth.guard';
import { clientKey, tooManyAttemptsMessage } from '../auth/throttle';
import { ThrottleService } from '../auth/throttle.service';
import {
  readReferenceQueries,
  type ReferenceQuery,
} from '../evaluation/sensitivity';
import { readSearchQuery } from './search-input';
import type { SearchQuery } from './search-input';
import { SearchService } from './search.service';
import { USAGE_SKIP_HEADER, UsageService } from '../usage/usage.service';
import type { ListedPlace, SearchPage } from './search.service';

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
  constructor(
    private readonly searchService: SearchService,
    private readonly usage: UsageService,
  ) {}

  @Get()
  @UseGuards(SearchThrottleGuard)
  async search(
    @Query() raw: Record<string, unknown>,
    @Req() request: Request,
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
    const page = await this.searchService.search(query);
    // Counted after the answer, without its position (ADR-104). Not the
    // lists the site's pages ask for themselves (« À découvrir », « D'autres
    // acteurs près d'ici »): no visitor typed them (ADR-105).
    if (request.headers[USAGE_SKIP_HEADER] !== 'skip') {
      this.usage.searchInBackground(query, page.meta.total);
    }
    return page;
  }

  /** The published listings, for the OpenStreetMap places of the map. */
  @Get('places')
  @UseGuards(SearchThrottleGuard)
  async places(
    @Res({ passthrough: true }) response: Response,
  ): Promise<{ data: ListedPlace[] }> {
    response.setHeader('Cache-Control', 'public, max-age=60');
    return { data: await this.searchService.places() };
  }
}

/**
 * The reference queries of H4, shared with the sensitivity analysis
 * (ADR-034, ADR-086): apps/api/evaluation, from src/search or dist/search.
 */
export const REFERENCE_QUERIES_FILE = resolve(
  __dirname,
  '../../evaluation/reference-queries.json',
);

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
  private readonly logger = new Logger(SearchEvaluationController.name);

  constructor(private readonly searchService: SearchService) {}

  /**
   * The reference queries, read at each call: the positions filled in after
   * the survey show without restarting the API (ADR-086).
   */
  @Get('queries')
  async queries(
    @Res({ passthrough: true }) response: Response,
  ): Promise<{ queries: ReferenceQuery[] }> {
    let queries: ReferenceQuery[];
    try {
      queries = readReferenceQueries(
        JSON.parse(await readFile(REFERENCE_QUERIES_FILE, 'utf8')) as unknown,
      );
    } catch (error) {
      this.logger.error(
        `Reference queries unreadable (${REFERENCE_QUERIES_FILE}): ${String(error)}`,
      );
      throw new ServiceUnavailableException({
        message:
          'Les requêtes de référence sont illisibles. Vérifiez apps/api/evaluation/reference-queries.json.',
      });
    }
    response.setHeader('Cache-Control', 'no-store');
    return { queries };
  }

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
