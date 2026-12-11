import {
  BadRequestException,
  Body,
  Controller,
  Get,
  Header,
  HttpCode,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Query,
  StreamableFile,
  UseGuards,
} from '@nestjs/common';
import { InvalidInputError } from '../auth/account-input';
import { readListingDetails, readPosition } from '../listings/listing-input';
import {
  CurrentUser,
  Roles,
  RolesGuard,
  SessionGuard,
} from '../auth/auth.guard';
import type { AuthenticatedUser } from '../auth/credentials';
import { MediaService } from '../media/media.service';
import { readDirectoryQuery } from './directory-input';
import {
  ModerationService,
  readEscalationNote,
  readReason,
  readVerification,
} from './moderation.service';
import type {
  DirectoryPage,
  ModerationListing,
  ModerationPhoto,
  QueuedListing,
} from './moderation.service';

const Uuid = () => new ParseUUIDPipe({ errorHttpStatusCode: 404 });

/** What the body says, refused field by field as on the professional's side. */
function checked<T>(read: (body: unknown) => T, body: unknown): T {
  try {
    return read(body);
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

/*
 * Back-office (S4). Every route needs a session and the MODERATOR or ADMIN
 * role; approving or rejecting a listing is the administrator's alone
 * (ADR-010), and so are suspending and correcting a published one; asking
 * for corrections is the moderator's too. A method's @Roles replaces the
 * class one.
 */
@Controller('admin')
@UseGuards(SessionGuard, RolesGuard)
@Roles('MODERATOR', 'ADMIN')
export class ModerationController {
  constructor(
    private readonly moderation: ModerationService,
    private readonly media: MediaService,
  ) {}

  @Get('moderation')
  async queue(): Promise<{ listings: QueuedListing[] }> {
    return { listings: await this.moderation.queue() };
  }

  /** The list of all listings, filtered (ADR-077): the whole team. */
  @Get('listings')
  async directory(
    @Query() query: Record<string, unknown>,
  ): Promise<DirectoryPage> {
    return this.moderation.directory(readDirectoryQuery(query));
  }

  @Get('listings/:id')
  async get(
    @Param('id', Uuid()) id: string,
  ): Promise<{ listing: ModerationListing }> {
    return { listing: await this.moderation.get(id) };
  }

  @Post('listings/:id/approve')
  @HttpCode(200)
  @Roles('ADMIN')
  async approve(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id', Uuid()) id: string,
  ): Promise<{ listing: ModerationListing }> {
    return { listing: await this.moderation.approve(user.id, id) };
  }

  @Post('listings/:id/reject')
  @HttpCode(200)
  @Roles('ADMIN')
  async reject(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id', Uuid()) id: string,
    @Body() body: unknown,
  ): Promise<{ listing: ModerationListing }> {
    const reason = readReason(body);
    return { listing: await this.moderation.reject(user.id, id, reason) };
  }

  /**
   * Sends a listing under review back to its professional, with what to
   * correct (ADR-072). The moderator's own decision: the class roles apply.
   */
  @Post('listings/:id/request-changes')
  @HttpCode(200)
  async requestChanges(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id', Uuid()) id: string,
    @Body() body: unknown,
  ): Promise<{ listing: ModerationListing }> {
    const reason = readReason(body);
    return {
      listing: await this.moderation.requestChanges(user.id, id, reason),
    };
  }

  /**
   * A moderator hands what waits to the administrator, with a note (UC24,
   * ADR-083). The administrator decides himself: no use for him.
   */
  @Post('listings/:id/escalate')
  @HttpCode(200)
  @Roles('MODERATOR')
  async escalate(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id', Uuid()) id: string,
    @Body() body: unknown,
  ): Promise<{ listing: ModerationListing }> {
    const note = readEscalationNote(body);
    return { listing: await this.moderation.escalate(user.id, id, note) };
  }

  /**
   * The team checked the listing by a visit or a call (ADR-080): moderators
   * and the administrator, the class roles apply.
   */
  @Post('listings/:id/verify')
  @HttpCode(200)
  async verify(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id', Uuid()) id: string,
    @Body() body: unknown,
  ): Promise<{ listing: ModerationListing }> {
    const input = readVerification(body, false);
    return { listing: await this.moderation.verify(user.id, id, input) };
  }

  /** The team could not confirm it: a note says why (ADR-080). */
  @Post('listings/:id/unverify')
  @HttpCode(200)
  async unverify(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id', Uuid()) id: string,
    @Body() body: unknown,
  ): Promise<{ listing: ModerationListing }> {
    const input = readVerification(body, true);
    return { listing: await this.moderation.unverify(user.id, id, input) };
  }

  /** A published listing leaves the public side, with a reason (ADR-071). */
  @Post('listings/:id/suspend')
  @HttpCode(200)
  @Roles('ADMIN')
  async suspend(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id', Uuid()) id: string,
    @Body() body: unknown,
  ): Promise<{ listing: ModerationListing }> {
    const reason = readReason(body);
    return { listing: await this.moderation.suspend(user.id, id, reason) };
  }

  /**
   * A published, suspended or refused listing is archived for good, its
   * photos deleted, with a reason kept in the log (ADR-087).
   */
  @Post('listings/:id/archive')
  @HttpCode(200)
  @Roles('ADMIN')
  async archive(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id', Uuid()) id: string,
    @Body() body: unknown,
  ): Promise<{ listing: ModerationListing }> {
    const reason = readReason(body);
    return { listing: await this.moderation.archive(user.id, id, reason) };
  }

  @Post('listings/:id/reinstate')
  @HttpCode(200)
  @Roles('ADMIN')
  async reinstate(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id', Uuid()) id: string,
  ): Promise<{ listing: ModerationListing }> {
    return { listing: await this.moderation.reinstate(user.id, id) };
  }

  /**
   * The administrator corrects a published or suspended listing at once,
   * saying what was corrected (ADR-073).
   */
  @Patch('listings/:id')
  @Roles('ADMIN')
  async edit(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id', Uuid()) id: string,
    @Body() body: unknown,
  ): Promise<{ listing: ModerationListing }> {
    const details = checked(readListingDetails, body);
    const reason = readReason(body);
    return {
      listing: await this.moderation.editListing(user.id, id, details, reason),
    };
  }

  /** The same for the position of a fixed place (ADR-098). */
  @Patch('listings/:id/position')
  @Roles('ADMIN')
  async editPosition(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id', Uuid()) id: string,
    @Body() body: unknown,
  ): Promise<{ listing: ModerationListing }> {
    const position = checked(readPosition, body);
    const reason = readReason(body);
    return {
      listing: await this.moderation.editPosition(
        user.id,
        id,
        position,
        reason,
      ),
    };
  }

  /** The change proposed for a published listing becomes public (ADR-008). */
  @Post('listings/:id/revision/approve')
  @HttpCode(200)
  @Roles('ADMIN')
  async approveRevision(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id', Uuid()) id: string,
  ): Promise<{ listing: ModerationListing }> {
    return { listing: await this.moderation.approveRevision(user.id, id) };
  }

  @Post('listings/:id/revision/reject')
  @HttpCode(200)
  @Roles('ADMIN')
  async rejectRevision(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id', Uuid()) id: string,
    @Body() body: unknown,
  ): Promise<{ listing: ModerationListing }> {
    const reason = readReason(body);
    return {
      listing: await this.moderation.rejectRevision(user.id, id, reason),
    };
  }

  /** Not cached (no-store on every answer): this photo may not be public. */
  @Get('media/:id')
  @Header('Content-Disposition', 'inline')
  async photo(@Param('id', Uuid()) id: string): Promise<StreamableFile> {
    const photo = await this.media.readForModeration(id);
    return new StreamableFile(photo, {
      type: 'image/webp',
      length: photo.length,
    });
  }

  @Post('media/:id/approve')
  @HttpCode(200)
  async approvePhoto(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id', Uuid()) id: string,
  ): Promise<{ photo: ModerationPhoto }> {
    return { photo: await this.moderation.decidePhoto(user.id, id, null) };
  }

  @Post('media/:id/reject')
  @HttpCode(200)
  async rejectPhoto(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id', Uuid()) id: string,
    @Body() body: unknown,
  ): Promise<{ photo: ModerationPhoto }> {
    const reason = readReason(body);
    return { photo: await this.moderation.decidePhoto(user.id, id, reason) };
  }
}
