import { EntityManager } from '@mikro-orm/core';
import { Injectable, Logger } from '@nestjs/common';
import { OnApplicationBootstrap } from '@nestjs/common/interfaces';
import { ConfigService } from '@nestjs/config';
import { isEmail } from 'class-validator';
import parsePhoneNumberFromString from 'libphonenumber-js';
import { Role } from 'src/roles/roles.constants';
import { InvitationStatus, RolesEntity } from 'src/roles/roles.entity';
import { UserEntity } from './user.entity';

@Injectable()
export class AdminUserBootstrapService implements OnApplicationBootstrap {
  private readonly logger = new Logger(AdminUserBootstrapService.name);

  constructor(
    private readonly configService: ConfigService,
    private readonly em: EntityManager,
  ) {}

  async onApplicationBootstrap(): Promise<void> {
    await this.bootstrapPhone();
    await this.bootstrapEmails();
  }

  private async bootstrapPhone(): Promise<void> {
    const rawPhone = this.configService.get<string>('ADMIN_PHONE');

    // Opt-in behavior: if ADMIN_PHONE is not set, do nothing.
    if (!rawPhone) {
      return;
    }

    const parsed = parsePhoneNumberFromString(rawPhone, 'IR');
    const normalizedPhone = parsed?.number;

    if (!normalizedPhone) {
      this.logger.warn(
        'ADMIN_PHONE is set but invalid; skipping admin bootstrap.',
      );
      return;
    }

    await this.ensureAdmin(
      { phone: normalizedPhone },
      `phone ${this.maskPhone(normalizedPhone)}`,
    );
  }

  private async bootstrapEmails(): Promise<void> {
    const rawEmail = this.configService.get<string>('ADMIN_EMAIL');

    // Opt-in behavior: if ADMIN_EMAIL is not set, do nothing.
    if (!rawEmail) {
      return;
    }

    // Comma-separated so more than one address can be granted admin.
    const addresses = rawEmail
      .split(',')
      .map((value) => value.trim().toLowerCase())
      .filter(Boolean);

    for (const email of addresses) {
      if (!isEmail(email)) {
        this.logger.warn(
          `ADMIN_EMAIL entry "${email}" is invalid; skipping that address.`,
        );
        continue;
      }

      await this.ensureAdmin({ email }, `email ${this.maskEmail(email)}`);
    }
  }

  /**
   * Ensure a user matching `where` exists and holds the `admin` role. Shared by
   * the phone and email bootstrap paths.
   */
  private async ensureAdmin(
    where: Partial<Pick<UserEntity, 'phone' | 'email'>>,
    label: string,
  ): Promise<void> {
    try {
      // use a forked EM to avoid touching the global identity map during bootstrap
      const fork = this.em.fork();

      let user = await fork.findOne(UserEntity, where, {
        populate: ['roles'] as never,
      });

      if (!user) {
        user = fork.create(UserEntity, where);
        await fork.persistAndFlush(user);
      }

      const existingRoles = user.roles?.getItems?.() ?? [];
      const hasAdminRole = existingRoles.some((r) => r.role === Role.ADMIN);

      if (!hasAdminRole) {
        const role = fork.create(RolesEntity, {
          user,
          role: Role.ADMIN,
          invitationStatus: InvitationStatus.ACCEPTED,
          description: 'bootstrapped admin role',
        });
        await fork.persistAndFlush(role);
      }

      this.logger.log(`Admin bootstrap ensured for ${label}.`);
    } catch (err: any) {
      this.logger.warn(
        'Warning: admin bootstrap failed: ' + (err?.message || err),
      );
    }
  }

  private maskPhone(phone: string): string {
    const last4 = phone.slice(-4);
    return `***${last4}`;
  }

  private maskEmail(email: string): string {
    const [local, domain] = email.split('@');
    if (!domain) {
      return '***';
    }
    const head = local.slice(0, 2);
    return `${head}***@${domain}`;
  }
}
