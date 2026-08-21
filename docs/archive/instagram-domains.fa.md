بله، کاملاً ممکن است. پیشنهاد تمیز این است که زبان‌های UI روی دامنه‌های جدا باشند، ولی backend، OAuth، webhook و فایل‌هایی که Meta باید ببیند همگی روی دامنهٔ انگلیسی و ثابت قرار بگیرند.

فرض کردم منظورت «دامنهٔ جدا برای نسخهٔ فارسی» است، نه دامنه‌ای با حروف فارسی (IDN).

## معماری پیشنهادی

```text
brand.ir                 نسخهٔ فارسی
brand.com                نسخهٔ انگلیسی
api.brand.com            API + OAuth callback + Instagram webhook
cdn.brand.com            تصاویر قابل دریافت توسط Meta
```

جریان کلی:

```text
brand.ir ──┐
           ├── HTTPS + JWT ──> api.brand.com ──> Instagram Graph API
brand.com ─┘
```

اتصال از دامنهٔ فارسی هم می‌تواند شروع شود:

```text
brand.ir
  → api.brand.com/instagram/oauth/authorize-url
  → instagram.com/oauth/authorize
  → api.brand.com/instagram/oauth/callback
  → brand.ir/dashboard/agency/instagram?result=connected
```

مبدأ شروع OAuth لازم نیست با callback یکی باشد. نکتهٔ مهم این است که callback ثابت در درخواست OAuth استفاده و در تنظیمات Meta ثبت شود. Business Login بعد از تأیید کاربر، authorization code را به همین redirect URI برمی‌گرداند. [مستندات Business Login اینستاگرام](https://developers.facebook.com/docs/instagram-platform/instagram-api-with-instagram-login/business-login)

## تغییرات لازم در پروژهٔ فعلی

### ۱. جداکردن دامنه‌های زبان

در [i18n.routing.ts](/workspaces/web-boilerplate/apps/pwa/src/i18n/i18n.routing.ts) می‌توان domain routing را تقریباً به این شکل تنظیم کرد:

```ts
export const routing = defineRouting({
  locales: ['fa', 'en'],
  defaultLocale: 'fa',

  domains: [
    {
      domain: 'brand.ir',
      defaultLocale: 'fa',
      locales: ['fa'],
    },
    {
      domain: 'brand.com',
      defaultLocale: 'en',
      locales: ['en'],
    },
  ],

  localePrefix: 'never',
  localeDetection: false,
});
```

`next-intl` رسماً نگاشت locale به domain را پشتیبانی می‌کند و برای حالتی که هر دامنه فقط یک زبان دارد، `localePrefix: 'never'` مناسب است. [راهنمای domain routing در next-intl](https://next-intl.dev/docs/routing/configuration#domains)

در این حالت:

- `https://brand.ir/tours` همیشه فارسی است.
- `https://brand.com/tours` همیشه انگلیسی است.
- دیگر `/en/tours` لازم نیست.

اما [proxy.ts](/workspaces/web-boilerplate/apps/pwa/src/proxy.ts) فعلی بر اساس prefix، cookie، زبان مرورگر و timezone تصمیم می‌گیرد. آن منطق باید برای domain routing بازنویسی شود؛ در حالت پیشنهادی خود دامنه منبع قطعی زبان است.

اگر global locale override حفظ شود، باید به دامنهٔ مقابل redirect کند، نه به مسیر `/en` روی همان دامنه:

```text
fa → https://brand.ir/current-path
en → https://brand.com/current-path
```

### ۲. استفاده از یک API انگلیسی

در build هر دو نسخهٔ PWA:

```env
NEXT_PUBLIC_API_URL=https://api.brand.com/api/v1
```

در نتیجه هر دو دامنه درخواست‌هایشان را به همان NestJS، همان PostgreSQL و همان اتصال‌های Instagram می‌فرستند. نیازی به دو backend یا دو Meta App نیست.

### ۳. محدودکردن CORS

الان در [main.ts](/workspaces/web-boilerplate/apps/core-api/src/main.ts) این دستور بدون محدودیت استفاده شده است:

```ts
app.enableCors();
```

برای چند دامنه بهتر است allowlist صریح داشته باشیم:

```ts
app.enableCors({
  origin: [
    'https://brand.ir',
    'https://brand.com',
  ],
  methods: ['GET', 'POST', 'PATCH', 'PUT', 'DELETE', 'OPTIONS'],
  allowedHeaders: [
    'Authorization',
    'Content-Type',
    'X-Agency-Id',
  ],
});
```

چون احراز هویت فعلی با Bearer JWT انجام می‌شود، برای این مسیر به cross-site cookie وابسته نیستیم.

### ۴. ثابت‌کردن callback روی دامنهٔ انگلیسی

روی سرور:

```env
INSTAGRAM_REDIRECT_URI=https://api.brand.com/api/v1/instagram/oauth/callback
```

در Meta Dashboard نیز دقیقاً همین آدرس به‌عنوان Valid OAuth Redirect URI ثبت می‌شود.

همچنین بهتر است این endpointها روی همان دامنه باشند:

```text
https://api.brand.com/api/v1/instagram/webhook
https://api.brand.com/api/v1/instagram/deauthorize
https://api.brand.com/api/v1/data-deletion
```

در Instagram Login، API اصلی روی `graph.instagram.com` کار می‌کند و credential ذخیره‌شده Instagram User access token است؛ دامنهٔ UI در مصرف این توکن نقشی ندارد. [مجموعهٔ رسمی Instagram API متعلق به Meta](https://www.postman.com/meta/instagram/documentation/6yqw8pt/instagram-api)

### ۵. برگرداندن کاربر به دامنهٔ درست

در پیاده‌سازی فعلی، OAuth state فقط این دو مقدار را دارد:

```ts
interface OAuthState {
  agencyId: number;
  userId: number;
}
```

و callback همیشه به یک `APP_PUBLIC_URL` ثابت redirect می‌کند.

برای پشتیبانی از دو دامنه بهتر است مقصد قابل اعتماد نیز داخل state ذخیره شود:

```ts
interface OAuthState {
  agencyId: number;
  userId: number;
  returnSurface: 'fa' | 'en';
}
```

سپس:

```env
PWA_PUBLIC_URL_FA=https://brand.ir
PWA_PUBLIC_URL_EN=https://brand.com
```

و callback بر اساس state انتخاب کند:

```ts
const publicUrls = {
  fa: config.get('PWA_PUBLIC_URL_FA'),
  en: config.get('PWA_PUBLIC_URL_EN'),
};

const base = publicUrls[state.returnSurface];
```

نکتهٔ امنیتی مهم: frontend نباید یک `returnUrl` آزاد مثل هر URL دلخواه ارسال کند؛ این کار open redirect می‌سازد. فقط enum محدود `fa | en` یا Originهایی که در allowlist هستند پذیرفته شوند.

بهتر است backend از هدر `Origin` دامنهٔ شروع را تشخیص دهد و آن را به `fa` یا `en` نگاشت کند:

```ts
const surfaceByOrigin = {
  'https://brand.ir': 'fa',
  'https://brand.com': 'en',
} as const;
```

### ۶. تصاویر انتشار روی دامنهٔ قابل دسترس Meta

دامنهٔ Persian UI برای انتشار پست اهمیتی ندارد. چیزی که Meta واقعاً باید از اینترنت ببیند `assetUrl` است.

پیشنهاد:

```env
S3_DOMAIN=https://cdn.brand.com
```

در نتیجه پست از `brand.ir` ساخته می‌شود، ولی Meta تصویر را از دامنهٔ انگلیسی می‌گیرد:

```text
https://cdn.brand.com/publishing/agency-123/image.jpg
```

## مسئلهٔ session بین دو دامنه

در کد فعلی JWT و refresh token داخل `localStorage` هستند. `localStorage` میان `brand.ir` و `brand.com` مشترک نیست.

بنابراین:

- کاربر فارسی روی `brand.ir` می‌تواند بدون مشکل به `api.brand.com` درخواست بزند.
- ولی اگر همان کاربر به `brand.com` برود، session قبلی خودکار منتقل نمی‌شود.
- اگر تغییر زبان یا جابه‌جایی بین دامنه‌ها ندارید، این مسئله مهم نیست.
- اگر ورود یکپارچه بین دو دامنه می‌خواهید، باید یک جریان SSO مرکزی بسازید؛ cookie معمولی را نمی‌توان بین دو دامنهٔ ثبتی متفاوت مثل `.ir` و `.com` به اشتراک گذاشت.

اگر تجربهٔ ورود یکپارچه اهمیت زیادی دارد، گزینهٔ ساده‌تر این است:

```text
fa.brand.com
en.brand.com
api.brand.com
```

در این حالت امکان استفاده از cookie مشترک روی `.brand.com` وجود دارد. ولی برای تفکیک برند و SEO فارسی، مدل `brand.ir` و `brand.com` همچنان انتخاب خوبی است؛ فقط باید SSO را جداگانه حل کرد.

## پیشنهاد نهایی من

برای این پروژه:

```text
brand.ir       → رابط کاملاً فارسی
brand.com      → رابط انگلیسی + صفحات حقوقی Meta
api.brand.com  → NestJS + OAuth callback + webhook
cdn.brand.com  → تصاویر انتشار
```

یک callback ثابت انگلیسی نگه دارید و مقصد بازگشت فارسی/انگلیسی را فقط داخل OAuth state ذخیره کنید. این معماری هم برای Meta ساده‌تر است، هم دامنهٔ `.ir` را از مسیرهای server-to-server حساس خارج می‌کند، و هم نیاز به چند backend یا چند نسخه از Instagram token ندارد.



# سایر توضحات لحظه اتصال

وقتی کاربر از سایت فارسی روی «اتصال به اینستاگرام» می‌زند، جریان پیشنهادی این‌طور است:

1. کاربر در سایت فارسی وارد شده است:

```text
https://example.ir/dashboard/agency/instagram
```

2. فرانت‌اند از API مرکزی یک لینک اتصال می‌خواهد:

```http
POST https://api.example.com/api/v1/instagram/oauth/authorize-url
Authorization: Bearer <site-jwt>
X-Agency-Id: 123
Content-Type: application/json

{
  "returnLocale": "fa"
}
```

این درخواست از طریق CORS مجاز است. `JWT` مربوط به حساب کاربر در سایت خودمان است، نه Instagram.

3. API هویت و دسترسی کاربر به آژانس را بررسی می‌کند و یک `state` تصادفی می‌سازد:

```text
state = 8f31...random...
```

سپس در Redis/cache، برای حدود ۱۰ دقیقه نگه می‌دارد:

```json
{
  "agencyId": 123,
  "userId": 456,
  "returnLocale": "fa"
}
```

خود این اطلاعات وارد URL نمی‌شوند؛ فقط مقدار تصادفی `state` به مرورگر داده می‌شود.

4. API آدرس Instagram را برمی‌گرداند:

```text
https://www.instagram.com/oauth/authorize
  ?client_id=...
  &redirect_uri=https://api.example.com/api/v1/instagram/oauth/callback
  &state=8f31...random...
```

سپس مرورگر با full-page navigation وارد سایت Instagram می‌شود.

5. کاربر داخل Instagram وارد حسابش می‌شود و دسترسی‌ها را تأیید یا رد می‌کند. نام کاربری و رمز Instagram فقط در اختیار Instagram قرار می‌گیرد و سایت ما آن‌ها را دریافت نمی‌کند.

6. Instagram کاربر را به callback ثابت API برمی‌گرداند:

```http
GET https://api.example.com/api/v1/instagram/oauth/callback
    ?code=<temporary-code>
    &state=8f31...random...
```

این callback همیشه روی دامنه انگلیسی API است؛ مهم نیست اتصال از سایت فارسی یا انگلیسی شروع شده باشد.

7. API مقدار `state` را از cache مصرف می‌کند و از روی آن می‌فهمد:

```text
این اتصال برای کدام کاربر است؟
برای کدام آژانس است؟
در پایان باید به کدام زبان برگردد؟
```

`state` یک‌بارمصرف است. اگر دوباره استفاده شود یا منقضی شده باشد، اتصال رد می‌شود.

8. API دوباره دسترسی کاربر به آژانس را بررسی می‌کند. سپس `code` موقت را مستقیماً با Instagram مبادله می‌کند و access token را دریافت می‌کند.

توکن Instagram:

- به مرورگر ارسال نمی‌شود.
- وارد redirect URL نمی‌شود.
- در local storage قرار نمی‌گیرد.
- در سرور رمزگذاری و داخل دیتابیس ذخیره می‌شود.

9. پس از اتصال موفق، API یک redirect معمولی صادر می‌کند:

```http
HTTP/1.1 302 Found
Location: https://example.ir/dashboard/agency/instagram?result=connected
```

چون `returnLocale` برابر `fa` بوده، کاربر به همان دامنه فارسی برمی‌گردد.

نمای کلی جریان:

```text
Persian PWA
example.ir
    |
    | POST authorize-url
    | returnLocale=fa + site JWT
    v
Central API
api.example.com
    |
    | creates opaque state
    | returns Instagram URL
    v
Instagram
    |
    | user approves access
    | code + state
    v
Central API callback
api.example.com
    |
    | validates state and agency access
    | exchanges code
    | encrypts and stores Instagram token
    v
Persian PWA
example.ir/dashboard/agency/instagram?result=connected
```

در حالت‌های خطا:

- کاربر دسترسی را رد کند: بازگشت به سایت فارسی با `result=denied`
- تبادل توکن شکست بخورد: بازگشت به سایت فارسی با `result=exchange_failed`
- اکانت قبلاً متعلق به آژانس دیگری باشد: بازگشت با `result=account_taken`
- `state` نامعتبر یا منقضی باشد: بازگشت به دامنه انگلیسی با `result=invalid_state`

علت fallback انگلیسی در حالت `invalid_state` این است که وقتی state معتبر نیست، سرور دیگر نباید به اطلاعات داخل درخواست برای انتخاب مقصد اعتماد کند.

نکته مهم این معماری این است که session سایت فارسی از بین نمی‌رود؛ کاربر در پایان به `example.ir` برمی‌گردد و همان JWT ذخیره‌شده در origin فارسی دوباره در دسترس PWA خواهد بود.