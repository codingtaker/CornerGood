import {
  BadRequestException,
  Body,
  Controller,
  Get,
  HttpCode,
  Param,
  Post,
  Put,
  Res,
  UseGuards,
} from '@nestjs/common';
import type { Response } from 'express';
import { InvalidInputError } from '../auth/account-input';
import {
  CurrentUser,
  Roles,
  RolesGuard,
  SessionGuard,
} from '../auth/auth.guard';
import type { AuthenticatedUser } from '../auth/credentials';
import { readWeekStart, readWeeklyEdition } from './weekly-input';
import {
  WeeklyService,
  type WeeklyEdition,
  type WeeklyPage,
} from './weekly.service';

/** « Cette semaine », for everyone (ADR-106). */
@Controller('weekly')
export class WeeklyController {
  constructor(private readonly weekly: WeeklyService) {}

  @Get()
  async page(
    @Res({ passthrough: true }) response: Response,
  ): Promise<WeeklyPage> {
    response.setHeader('Cache-Control', 'public, max-age=60');
    return this.weekly.page();
  }
}

function week(value: string): string {
  const start = readWeekStart(value);
  if (!start) {
    throw new BadRequestException({
      message: 'Vérifiez les champs indiqués.',
      fields: { week: 'Choisissez un lundi, au format AAAA-MM-JJ.' },
    });
  }
  return start;
}

/** Written and published by the administrator alone (ADR-106). */
@Controller('admin/weekly')
@UseGuards(SessionGuard, RolesGuard)
@Roles('ADMIN')
export class WeeklyAdminController {
  constructor(private readonly weekly: WeeklyService) {}

  @Get()
  current(): { weekStart: string } {
    return { weekStart: this.weekly.currentWeek() };
  }

  @Get(':week')
  async get(@Param('week') value: string): Promise<{ edition: WeeklyEdition }> {
    return { edition: await this.weekly.get(week(value)) };
  }

  @Put(':week')
  async save(
    @Param('week') value: string,
    @Body() body: unknown,
  ): Promise<{ edition: WeeklyEdition }> {
    const start = week(value);
    try {
      return {
        edition: await this.weekly.save(start, readWeeklyEdition(body)),
      };
    } catch (error) {
      if (error instanceof InvalidInputError) {
        throw new BadRequestException({
          message: 'Vérifiez les champs indiqués.',
          fields: error.problems,
        });
      }
      throw error;
    }
  }

  @Post(':week/publish')
  @HttpCode(200)
  async publish(
    @CurrentUser() user: AuthenticatedUser,
    @Param('week') value: string,
  ): Promise<{ edition: WeeklyEdition }> {
    return { edition: await this.weekly.publish(week(value), user.id) };
  }

  @Post(':week/unpublish')
  @HttpCode(200)
  async unpublish(
    @Param('week') value: string,
  ): Promise<{ edition: WeeklyEdition }> {
    return { edition: await this.weekly.unpublish(week(value)) };
  }
}
