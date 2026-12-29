import { Module } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type { AppEnvironment } from '../config/env.validation';
import { KondjigbaleClient } from './kondjigbale.client';
import { OnDutyPharmaciesController } from './on-duty-pharmacies.controller';
import {
  KONDJIGBALE_CLIENT,
  OnDutyPharmaciesService,
} from './on-duty-pharmacies.service';

@Module({
  controllers: [OnDutyPharmaciesController],
  providers: [
    {
      provide: KONDJIGBALE_CLIENT,
      inject: [ConfigService],
      useFactory: (config: ConfigService<AppEnvironment, true>) => {
        const settings = config.get('KONDJIGBALE', { infer: true });
        return settings ? new KondjigbaleClient(settings) : null;
      },
    },
    OnDutyPharmaciesService,
  ],
})
export class PharmaciesModule {}
