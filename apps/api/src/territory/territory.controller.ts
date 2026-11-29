import {
  BadRequestException,
  CallHandler,
  Controller,
  ExecutionContext,
  Get,
  Header,
  Injectable,
  NestInterceptor,
  Query,
  UseInterceptors,
} from '@nestjs/common';
import type { Response } from 'express';
import { Observable, tap } from 'rxjs';
import type { EntityType } from '../database/database.types';
import { readPoint } from '../listings/listing-input';
import { TerritoryService } from './territory.service';

/*
 * Public reference data. Nothing personal: the communes, the commune of a GPS
 * point, and the categories.
 */

/**
 * The lists change rarely: kept 24 hours (contract §8), which saves mobile
 * data on every visit. Express adds an ETag, so a browser asking again after
 * that gets a 304 without the body. A change by the administrators therefore
 * reaches a phone within a day.
 */
export const REFERENCE_CACHE = 'public, max-age=86400';

/**
 * Sets REFERENCE_CACHE once the answer is ready, not before like @Header:
 * an error (a database outage) must never be kept for a day.
 */
@Injectable()
export class ReferenceCacheInterceptor implements NestInterceptor {
  intercept(context: ExecutionContext, next: CallHandler): Observable<unknown> {
    const response = context.switchToHttp().getResponse<Response>();
    return next
      .handle()
      .pipe(tap(() => response.setHeader('Cache-Control', REFERENCE_CACHE)));
  }
}

@Controller()
export class TerritoryController {
  constructor(private readonly territory: TerritoryService) {}

  @Get('communes')
  @UseInterceptors(ReferenceCacheInterceptor)
  async communes() {
    return { communes: await this.territory.communes() };
  }

  /**
   * GET /communes/locate?lat=6.17&lng=1.21: the commune of a point, to
   * propose it; the person always confirms or changes it (ADR-044).
   * { commune: null } outside Grand Lomé.
   */
  @Get('communes/locate')
  // A position is personal: no cache, not even in the browser.
  @Header('Cache-Control', 'no-store')
  async locate(@Query('lat') lat: unknown, @Query('lng') lng: unknown) {
    const point = readPoint({ lat, lng });
    if (!point) {
      throw new BadRequestException({
        message: 'Position invalide : lat et lng sont attendus en degrés.',
      });
    }
    const found = await this.territory.locate(point);
    return found
      ? { commune: found.commune, method: found.method }
      : { commune: null, method: null };
  }

  /** GET /services?category=reparation: what a listing of it may offer. */
  @Get('services')
  @UseInterceptors(ReferenceCacheInterceptor)
  async services(@Query('category') category: unknown) {
    if (typeof category !== 'string' || !/^[a-z0-9-]{1,80}$/.test(category)) {
      throw new BadRequestException({
        message: 'Indiquez la catégorie : ?category=reparation.',
      });
    }
    return { services: await this.territory.services(category) };
  }

  @Get('categories')
  @UseInterceptors(ReferenceCacheInterceptor)
  async categories(@Query('entityType') type: unknown) {
    const entityType: EntityType | undefined =
      type === 'BUSINESS' || type === 'COMMUNITY' ? type : undefined;
    return { categories: await this.territory.categories(entityType) };
  }
}
