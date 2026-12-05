import {
  Body,
  Controller,
  Get,
  HttpCode,
  Logger,
  Param,
  ParseUUIDPipe,
  Post,
  Query,
  UseGuards,
} from '@nestjs/common';
import {
  CurrentUser,
  Roles,
  RolesGuard,
  SessionGuard,
} from '../auth/auth.guard';
import type { AuthenticatedUser } from '../auth/credentials';
import {
  readAccountsQuery,
  readDeactivationReason,
  readReactivationReason,
} from './accounts-input';
import { AccountsService } from './accounts.service';
import type { AccountDetail, AccountsPage } from './accounts.service';

const Uuid = () => new ParseUUIDPipe({ errorHttpStatusCode: 404 });

/*
 * Professional accounts (ADR-078): the administrator alone lists them,
 * deactivates and reactivates them.
 */
@Controller('admin/accounts')
@UseGuards(SessionGuard, RolesGuard)
@Roles('ADMIN')
export class AccountsController {
  private readonly logger = new Logger(AccountsController.name);

  constructor(private readonly accounts: AccountsService) {}

  @Get()
  async list(@Query() query: Record<string, unknown>): Promise<AccountsPage> {
    return this.accounts.list(readAccountsQuery(query));
  }

  @Get(':id')
  async get(
    @Param('id', Uuid()) id: string,
  ): Promise<{ account: AccountDetail }> {
    return { account: await this.accounts.get(id) };
  }

  @Post(':id/deactivate')
  @HttpCode(200)
  async deactivate(
    @CurrentUser() admin: AuthenticatedUser,
    @Param('id', Uuid()) id: string,
    @Body() body: unknown,
  ): Promise<{ account: AccountDetail; suspendedListings: number }> {
    const reason = readDeactivationReason(body);
    const suspendedListings = await this.accounts.deactivate(
      admin.id,
      id,
      reason,
    );
    this.logger.log(
      `Administrator ${admin.id} deactivated ${id} (${suspendedListings} listings suspended)`,
    );
    return { account: await this.accounts.get(id), suspendedListings };
  }

  @Post(':id/reactivate')
  @HttpCode(200)
  async reactivate(
    @CurrentUser() admin: AuthenticatedUser,
    @Param('id', Uuid()) id: string,
    @Body() body: unknown,
  ): Promise<{ account: AccountDetail }> {
    await this.accounts.reactivate(admin.id, id, readReactivationReason(body));
    this.logger.log(`Administrator ${admin.id} reactivated ${id}`);
    return { account: await this.accounts.get(id) };
  }
}
