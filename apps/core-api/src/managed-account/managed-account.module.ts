import { MikroOrmModule } from '@mikro-orm/nestjs';
import { Module } from '@nestjs/common';
import { RolesEntity } from 'src/roles/roles.entity';
import { SmsModule } from 'src/sms/sms.module';
import { UserEntity } from 'src/user/user.entity';
import { ManagedAccountService } from './managed-account.service';

/**
 * Accounts staff create or correct on someone's behalf. Shared by the agency
 * and partner domains; owns no entity and no route of its own.
 */
@Module({
  imports: [MikroOrmModule.forFeature([UserEntity, RolesEntity]), SmsModule],
  providers: [ManagedAccountService],
  exports: [ManagedAccountService],
})
export class ManagedAccountModule {}
