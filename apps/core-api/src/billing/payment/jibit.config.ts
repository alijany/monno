import { registerAs } from '@nestjs/config';

export default registerAs('jibit', () => ({
  apiKey: process.env.JIBIT_API_KEY,
  secretKey: process.env.JIBIT_SECRET_KEY,
  baseUrl: process.env.JIBIT_BASE_URL || 'https://napi.jibit.ir/ppg/v3',
  callbackUrl:
    process.env.JIBIT_CALLBACK_URL ||
    'http://localhost:4000/api/v1/payment/jibit-callback', // Default for local dev
  frontendCallbackUrl:
    process.env.JIBIT_FRONTEND_CALLBACK_URL ||
    'http://localhost:8000/dashboard/transaction/jibit', // Default for local dev
}));
