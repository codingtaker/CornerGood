import {
  Body,
  Controller,
  Get,
  HttpCode,
  ParseUUIDPipe,
  Param,
  Patch,
  Post,
  UseGuards,
} from '@nestjs/common';
import { Roles, RolesGuard, SessionGuard } from '../auth/auth.guard';
import {
  readCatalogueChange,
  readCatalogueName,
  readDirection,
  readNewCategory,
} from './catalogue-input';
import { CatalogueService, type CatalogueCategory } from './catalogue.service';

const Uuid = () => new ParseUUIDPipe({ errorHttpStatusCode: 404 });

/**
 * The catalogue screen (UC12, ADR-083). The whole team reads it; only the
 * administrator changes it, as other decisions that touch the whole site
 * (ADR-010). A method's @Roles replaces the class one. Every change answers
 * with the whole catalogue, which the screen redraws.
 */
@Controller('admin/catalogue')
@UseGuards(SessionGuard, RolesGuard)
@Roles('MODERATOR', 'ADMIN')
export class CatalogueController {
  constructor(private readonly catalogue: CatalogueService) {}

  @Get()
  async list(): Promise<{ categories: CatalogueCategory[] }> {
    return { categories: await this.catalogue.list() };
  }

  @Post('categories')
  @HttpCode(201)
  @Roles('ADMIN')
  async createCategory(
    @Body() body: unknown,
  ): Promise<{ categories: CatalogueCategory[] }> {
    return {
      categories: await this.catalogue.createCategory(readNewCategory(body)),
    };
  }

  @Patch('categories/:id')
  @Roles('ADMIN')
  async changeCategory(
    @Param('id', Uuid()) id: string,
    @Body() body: unknown,
  ): Promise<{ categories: CatalogueCategory[] }> {
    return {
      categories: await this.catalogue.changeCategory(
        id,
        readCatalogueChange(body),
      ),
    };
  }

  @Post('categories/:id/move')
  @HttpCode(200)
  @Roles('ADMIN')
  async moveCategory(
    @Param('id', Uuid()) id: string,
    @Body() body: unknown,
  ): Promise<{ categories: CatalogueCategory[] }> {
    return {
      categories: await this.catalogue.moveCategory(id, readDirection(body)),
    };
  }

  @Post('categories/:id/services')
  @HttpCode(201)
  @Roles('ADMIN')
  async createService(
    @Param('id', Uuid()) id: string,
    @Body() body: unknown,
  ): Promise<{ categories: CatalogueCategory[] }> {
    return {
      categories: await this.catalogue.createService(
        id,
        readCatalogueName(body),
      ),
    };
  }

  @Patch('services/:id')
  @Roles('ADMIN')
  async changeService(
    @Param('id', Uuid()) id: string,
    @Body() body: unknown,
  ): Promise<{ categories: CatalogueCategory[] }> {
    return {
      categories: await this.catalogue.changeService(
        id,
        readCatalogueChange(body),
      ),
    };
  }
}
