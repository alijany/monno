import * as redisStore from '@keyv/redis'; // Import redisStore
import { HttpModule } from '@nestjs/axios';
import { CacheModule } from '@nestjs/cache-manager'; // Import CacheModule
import { Module } from '@nestjs/common';
import { ConfigModule, ConfigService } from '@nestjs/config'; // Import ConfigModule
import { JwtModule } from '@nestjs/jwt';
import { AgencyModule } from 'src/agency/agency.module';
import { NormalizeNumbersPipe } from 'src/libs/utils/pipe.normalizeNumbers';
import { MailModule } from 'src/mail/mail.module';
import { SmsModule } from 'src/sms/sms.module';
import { RolesModule } from '../roles/roles.module';
import { UserModule } from '../user/user.module';
import { AuthController } from './auth.controller';
import { AuthService } from './auth.service';
import { GoogleOAuthService } from './google.oauth.service';
import { JwtAuthGuard } from './guards/jwt-auth.guard';
import { RolesGuard } from './guards/roles.guard';
import { JwtStrategy } from './strategies/jwt.strategy';

@Module({
  imports: [
    ConfigModule,
    // The two HTTPS calls the Google code exchange is made of; nothing here
    // keeps a provider token afterwards.
    HttpModule,
    CacheModule.registerAsync({
      // Configure CacheModule
      useFactory: (configService: ConfigService) => ({
        store: redisStore,
        // Trailing `/<db>` isolates the OTP / OAuth-state cache the same way the
        // Bull queues are isolated (see REDIS_DB in .env.example).
        uri: `redis://${configService.get('REDIS_HOST')}:${configService.get(
          'REDIS_PORT',
        )}/${configService.get('REDIS_DB') ?? 0}`,
        password: configService.get('REDIS_PASSWORD'),
        // ttl: 300000, // Optional: Default TTL for cache entries (e.g., 5 minutes in ms)
      }),
      inject: [ConfigService],
      isGlobal: true, // Make CacheModule global if used elsewhere, or keep local
    }),
    JwtModule.registerAsync({
      useFactory: (configService: ConfigService) => ({
        secret: configService.get<string>('JWT_SECRET'),
        signOptions: {
          expiresIn: configService.get('ACCESS_TOKEN_TTL', '15m'),
        },
      }),
      inject: [ConfigService],
    }),
    UserModule,
    SmsModule,
    MailModule,
    RolesModule,
    // For claiming agency invitations at OTP verification. One-way: nothing
    // under agency/ imports this module — its guards reference JwtAuthGuard as
    // a class, which Nest instantiates in the consuming module's context.
    AgencyModule,
  ],
  providers: [
    AuthService,
    GoogleOAuthService,
    NormalizeNumbersPipe,
    JwtStrategy,
    JwtAuthGuard,
    RolesGuard,
  ],
  controllers: [AuthController],
  exports: [AuthService],
})
export class AuthModule {}
