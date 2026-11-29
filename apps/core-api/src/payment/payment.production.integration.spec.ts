import { randomUUID } from 'crypto';
import request from 'supertest';
import {
  createHarness,
  describeWithDatabase,
} from './testing/payment.test-harness';

jest.setTimeout(60_000);

/**
 * Its own file on purpose: Jest gives each file a fresh module registry, so
 * `paymentModules` decides the mock gateway's gate here exactly as it does at
 * application start, after `NODE_ENV=production` is in place.
 */
describeWithDatabase('payment core in production', () => {
  it('registers no mock gateway: its routes and provider answer 404', async () => {
    const h = await createHarness({ production: true });
    try {
      const server = h.app.getHttpServer();
      const id = randomUUID();
      expect(
        (await request(server).get(`/payments/mock-gateway/${id}`)).status,
      ).toBe(404);
      expect(
        (await request(server).post(`/payments/mock-gateway/${id}`)).status,
      ).toBe(404);
      expect(
        (await request(server).post('/payment-provider-events/mock').send({}))
          .status,
      ).toBe(404);
    } finally {
      await h.close();
    }
  });
});
