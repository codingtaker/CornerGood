import {
  Controller,
  Get,
  NotFoundException,
  Param,
  Res,
  StreamableFile,
} from '@nestjs/common';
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

  /** The id follows the photo: another photo has another address. */
  @Get('photos/:id')
  photo(
    @Param('id') id: string,
    @Res({ passthrough: true }) response: Response,
  ): StreamableFile {
    const photo = this.pharmacies.photo(id);
    if (!photo) throw new NotFoundException();
    response.setHeader('Cache-Control', 'public, max-age=86400');
    return new StreamableFile(photo, {
      type: 'image/webp',
      disposition: 'inline',
      length: photo.length,
    });
  }
}
