import { Controller, Get, Res } from '@nestjs/common';
import type { Response } from 'express';
import {
  OnDutyPharmaciesService,
  type OnDutyAnswer,
} from './on-duty-pharmacies.service';

/** The on-duty pharmacies of the week, for everyone. */
@Controller('pharmacies')
export class OnDutyPharmaciesController {
  constructor(private readonly pharmacies: OnDutyPharmaciesService) {}

  @Get('on-duty')
  async onDuty(
    @Res({ passthrough: true }) response: Response,
  ): Promise<OnDutyAnswer> {
    const answer = await this.pharmacies.current();
    // A minute only: at midnight on the last day, the list is no longer true.
    response.setHeader('Cache-Control', 'public, max-age=60');
    return answer;
  }
}
