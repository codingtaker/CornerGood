import {
  BadRequestException,
  Controller,
  Get,
  Header,
  Query,
  UseGuards,
} from '@nestjs/common';
import { Roles, RolesGuard, SessionGuard } from '../auth/auth.guard';
import {
  PERIODS,
  statisticsCsv,
  StatisticsService,
  type Period,
  type Statistics,
} from './statistics.service';

function readPeriod(value: unknown): Period {
  if (value === undefined || value === '') return '30';
  if (
    typeof value === 'string' &&
    (PERIODS as readonly string[]).includes(value)
  ) {
    return value as Period;
  }
  throw new BadRequestException({
    message: 'Vérifiez les champs indiqués.',
    fields: { period: 'Période inconnue : 30, 90 ou all.' },
  });
}

/*
 * Figures of the back-office (ADR-079): the whole team, counts only, nothing
 * personal. ?period=30|90|all (30 by default).
 */
@Controller('admin/statistics')
@UseGuards(SessionGuard, RolesGuard)
@Roles('MODERATOR', 'ADMIN')
export class StatisticsController {
  constructor(private readonly statistics: StatisticsService) {}

  @Get()
  async get(@Query('period') period: unknown): Promise<Statistics> {
    return this.statistics.compute(readPeriod(period));
  }

  /** The same figures as a spreadsheet (CSV), to reuse in the dissertation. */
  @Get('export')
  @Header('Content-Type', 'text/csv; charset=utf-8')
  @Header('Cache-Control', 'no-store')
  @Header(
    'Content-Disposition',
    'attachment; filename="cornergood-statistiques.csv"',
  )
  async export(@Query('period') period: unknown): Promise<string> {
    const key = readPeriod(period);
    return statisticsCsv(await this.statistics.compute(key));
  }
}
