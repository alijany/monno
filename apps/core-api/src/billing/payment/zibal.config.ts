import { registerAs } from '@nestjs/config';

export default registerAs('zibal', () => ({
  merchant: process.env.ZIBAL_MERCHANT || 'zibal', // 'zibal' is the test merchant
  baseUrl: process.env.ZIBAL_BASE_URL || 'https://gateway.zibal.ir',
  callbackUrl:
    process.env.ZIBAL_CALLBACK_URL ||
    'http://localhost:4000/api/v1/payment/zibal-callback', // Default for local dev
  frontendCallbackUrl:
    process.env.ZIBAL_FRONTEND_CALLBACK_URL ||
    'http://localhost:8000/dashboard/transaction/zibal', // Default for local dev
}));
