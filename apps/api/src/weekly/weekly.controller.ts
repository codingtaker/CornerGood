import {
  BadRequestException,
  Body,
  Controller,
  Get,
  Header,
  HttpCode,
  Param,
  ParseUUIDPipe,
  Post,
  Put,
  Res,
  StreamableFile,
  UploadedFile,
  UseFilters,
  UseGuards,
  UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { memoryStorage } from 'multer';
import type { Response } from 'express';
import { InvalidInputError } from '../auth/account-input';
import {
  CurrentUser,
  Roles,
  RolesGuard,
  SessionGuard,
} from '../auth/auth.guard';
import type { AuthenticatedUser } from '../auth/credentials';
import {
  UploadErrorFilter,
  UploadThrottleGuard,
} from '../media/media.controller';
import { MAX_PHOTO_BYTES } from '../media/photo-processor';
import { readWeekStart, readWeeklyEdition } from './weekly-input';
import {
  WeeklyService,
  type WeeklyEdition,
  type WeeklyPage,
} from './weekly.service';

const Uuid = () => new ParseUUIDPipe({ errorHttpStatusCode: 404 });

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

  /** The photo of a published news item (ADR-107). */
  @Get('photos/:id')
  @Header('Content-Disposition', 'inline')
  async photo(
    @Param('id', Uuid()) id: string,
    @Res({ passthrough: true }) response: Response,
  ): Promise<StreamableFile> {
    const photo = await this.weekly.readPhoto(id, false);
    // Never changes under its id; an hour, so an unpublished week fades fast.
    response.setHeader('Cache-Control', 'public, max-age=3600');
    return new StreamableFile(photo, {
      type: 'image/webp',
      length: photo.length,
    });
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

  /** A photo for a news item, sent before the week is saved (ADR-107). */
  @Post('photos')
  @HttpCode(201)
  @UseGuards(UploadThrottleGuard)
  @UseFilters(UploadErrorFilter)
  @UseInterceptors(
    FileInterceptor('file', {
      storage: memoryStorage(),
      limits: { fileSize: MAX_PHOTO_BYTES, files: 1, fields: 0, parts: 1 },
    }),
  )
  async addPhoto(
    @UploadedFile() file: Express.Multer.File | undefined,
  ): Promise<{ photo: { id: string } }> {
    if (!file) throw new BadRequestException();
    return { photo: await this.weekly.addPhoto(file.buffer) };
  }

  /** Not cached: the photo may belong to a week not yet published. */
  @Get('photos/:id')
  @Header('Content-Disposition', 'inline')
  async photo(@Param('id', Uuid()) id: string): Promise<StreamableFile> {
    const photo = await this.weekly.readPhoto(id, true);
    return new StreamableFile(photo, {
      type: 'image/webp',
      length: photo.length,
    });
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
