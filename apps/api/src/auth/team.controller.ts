import {
  BadRequestException,
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  Logger,
  Param,
  ParseUUIDPipe,
  Post,
  UseGuards,
} from '@nestjs/common';
import { normalisePhone } from './account-input';
import { CurrentUser, Roles, RolesGuard, SessionGuard } from './auth.guard';
import type { AuthenticatedUser } from './credentials';
import { TeamService } from './team.service';
import type { TeamMember } from './team.service';

/*
 * The moderation team (ADR-010, ADR-076): the administrator names a
 * moderator among the signed-up accounts, by phone number, and may take the
 * role back. Administrator only.
 */
@Controller('admin/team')
@UseGuards(SessionGuard, RolesGuard)
@Roles('ADMIN')
export class TeamController {
  private readonly logger = new Logger(TeamController.name);

  constructor(private readonly team: TeamService) {}

  @Get()
  async list(): Promise<{ members: TeamMember[] }> {
    return { members: await this.team.list() };
  }

  @Post('moderators')
  @HttpCode(201)
  async promote(
    @CurrentUser() admin: AuthenticatedUser,
    @Body() body: unknown,
  ): Promise<{ member: TeamMember }> {
    const raw =
      typeof body === 'object' && body !== null
        ? (body as { phone?: unknown }).phone
        : undefined;
    const phone = normalisePhone(raw);
    if (!phone) {
      throw new BadRequestException({
        message: 'Vérifiez les champs indiqués.',
        fields: { phone: 'Numéro invalide. Exemple : 90 12 34 56.' },
      });
    }
    const member = await this.team.promote(phone);
    // Who changed whose role: the trace of an administrative act.
    this.logger.log(`Administrator ${admin.id} made ${member.id} a moderator`);
    return { member };
  }

  @Delete('moderators/:id')
  @HttpCode(204)
  async demote(
    @CurrentUser() admin: AuthenticatedUser,
    @Param('id', new ParseUUIDPipe({ errorHttpStatusCode: 404 })) id: string,
  ): Promise<void> {
    await this.team.demote(id);
    this.logger.log(
      `Administrator ${admin.id} took the moderator role from ${id}`,
    );
  }
}
