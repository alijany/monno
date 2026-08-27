import {
  Body,
  Controller,
  INestApplication,
  Post,
  UsePipes,
} from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { Type } from 'class-transformer';
import { IsNumber, IsObject } from 'class-validator';
import request from 'supertest';
import { NormalizeNumbersPipe } from '../utils/pipe.normalizeNumbers';
import {
  createValidationPipe,
  formPipes,
  validationPipes,
} from './error.pipe.validation';

class PriceDto {
  @Type(() => Number)
  @IsNumber()
  priceAmount: number;
}

class SpecDto {
  @IsObject()
  spec: Record<string, unknown>;
}

@Controller('probe')
class ProbeController {
  @Post('form')
  form(@Body(...formPipes) dto: PriceDto) {
    return dto;
  }

  @Post('document')
  document(@Body(...validationPipes) dto: SpecDto) {
    return dto;
  }

  /** The shape this rule exists to rule out — kept here as the counter-example. */
  @Post('inverted')
  @UsePipes(createValidationPipe({ transform: true, whitelist: true }))
  inverted(@Body(NormalizeNumbersPipe) dto: PriceDto) {
    return dto;
  }
}

describe('pipe ordering on a request body', () => {
  let app: INestApplication;

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({
      controllers: [ProbeController],
    }).compile();

    app = moduleRef.createNestApplication();
    await app.init();
  });

  afterAll(async () => {
    await app.close();
  });

  it('accepts a price typed in Persian digits', async () => {
    const response = await request(app.getHttpServer())
      .post('/probe/form')
      .send({ priceAmount: '۱۸۹۸۰۰۰۰' });

    expect(response.status).toBe(201);
    expect(response.body).toEqual({ priceAmount: 18980000 });
  });

  it('leaves a document’s own literals byte-for-byte', async () => {
    const spec = { rule: { regex: '(\\d+) شب', match: '۶ شب' } };

    const response = await request(app.getHttpServer())
      .post('/probe/document')
      .send({ spec });

    expect(response.status).toBe(201);
    expect(response.body.spec).toEqual(spec);
  });

  it('refuses the same price when validation runs first', async () => {
    const response = await request(app.getHttpServer())
      .post('/probe/inverted')
      .send({ priceAmount: '۱۸۹۸۰۰۰۰' });

    expect(response.status).toBe(400);
    expect(response.body.issues).toEqual([
      { field: 'priceAmount', rules: ['isNumber'] },
    ]);
  });
});
