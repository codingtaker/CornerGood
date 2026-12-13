import {
  BadRequestException,
  Body,
  Controller,
  Get,
  HttpCode,
  HttpException,
  Post,
  Query,
  Req,
  Res,
  UseGuards,
} from '@nestjs/common';
import type { Request, Response } from 'express';
import { Roles, RolesGuard, SessionGuard } from '../auth/auth.guard';
import { clientKey, tooManyAttemptsMessage } from '../auth/throttle';
import { ThrottleService } from '../auth/throttle.service';
import { readUsageEvent } from './usage-input';
import {
  USAGE_WEEKS,
  UsageService,
  type UsageStatistics,
} from './usage.service';

/*
 * What the browser tells of its use (ADR-104): a visit once a week, or a tap
 * on a contact. Anyone may send it, without an account; only the listed
 * fields are taken, and the address only counts against a limit, never kept.
 */
@Controller('events')
export class UsageEventsController {
  constructor(
    private readonly usage: UsageService,
    private readonly throttle: ThrottleService,
  ) {}

  @Post()
  @HttpCode(204)
  async record(
    @Body() body: unknown,
    @Req() request: Request,
    @Res({ passthrough: true }) response: Response,
  ): Promise<void> {
    const key = `usage:ip:${clientKey(request.ip)}`;
    const seconds = await this.throttle.retryAfter([key]);
    if (seconds > 0) {
      response.setHeader('Retry-After', String(seconds));
      throw new HttpException(
        { message: tooManyAttemptsMessage(seconds) },
        429,
      );
    }
    await this.throttle.record(key, this.throttle.policies.usageIp);
    const input = readUsageEvent(body);
    if (!input) {
      throw new BadRequestException({
        message: 'Vérifiez les champs indiqués.',
      });
    }
    await this.usage.record(input);
  }
}

/** The figures of use, for the whole team (ADR-079, ADR-104). */
@Controller('admin/statistics/usage')
@UseGuards(SessionGuard, RolesGuard)
@Roles('MODERATOR', 'ADMIN')
export class UsageStatisticsController {
  constructor(private readonly usage: UsageService) {}

  @Get()
  async get(@Query('weeks') raw: unknown): Promise<UsageStatistics> {
    const weeks =
      raw === undefined || raw === ''
        ? 12
        : USAGE_WEEKS.find((value) => String(value) === raw);
    if (!weeks) {
      throw new BadRequestException({
        message: 'Vérifiez les champs indiqués.',
        fields: { weeks: 'Nombre de semaines : 4, 12 ou 52.' },
      });
    }
    return this.usage.statistics(weeks);
  }
}
