import {
  Controller,
  INestApplication,
  Post,
  UseFilters,
  UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { UploadTooLargeFilter } from './error.filter.upload-limit';

const MAX_BYTES = 2 * 1024 * 1024;

@Controller('uploads')
class UploadProbeController {
  @Post()
  @UseInterceptors(FileInterceptor('file', { limits: { fileSize: MAX_BYTES } }))
  @UseFilters(new UploadTooLargeFilter('tour.image.too_large', MAX_BYTES))
  accept(): { ok: true } {
    return { ok: true };
  }
}

/**
 * The link this proves is the one that is easy to get wrong: multer aborts
 * inside the *interceptor*, before the handler exists, and a route-scoped
 * filter has to catch that to code it.
 */
describe('upload size refusals carry the route’s code', () => {
  let app: INestApplication;

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({
      controllers: [UploadProbeController],
    }).compile();

    app = moduleRef.createNestApplication();
    await app.init();
  });

  afterAll(async () => {
    await app.close();
  });

  it('codes multer’s size abort as the route’s own refusal', async () => {
    const response = await request(app.getHttpServer())
      .post('/uploads')
      .attach('file', Buffer.alloc(MAX_BYTES + 1), 'big.jpg');

    expect(response.status).toBe(400);
    expect(response.body).toEqual({
      statusCode: 400,
      code: 'tour.image.too_large',
      params: { megabytes: 2 },
      message: 'Image size must be under 2 MB.',
    });
  });

  it('leaves a file within the limit alone', async () => {
    const response = await request(app.getHttpServer())
      .post('/uploads')
      .attach('file', Buffer.alloc(1024), 'small.jpg');

    expect(response.status).toBe(201);
    expect(response.body).toEqual({ ok: true });
  });
});
