import { MikroORM } from '@mikro-orm/core';
import { MikroOrmModule } from '@mikro-orm/nestjs';
import { PostgreSqlDriver } from '@mikro-orm/postgresql';
import { getQueueToken } from '@nestjs/bull';
import {
  CanActivate,
  ExecutionContext,
  INestApplication,
  Injectable,
  Module,
  OnModuleInit,
} from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { Test } from '@nestjs/testing';
import { JwtAuthGuard } from 'src/auth/guards/jwt-auth.guard';
import { RolesEntity } from 'src/roles/roles.entity';
import { UserEntity } from 'src/user/user.entity';
import { CodedExceptionFilter } from 'src/libs/error/error.filter.coded';
import { PayableService } from '../payable.service';
import { PAYMENT_QUEUE } from '../payment.constants';
import { PaymentModule } from '../payment.module';
import { paymentModules } from '../payment.modules';
import { MockGatewayModule } from '../providers/mock/mock-gateway.module';
import type { PayableSettledEvent } from '../payment.types';

/**
 * PostgreSQL-backed harness for the payment core's integration tests.
 *
 * Needs `PAYMENT_TEST_DATABASE_URL` pointing at a database it may wipe (it
 * refreshes the schema). Without it the integration suites are skipped, so
 * the default `pnpm test` stays database-free.
 */
export const TEST_DATABASE_URL = process.env.PAYMENT_TEST_DATABASE_URL;
export const describeWithDatabase = TEST_DATABASE_URL
  ? describe
  : describe.skip;

export const TEST_PURPOSE = 'test.purpose';

/** Every call the test purpose's handler received, across app restarts. */
export const handlerCalls: PayableSettledEvent[] = [];

/** A domain module, as a project would write one, registering one purpose. */
@Module({ imports: [PaymentModule] })
class TestPurposeModule implements OnModuleInit {
  constructor(private readonly payables: PayableService) {}

  onModuleInit() {
    this.payables.registerPayableHandler(TEST_PURPOSE, async (event) => {
      handlerCalls.push(event);
    });
  }
}

/**
 * Stands in for JWT authentication in tests only: `x-test-user: <id>` sets
 * the caller. Never wired outside this harness.
 */
@Injectable()
class HeaderAuthGuard implements CanActivate {
  canActivate(context: ExecutionContext) {
    const req = context.switchToHttp().getRequest();
    const id = Number(req.headers['x-test-user']);
    if (!id) return false;
    req.user = { id };
    return true;
  }
}

/** Jobs are recorded, never run: tests call the workers explicitly. */
export const queuedJobs: string[] = [];
const queueStub = {
  add: async (name: string) => {
    queuedJobs.push(name);
    return {};
  },
  process: () => undefined,
  on: () => undefined,
  close: async () => undefined,
};

export interface Harness {
  app: INestApplication;
  orm: MikroORM;
  close(): Promise<void>;
}

/**
 * Boots the payment core like `AppModule` does. `production: true` uses the
 * real `paymentModules` gate with `NODE_ENV=production`, to prove the mock
 * gateway is absent; otherwise the mock module is imported directly.
 */
export async function createHarness(
  options: { production?: boolean; refreshSchema?: boolean } = {},
): Promise<Harness> {
  const previousEnv = process.env.NODE_ENV;
  process.env.NODE_ENV = options.production ? 'production' : 'test';
  process.env.PAYMENT_PUBLIC_API_URL = 'http://api.test/api/v1';
  process.env.APP_PUBLIC_URL = 'http://app.test';

  const moduleRef = await Test.createTestingModule({
    imports: [
      ConfigModule.forRoot({ isGlobal: true, ignoreEnvFile: true }),
      MikroOrmModule.forRoot({
        driver: PostgreSqlDriver,
        clientUrl: TEST_DATABASE_URL,
        entities: [UserEntity, RolesEntity],
        autoLoadEntities: true,
        allowGlobalContext: true,
        debug: false,
      }),
      ...(options.production
        ? paymentModules
        : [PaymentModule, MockGatewayModule]),
      TestPurposeModule,
    ],
  })
    .overrideProvider(getQueueToken(PAYMENT_QUEUE))
    .useValue(queueStub)
    .overrideGuard(JwtAuthGuard)
    .useClass(HeaderAuthGuard)
    .compile();

  const app = moduleRef.createNestApplication();
  app.useGlobalFilters(new CodedExceptionFilter());
  const orm = app.get(MikroORM);
  if (options.refreshSchema) {
    await orm.getSchemaGenerator().refreshDatabase();
  }
  await app.init();

  return {
    app,
    orm,
    close: async () => {
      await app.close();
      process.env.NODE_ENV = previousEnv;
    },
  };
}

let phoneSeq = 0;
export async function createUser(orm: MikroORM): Promise<UserEntity> {
  const em = orm.em.fork();
  const user = em.create(UserEntity, {
    phone: `+98912${Date.now().toString().slice(-6)}${phoneSeq++}`,
  });
  await em.persistAndFlush(user);
  return user;
}
