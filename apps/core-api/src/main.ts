import { NestFactory } from '@nestjs/core';
import { AppModule } from './app.module';
import { VersioningType } from '@nestjs/common';
import { CodedExceptionFilter } from './libs/error/error.filter.coded';

async function bootstrap() {
  // `rawBody` is what makes Instagram's webhook signature checkable: the SHA-256
  // is over the exact bytes Meta sent, and a re-serialised parsed body is not
  // those bytes. Without it the receiver would have to trust anything posted at
  // its public URL — and that receiver can now cause DMs to be sent.
  const app = await NestFactory.create(AppModule, { rawBody: true });

  // Configure API versioning
  app.enableVersioning({
    type: VersioningType.URI,
    defaultVersion: '1',
    prefix: 'api/v',
  });

  // Enable CORS
  app.enableCors();

  // Error bodies carry a `code` the client translates; see
  // `libs/error/error.exception.coded.ts` for the contract.
  app.useGlobalFilters(new CodedExceptionFilter());

  // Seeding of production personas now happens in PersonaService's lifecycle hook

  await app.listen(4000);
  return app;
}

bootstrap();
