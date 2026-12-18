import {
  BadRequestException,
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  Param,
  ParseUUIDPipe,
  Post,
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
import { readAnnouncement } from './announcement-input';
import {
  AnnouncementsService,
  type Announcement,
} from './announcements.service';

/** The announcements, for everyone, visitor or professional (ADR-108). */
@Controller('announcements')
export class AnnouncementsController {
  constructor(private readonly announcements: AnnouncementsService) {}

  @Get()
  async list(
    @Res({ passthrough: true }) response: Response,
  ): Promise<{ data: Announcement[] }> {
    // A minute: an outage notice reaches everyone quickly.
    response.setHeader('Cache-Control', 'public, max-age=60');
    return { data: await this.announcements.list() };
  }
}

/** Written and taken back by the administrator alone (ADR-108). */
@Controller('admin/announcements')
@UseGuards(SessionGuard, RolesGuard)
@Roles('ADMIN')
export class AnnouncementsAdminController {
  constructor(private readonly announcements: AnnouncementsService) {}

  @Get()
  async list(): Promise<{ data: Announcement[] }> {
    return { data: await this.announcements.list() };
  }

  @Post()
  @HttpCode(201)
  async publish(
    @CurrentUser() user: AuthenticatedUser,
    @Body() body: unknown,
  ): Promise<{ announcement: Announcement }> {
    try {
      return {
        announcement: await this.announcements.publish(
          readAnnouncement(body),
          user.id,
        ),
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

  @Delete(':id')
  @HttpCode(204)
  async remove(
    @Param('id', new ParseUUIDPipe({ errorHttpStatusCode: 404 })) id: string,
  ): Promise<void> {
    await this.announcements.remove(id);
  }
}
