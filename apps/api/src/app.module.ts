import { Module } from '@nestjs/common';
import { AccountsController } from './accounts/accounts.controller';
import { AccountsService } from './accounts/accounts.service';
import { TeamAlertsService } from './alerts/team-alerts.service';
import { ConfigModule } from '@nestjs/config';
import { CatalogueController } from './catalogue/catalogue.controller';
import { CatalogueService } from './catalogue/catalogue.service';
import { AuthModule } from './auth/auth.module';
import { validateEnvironment } from './config/env.validation';
import { DatabaseModule } from './database/database.module';
import { HealthController } from './health/health.controller';
import { ListingsController } from './listings/listings.controller';
import { ListingsService } from './listings/listings.service';
import { MailModule } from './mail/mail.module';
import { MediaModule } from './media/media.module';
import { ModerationController } from './moderation/moderation.controller';
import { ModerationService } from './moderation/moderation.service';
import { PharmaciesModule } from './pharmacies/pharmacies.module';
import { PublicListingsController } from './public/public-listings.controller';
import { PublicListingsService } from './public/public-listings.service';
import {
  AdminReportsController,
  PublicReportsController,
  ReportThrottleGuard,
} from './reports/reports.controller';
import { ReportsService } from './reports/reports.service';
import {
  SearchController,
  SearchEvaluationController,
  SearchThrottleGuard,
} from './search/search.controller';
import { SearchService } from './search/search.service';
import { SmsModule } from './sms/sms.module';
import { StatisticsController } from './statistics/statistics.controller';
import { StatisticsService } from './statistics/statistics.service';
import { AdminController } from './spaces/spaces.controllers';
import { TerritoryController } from './territory/territory.controller';
import { TerritoryService } from './territory/territory.service';
import {
  UsageEventsController,
  UsageStatisticsController,
} from './usage/usage.controller';
import { UsageService } from './usage/usage.service';
import {
  WeeklyAdminController,
  WeeklyController,
} from './weekly/weekly.controller';
import { WeeklyService } from './weekly/weekly.service';
import {
  AnnouncementsAdminController,
  AnnouncementsController,
} from './announcements/announcements.controller';
import { AnnouncementsService } from './announcements/announcements.service';

@Module({
  imports: [
    ConfigModule.forRoot({
      isGlobal: true,
      // The API is started from apps/api, while .env lives at the repository root.
      envFilePath: ['../../.env'],
      validate: validateEnvironment,
    }),
    DatabaseModule,
    SmsModule,
    MailModule,
    AuthModule,
    MediaModule,
    PharmaciesModule,
  ],
  controllers: [
    HealthController,
    TerritoryController,
    ListingsController,
    AdminController,
    ModerationController,
    PublicListingsController,
    PublicReportsController,
    AdminReportsController,
    SearchController,
    SearchEvaluationController,
    AccountsController,
    StatisticsController,
    UsageEventsController,
    UsageStatisticsController,
    WeeklyController,
    WeeklyAdminController,
    AnnouncementsController,
    AnnouncementsAdminController,
    CatalogueController,
  ],
  providers: [
    TerritoryService,
    ListingsService,
    ModerationService,
    PublicListingsService,
    ReportsService,
    ReportThrottleGuard,
    SearchService,
    SearchThrottleGuard,
    AccountsService,
    StatisticsService,
    UsageService,
    WeeklyService,
    AnnouncementsService,
    TeamAlertsService,
    CatalogueService,
  ],
})
export class AppModule {}
