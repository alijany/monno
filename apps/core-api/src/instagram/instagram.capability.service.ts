import { ProductCapabilitiesService } from 'src/product-capabilities/product-capabilities.service';
import { HttpService } from '@nestjs/axios';
import { Injectable, Logger } from '@nestjs/common';
import { firstValueFrom } from 'rxjs';
import { InstagramAccountEntity } from './instagram-account.entity';
import { InstagramAccountService } from './instagram.account.service';
import {
  INSTAGRAM_CAPABILITY_REQUIREMENTS,
  InstagramCapabilityName,
  InstagramSubscriptionCheckStatus,
  InstagramSubscriptionField,
  InstagramTokenCheckStatus,
} from './instagram.constants';

const GRAPH_BASE = 'https://graph.instagram.com/v21.0';

/**
 * Verifies the connected identity and owns the account-level webhook
 * subscription. App-dashboard field configuration is a separate operational
 * layer and is intentionally not inferred from this read-back.
 */
@Injectable()
export class InstagramCapabilityService {
  private readonly logger = new Logger(InstagramCapabilityService.name);

  constructor(
    private readonly httpService: HttpService,
    private readonly accounts: InstagramAccountService,
    private readonly availability: ProductCapabilitiesService,
  ) {}

  async repair(
    account: InstagramAccountEntity,
    accessToken?: string,
  ): Promise<InstagramAccountEntity> {
    this.availability.assertInstagram();
    let token: string;
    try {
      token = accessToken ?? this.accounts.getAccessToken(account);
      await this.verifyIdentity(account, token);
      await this.accounts.recordTokenCheck(
        account,
        InstagramTokenCheckStatus.VERIFIED,
      );
    } catch (error) {
      if (
        this.isInvalidToken(error) ||
        error instanceof IdentityMismatchError
      ) {
        await this.accounts.markTokenInvalid(account);
        return account;
      }

      await this.accounts.recordTokenCheck(
        account,
        InstagramTokenCheckStatus.UNAVAILABLE,
      );

      await this.accounts.recordSubscriptionCheck(
        account,
        InstagramSubscriptionCheckStatus.UNAVAILABLE,
      );
      this.logger.warn(
        `Could not verify Instagram account ${account.id}: ${this.describe(
          error,
        )}`,
      );
      return account;
    }

    try {
      const targetFields = this.targetFields(account);
      if (targetFields.length) {
        const response = await firstValueFrom(
          this.httpService.post(
            `${GRAPH_BASE}/${account.igUserId}/subscribed_apps`,
            null,
            {
              params: {
                subscribed_fields: targetFields.join(','),
                access_token: token,
              },
            },
          ),
        );
        if (response.data?.success !== true) {
          throw new Error('Instagram did not confirm the subscription update');
        }
      }

      const subscribedFields = await this.readSubscribedFields(account, token);
      await this.accounts.recordSubscriptionCheck(
        account,
        InstagramSubscriptionCheckStatus.VERIFIED,
        subscribedFields,
      );
    } catch (error) {
      if (this.isInvalidToken(error)) {
        await this.accounts.markTokenInvalid(account);
        return account;
      }

      await this.accounts.recordSubscriptionCheck(
        account,
        InstagramSubscriptionCheckStatus.UNAVAILABLE,
      );
      this.logger.warn(
        `Could not repair Instagram subscriptions for account ${
          account.id
        }: ${this.describe(error)}`,
      );
    }

    return account;
  }

  private async verifyIdentity(
    account: InstagramAccountEntity,
    token: string,
  ): Promise<void> {
    const response = await firstValueFrom(
      this.httpService.get(`${GRAPH_BASE}/me`, {
        params: {
          fields: 'user_id,username',
          access_token: token,
        },
      }),
    );

    if (
      typeof response.data?.user_id !== 'string' ||
      response.data.user_id !== account.igUserId
    ) {
      throw new IdentityMismatchError();
    }
  }

  private targetFields(
    account: InstagramAccountEntity,
  ): InstagramSubscriptionField[] {
    if (!account.grantSource || !account.grantsVerifiedAt) return [];

    return (['comments', 'messages'] as InstagramCapabilityName[])
      .filter((capability) =>
        INSTAGRAM_CAPABILITY_REQUIREMENTS[capability].scopes.every((scope) =>
          account.scopes?.includes(scope),
        ),
      )
      .map(
        (capability) =>
          INSTAGRAM_CAPABILITY_REQUIREMENTS[capability].subscription,
      )
      .filter(
        (field): field is InstagramSubscriptionField => field !== undefined,
      );
  }

  private async readSubscribedFields(
    account: InstagramAccountEntity,
    token: string,
  ): Promise<string[]> {
    const response = await firstValueFrom(
      this.httpService.get(
        `${GRAPH_BASE}/${account.igUserId}/subscribed_apps`,
        { params: { access_token: token } },
      ),
    );

    const data = response.data?.data;
    if (!Array.isArray(data) || data.length > 1) {
      throw new Error('Instagram returned an ambiguous subscription response');
    }
    if (data.length === 0) return [];

    const fields = data[0]?.subscribed_fields;
    if (
      !Array.isArray(fields) ||
      fields.some((field) => typeof field !== 'string')
    ) {
      throw new Error('Instagram returned malformed subscription fields');
    }

    return [...new Set(fields)];
  }

  private isInvalidToken(error: unknown): boolean {
    const response = (
      error as {
        response?: { status?: number; data?: { error?: { code?: number } } };
      }
    )?.response;
    return response?.status === 401 || response?.data?.error?.code === 190;
  }

  private describe(error: unknown): string {
    const response = (error as { response?: { status?: number } })?.response;
    return response?.status
      ? `Meta HTTP ${response.status}`
      : (error as Error)?.message ?? 'unknown error';
  }
}

class IdentityMismatchError extends Error {}
