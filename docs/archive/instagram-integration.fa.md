# راهنمای فنی اتصال اینستاگرام

<div dir="rtl" align="right">

این سند توضیح می‌دهد پیاده‌سازی فعلی اتصال اینستاگرام چگونه کار می‌کند: کاربر چگونه
حساب حرفه‌ای اینستاگرام را به آژانس وصل می‌کند، هر نوع توکن چه معنایی دارد و کجا
نگهداری یا ارسال می‌شود، و قابلیت‌های انتشار پست و پاسخ خصوصی به کامنت چگونه از
سایت تا سرور ما و Meta عبور می‌کنند.

مبنای این سند کد موجود در تاریخ **۲۱ اوت ۲۰۲۶** است. هرجا طراحی آینده با کد فعلی
فرق دارد، وضعیت واقعی کد صریحاً نوشته شده است. سند معماری و محدودهٔ کامل محصول در
[`e2-engagement-agent.md`](./e2-engagement-agent.md) و وضعیت جاری در
[`e2-state.md`](../e2-state.md) نگهداری می‌شود.

> متن و جدول‌های فارسی با `dir="rtl"` نوشته شده‌اند. هر بلوک فارسی که با واژه‌ای
> انگلیسی شروع می‌شود نیز با کاراکتر نامرئی `U+200F` (RLM) آغاز شده است. دیاگرام‌های
> واقعی با Mermaid و برچسب‌های انگلیسی رسم شده‌اند تا هم پشتیبانی Markdown بهتر باشد و
> هم موتور رسم مجبور به حل ترکیب متن فارسی و شناسه‌های فنی نشود.

## خلاصهٔ خیلی کوتاه

- ما رمز عبور اینستاگرام کاربر را نمی‌بینیم و نگهداری نمی‌کنیم. ورود و رضایت داخل
  صفحهٔ خود Instagram انجام می‌شود.
- مرورگر ابتدا با **JWT سایت خودمان** به API ما ثابت می‌کند چه کاربر/آژانسی است.
- ‏Meta بعد از رضایت کاربر یک `code` موقت به callback سرور ما می‌دهد.
- فقط backend این `code` را به Instagram User Access Token تبدیل می‌کند؛ توکن
  کوتاه‌مدت را همان‌جا به توکن بلندمدت تبدیل می‌کند و توکن بلندمدت را رمز‌شده در
  PostgreSQL نگه می‌دارد.
- توکن اینستاگرام هیچ‌وقت به frontend یا پاسخ API برنمی‌گردد. هنگام انتشار پست یا
  ارسال دایرکت، backend آن را موقتاً رمزگشایی و فقط برای Graph API ارسال می‌کند.
- برنامه‌ریزی پست در سرور ما انجام می‌شود، چون Instagram API زمان‌بندی بومی ندارد.
- رویدادهای ورودی مثل کامنت از webhook امضاشدهٔ Meta وارد می‌شوند؛ در پیاده‌سازی
  فعلی فقط مسیر کامنتِ کلیدواژه‌دار به یک private reply ساخته شده است.

## ۱. مرز اجزای سیستم

<table dir="rtl">
  <thead>
    <tr>
      <th>جزء</th>
      <th>مسئولیت فعلی</th>
      <th>چیزی که نباید انجام دهد</th>
    </tr>
  </thead>
  <tbody>
    <tr>
      <td>مرورگر / Next.js PWA</td>
      <td>نمایش وضعیت اتصال، شروع OAuth، آپلود تصویر، ساخت و مدیریت پست</td>
      <td>دریافت یا نگهداری Instagram access token</td>
    </tr>
    <tr>
      <td>NestJS API ـ ماژول <code dir="ltr">instagram</code></td>
      <td>OAuth، نگهداری اتصال، اعتبارسنجی webhook و transport تماس با Meta</td>
      <td>زمان‌بندی و مالکیت چرخهٔ عمر پست</td>
    </tr>
    <tr>
      <td>NestJS API ـ ماژول <code dir="ltr">publishing</code></td>
      <td>تقویم، فایل پست، claim اتمیک، صف انتشار، rule کامنت→دایرکت و audit</td>
      <td>تماس مستقیم با Meta؛ این تماس از سرویس‌های ماژول Instagram عبور می‌کند</td>
    </tr>
    <tr>
      <td>PostgreSQL</td>
      <td>اتصال رمز‌شده، برنامهٔ انتشار، وضعیت تلاش‌ها، media mapping و claimهای پاسخ</td>
      <td>نگهداری plaintext توکن Instagram</td>
    </tr>
    <tr>
      <td>Cache manager و Redis / Bull</td>
      <td>cache برای OAuth state کوتاه‌عمر و Bull برای اجرای jobهای انتشار/کامنت</td>
      <td>منبع حقیقت تقویم؛ زمان‌بندی اصلی در PostgreSQL است</td>
    </tr>
    <tr>
      <td>Object Storage سازگار با S3</td>
      <td>نگهداری JPEG و ارائهٔ URL عمومی که Meta بتواند دریافت کند</td>
      <td>ارسال مستقیم فایل به Meta؛ Meta خودش URL را fetch می‌کند</td>
    </tr>
  </tbody>
</table>

قاعدهٔ معماری این است که تماس با endpointهای `api.instagram.com` و
`graph.instagram.com` فقط در
[`apps/core-api/src/instagram/`](../../apps/core-api/src/instagram/) انجام شود. ماژول
`publishing` تصمیم می‌گیرد **چه چیزی و چه زمانی** منتشر/ارسال شود و سرویس Instagram
عملیات transport را انجام می‌دهد.

## ۲. «توکن» دقیقاً کدام توکن است؟

در این جریان چند مقدار امنیتی متفاوت وجود دارد که نباید با هم اشتباه شوند.

<table dir="rtl">
  <thead>
    <tr>
      <th>نام</th>
      <th>صادرکننده و کاربرد</th>
      <th>محل حضور</th>
      <th>ماندگاری فعلی</th>
    </tr>
  </thead>
  <tbody>
    <tr>
      <td>JWT access/refresh سایت</td>
      <td>صادرشده توسط API خودمان برای احراز هویت کاربر Veravoy</td>
      <td>در کد فعلی frontend هر دو در <code dir="ltr">localStorage</code>؛ access token در هدر <code dir="ltr">Authorization: Bearer …</code> به API ما می‌رود</td>
      <td>طبق تنظیمات auth سایت؛ مستقل از Instagram</td>
    </tr>
    <tr>
      <td>OAuth <code dir="ltr">state</code></td>
      <td>یک مقدار تصادفی ۳۲ بایتی برای وصل کردن callback عمومی به همان user/agency و مقابله با replay/CSRF</td>
      <td>خود مقدار در URL؛ نگاشت آن به <code dir="ltr">agencyId + userId</code> در cache سراسری backend</td>
      <td>۱۰ دقیقه و یک‌بارمصرف</td>
    </tr>
    <tr>
      <td>Authorization <code dir="ltr">code</code></td>
      <td>صادرشده توسط Meta بعد از تأیید دسترسی‌ها؛ فقط برای exchange</td>
      <td>از Meta به callback عمومی backend؛ سپس از backend به endpoint توکن Meta</td>
      <td>کوتاه‌عمر و یک‌بارمصرف؛ در DB ذخیره نمی‌شود</td>
    </tr>
    <tr>
      <td>Instagram short-lived access token</td>
      <td>اولین خروجی exchange کد</td>
      <td>فقط حافظهٔ همان درخواست backend؛ بلافاصله برای گرفتن long-lived token به Meta داده می‌شود</td>
      <td>در DB ذخیره نمی‌شود</td>
    </tr>
    <tr>
      <td>Instagram long-lived User access token</td>
      <td>مجوز عمل از طرف حساب حرفه‌ای متصل‌شده: پروفایل، انتشار، پیام/کامنت و insights مطابق scopeها</td>
      <td>به‌شکل AES-256-GCM در PostgreSQL؛ هنگام نیاز در backend رمزگشایی و به Graph API ارسال می‌شود</td>
      <td>معمولاً حدود ۶۰ روز؛ در کد فعلی refresh خودکار ندارد</td>
    </tr>
    <tr>
      <td><code dir="ltr">INSTAGRAM_APP_SECRET</code></td>
      <td>راز برنامهٔ Meta؛ برای exchange و بررسی امضای webhook</td>
      <td>فقط env سرور و درخواست‌های backend</td>
      <td>تا زمان rotation اپراتوری</td>
    </tr>
    <tr>
      <td>Webhook verify token</td>
      <td>رشتهٔ توافقی ما و Meta برای handshake اولیهٔ GET webhook</td>
      <td>env سرور و تنظیمات Meta dashboard</td>
      <td>توکن دسترسی به حساب نیست و POSTها را authenticate نمی‌کند</td>
    </tr>
    <tr>
      <td><code dir="ltr">TOKEN_ENCRYPTION_KEY</code></td>
      <td>کلید ۳۲ بایتی خودمان برای رمزکردن Instagram token</td>
      <td>فقط env سرور؛ هرگز در DB کنار ciphertext ذخیره نمی‌شود</td>
      <td>rotation فعلی همهٔ اتصال‌ها را نیازمند reconnect می‌کند</td>
    </tr>
  </tbody>
</table>

نکتهٔ مهم: JWT سایت اجازهٔ صدا زدن API **ما** را می‌دهد؛ Instagram access token اجازهٔ
عمل روی حساب **Meta** را می‌دهد. frontend اولی را می‌بیند، ولی دومی را هرگز نمی‌بیند.

## ۳. جریان اتصال و احراز هویت Instagram

### دیاگرام اتصال

```mermaid
sequenceDiagram
    autonumber
    actor User as Agency user
    participant PWA
    participant API as Core API
    participant Cache as OAuth state cache
    participant Meta as Instagram OAuth / Graph
    participant DB as PostgreSQL

    User->>PWA: Connect Instagram
    PWA->>API: POST authorize-url (site JWT)
    API->>API: Check agency permission and cipher key
    API->>Cache: Store state -> agencyId + userId (10 min)
    API-->>PWA: Instagram authorize URL
    PWA->>Meta: Full-page OAuth navigation
    User->>Meta: Sign in and grant scopes
    Meta-->>API: GET callback?code&state
    API->>Cache: Consume single-use state
    API->>API: Recheck agency membership
    API->>Meta: Exchange code for short-lived token
    API->>Meta: Exchange for long-lived token
    API->>Meta: GET /me with long-lived token
    API->>DB: Encrypt token and store account
    API-->>PWA: Redirect to panel with result only
    Note over API,PWA: The Instagram token never returns to the browser
```

### جزئیات مرحله‌به‌مرحله

1. صفحهٔ اتصال از hook موجود در
   [`instagram.api.ts`](../../apps/pwa/src/app/%5Blocale%5D/dashboard/agency/instagram/instagram.api.ts)
   استفاده می‌کند. fetcher، JWT سایت و شناسهٔ آژانس انتخاب‌شده را برای API ما می‌فرستد.
2. ‏endpoint شروع OAuth با زنجیرهٔ agency authorization محافظت شده است. در نقش‌های فعلی
   فقط `AGENCY_OWNER` مجوز `INSTAGRAM_CONNECT` دارد؛ عضو عادی می‌تواند تقویم پست را
   اداره کند ولی اتصال حساب را تغییر نمی‌دهد.
3. ‏backend قبل از redirect مطمئن می‌شود `TOKEN_ENCRYPTION_KEY` معتبر است؛ اگر امکان
   ذخیرهٔ امن توکن نباشد، اتصال را از ابتدا با خطای 503 متوقف می‌کند.
4. ‏[`InstagramOAuthService`](../../apps/core-api/src/instagram/instagram.oauth.service.ts)
   یک `state` تصادفی ۶۴ کاراکتری hex می‌سازد. خود `state` اطلاعات agency را در URL
   آشکار نمی‌کند؛ نگاشت آن در cache نگه داشته و بعد از callback حذف می‌شود.
5. ‏URL مجوز این scopeها را درخواست می‌کند:

   - `instagram_business_basic`
   - `instagram_business_manage_messages`
   - `instagram_business_manage_comments`
   - `instagram_business_content_publish`
   - `instagram_business_manage_insights`

6. کاربر در دامنهٔ Instagram رضایت می‌دهد. Meta مرورگر را به
   `INSTAGRAM_REDIRECT_URI` می‌فرستد. callback عمومی است، چون navigation برگشتی JWT
   سایت را همراه ندارد؛ امنیت اتصال از state یک‌بارمصرف و بازبینی مجدد عضویت می‌آید.
7. ‏backend `code` را به endpoint `api.instagram.com/oauth/access_token` می‌دهد، توکن
   کوتاه‌مدت را در `graph.instagram.com/access_token` به توکن بلندمدت تبدیل می‌کند و با
   همان توکن `/me` را برای `user_id, username, account_type` می‌خواند.
8. شناسه‌های Meta همیشه به string تبدیل می‌شوند؛ این شناسه‌ها از محدودهٔ امن عددی
   JavaScript بزرگ‌ترند و تبدیل به number می‌تواند آن‌ها را خراب کند.
9. ‏[`InstagramAccountService.connect()`](../../apps/core-api/src/instagram/instagram.account.service.ts)
   توکن را با [`TokenCipherService`](../../apps/core-api/src/libs/crypto/crypto.service.token-cipher.ts)
   رمز می‌کند و در `InstagramAccountEntity.accessTokenEncrypted` می‌گذارد. پاسخ API فقط
   username، وضعیت، scopeها و زمان انقضا را برمی‌گرداند، نه ciphertext یا token.
10. ‏OAuth grant هم‌زمان به‌عنوان رضایت اتصال channel ثبت می‌شود؛ ردیف
    `AgencyChannelEntity` از نوع Instagram، با `optIn=true` و `consentAt` ساخته/به‌روزرسانی
    می‌شود.
11. ‏callback با یکی از نتیجه‌های `connected`، `denied`، `invalid_state`،
    `account_taken` یا `exchange_failed` به پنل redirect می‌کند. frontend نتیجه را toast
    می‌کند و وضعیت اتصال را دوباره از `GET /instagram/account` می‌خواند.

### قواعد مالکیت اتصال

- نسخهٔ اول برای هر آژانس یک حساب فعال در نظر گرفته است.
- یک Instagram user ID که به آژانس دیگری به‌شکل فعال وصل است، قابل تصاحب خاموش نیست و
  با conflict رد می‌شود.
- اتصال دوبارهٔ همان حساب، token و تاریخ انقضا را روی همان ردیف جایگزین می‌کند.
- اتصال حساب متفاوت، اتصال فعلی آژانس را `revoked` و token آن را خالی می‌کند؛ پست‌هایی
  که قبلاً زمان‌بندی شده‌اند همچنان به account قبلی bind هستند و به حساب تازه اشتباهی
  منتشر نمی‌شوند.
- ‏`DELETE /instagram/account` فقط اتصال محلی را revoke، token ذخیره‌شده را حذف و تاریخ
  قطع را ثبت می‌کند. پیاده‌سازی فعلی برای revoke کردن grant در Meta تماس جداگانه ندارد.
  ردیف channel و زمان consent نیز برای سابقه حذف نمی‌شوند؛ وضعیت قابل‌استفادهٔ اتصال از
  `InstagramAccountEntity` می‌آید، نه صرفاً `AgencyChannelEntity.optIn`.

## ‏۴. token کجا ذخیره و چگونه مصرف می‌شود؟

فیلد اصلی در
[`InstagramAccountEntity`](../../apps/core-api/src/instagram/instagram-account.entity.ts)
است:

- ‏`accessTokenEncrypted`: ciphertext مخفی‌شده از serialization؛ فرمت فعلی
  `v1:iv:authTag:ciphertext` با AES-256-GCM است.
- ‏`tokenExpiresAt`: زمان انقضایی که از `expires_in` محاسبه شده است.
- ‏`scopes`: scopeهای grant برای تشخیص اتصال‌های قدیمی که باید reconnect شوند.
- ‏`status`: یکی از `connected`، `expired` یا `revoked`.

فقط `InstagramAccountService.getAccessToken()` مسیر رسمی خواندن توکن است. سرویس‌های
انتشار و messaging یک entity مشخص می‌گیرند، توکن همان حساب را موقتاً رمزگشایی می‌کنند و
آن را در پارامتر `access_token` درخواست HTTPS به Meta می‌فرستند. token در log و متن
خطا scrub می‌شود.

دو ظرافت وضعیت فعلی:

1. اگر `tokenExpiresAt` گذشته باشد، DTO در زمان خواندن وضعیت را `expired` نشان می‌دهد؛
   job refresh خودکار هنوز ساخته نشده و UI از هفت روز مانده به انقضا reconnect را پیشنهاد
   می‌دهد.
2. ‏entity لزوماً همان لحظه در DB به `expired` تغییر نمی‌کند و `getAccessToken()` نیز
   تاریخ انقضا را جداگانه چک نمی‌کند. در عمل Meta توکن مرده را رد می‌کند و worker انتشار
   خطا را `token_invalid` ثبت می‌کند. reconnect زودهنگام مسیر سالم فعلی است.

## ۵. جریان ساخت، زمان‌بندی و انتشار پست

### دیاگرام انتشار

```mermaid
flowchart TD
    PWA["PWA: image, caption, schedule"]
    API["Publishing API: validate request"]
    S3["S3-compatible storage: public JPEG URL"]
    Schedule["PostgreSQL: scheduled post"]
    Cron["Minute dispatcher"]
    Claim{"Atomic scheduled -> publishing claim"}
    Queue["Bull publish-post queue"]
    Worker["Worker: account, token and quota checks"]
    Create["Graph API: POST /me/media"]
    Poll["Poll container status"]
    Publish["Graph API: POST /me/media_publish"]
    Success["Store media ID, permalink and media mapping"]
    Failed["Store typed failure; manual retry only"]

    PWA -->|multipart POST| API
    API --> S3
    API --> Schedule
    Schedule --> Cron --> Claim
    Claim -->|won| Queue --> Worker --> Create --> Poll --> Publish --> Success
    Claim -->|already claimed| Stop["Do nothing"]
    Worker -. definite failure .-> Failed
    Create -. failure .-> Failed
    Poll -. failure .-> Failed
    Publish -. unknown or rejected .-> Failed
```

### آنچه واقعاً اتفاق می‌افتد

1. عضو دارای `POST_WRITE` می‌تواند پست بسازد؛ برخلاف اتصال Instagram، این کار برای
   `AGENCY_MEMBER` نیز مجاز است.
2. ‏frontend فایل، caption، زمان UTC و rule اختیاری کامنت→دایرکت را multipart می‌فرستد.
   پیاده‌سازی فعلی فقط یک JPEG معمولی، حداکثر ۸ مگابایت و نسبت ۴:۵ تا ۱٫۹۱:۱ را قبول
   می‌کند. PNG، carousel، reel و story هنوز در این مسیر نیستند.
3. ‏[`PublishAssetService`](../../apps/core-api/src/publishing/publish-asset.service.ts)
   فایل را در object storage ذخیره می‌کند. `assetUrl` باید از اینترنت عمومی برای Meta
   قابل fetch باشد؛ URL لوکال MinIO/RustFS برای انتشار واقعی کافی نیست.
4. ‏[`ScheduledPostEntity`](../../apps/core-api/src/publishing/scheduled-post.entity.ts)
   منبع حقیقت زمان‌بندی است. زمان به UTC ذخیره می‌شود؛ UI فعلی ساعت انتخابی را در
   timezone دستگاه بیننده تفسیر و نمایش می‌دهد.
5. ‏dispatcher هر دقیقه پست‌های due را می‌خواند و با conditional update فقط یکی از
   replicaها را برندهٔ claim می‌کند. Redis فقط job اجرا را حمل می‌کند؛ از دست رفتن Redis
   تقویم را پاک نمی‌کند.
6. ‏worker حسابی را مصرف می‌کند که موقع compose روی پست ثبت شده است، نه هر حسابی که در
   لحظهٔ اجرا برای آژانس current است. سپس token همان account را رمزگشایی می‌کند.
7. سقف واقعی با تعداد ردیف‌های `published` همان account در ۲۴ ساعت گذشته و حد ۱۰۰
   کنترل می‌شود؛ counter گزارش‌شده توسط Meta lag دارد و guard اصلی نیست.
8. ‏Meta ابتدا image URL را دریافت و container می‌سازد. backend حداکثر ۱۵ بار با فاصلهٔ
   دو ثانیه وضعیت container را poll می‌کند؛ بعد `media_publish` را می‌زند و permalink را
   می‌خواند.
9. موفقیت روی `ScheduledPostEntity` و یک
   [`PublishedMediaEntity`](../../apps/core-api/src/publishing/published-media.entity.ts)
   ثبت می‌شود. `igMediaId` همان کلیدی است که بعداً کامنت ورودی را به این پست و تور
   اختیاری آن وصل می‌کند.
10. ‏job فقط یک attempt دارد. بعد از `media_publish` ممکن است پست ساخته شده باشد ولی پاسخ
    به ما نرسیده باشد؛ retry خودکار می‌تواند یک پست دائمی تکراری بسازد. تلاش قطع‌شده بعد
    از ۱۰ دقیقه `failed/interrupted` می‌شود و retry فقط با تصمیم انسان انجام می‌شود.

## ۶. جریان webhook کامنت و private reply

### دیاگرام کامنت تا دایرکت

```mermaid
sequenceDiagram
    autonumber
    actor Commenter
    participant Meta as Instagram / Meta
    participant Hook as Webhook API
    participant Queue as instagram-comment queue
    participant Worker as Auto-reply worker
    participant DB as PostgreSQL

    Commenter->>Meta: Comment on a published post
    Meta->>Hook: Signed comments webhook
    Hook->>Hook: Verify HMAC over raw body
    Hook->>Queue: Enqueue normalized comment event
    Hook-->>Meta: 200 received
    Queue->>Worker: Process comment
    Worker->>DB: Find armed post by media ID
    Worker->>Worker: Check agency, account, keyword, age and quota
    Worker->>DB: Insert unique claim by comment ID
    Worker->>DB: Read and decrypt account token
    Worker->>Meta: POST /me/messages with recipient.comment_id
    Meta-->>Worker: Message result
    Worker->>DB: Mark claim sent or failed
    Note over Worker,DB: A failed or unknown send is never retried automatically
```

### امنیت و idempotency webhook

- ‏GET webhook فقط handshake ثبت callback است: Meta مقدار `hub.challenge` را می‌فرستد و
  سرور در صورت تطابق `INSTAGRAM_WEBHOOK_VERIFY_TOKEN` آن را پس می‌دهد.
- هر POST واقعی باید header `X-Hub-Signature-256` داشته باشد. Nest با `rawBody: true`
  بالا می‌آید و HMAC-SHA256 با `INSTAGRAM_APP_SECRET` و مقایسهٔ constant-time بررسی
  می‌شود. نبود secret، raw body یا signature همگی fail-closed هستند.
- ‏receiver فقط changeهای `comments` کامل را استخراج می‌کند و IDها را string نگه
  می‌دارد. payloadهای دیگر فعلاً log می‌شوند؛ conversation ingestion کامل هنوز ساخته
  نشده است.
- ‏Bull job با comment ID نام‌گذاری می‌شود، اما تضمین اصلی «فقط یک private reply» ردیف
  [`CommentAutoReplyEntity`](../../apps/core-api/src/publishing/comment-auto-reply.entity.ts)
  و unique constraint روی `igCommentId` است. claim **قبل از send** نوشته می‌شود.
- اگر نتیجهٔ send نامعلوم یا failed شود، claim حذف نمی‌شود؛ چون Meta شاید پیام را گرفته
  باشد و فقط پاسخ آن به ما نرسیده باشد. retry می‌تواند دایرکت تکراری بسازد.

### شرط‌های ارسال پاسخ خودکار

پردازشگر فقط زمانی پیام می‌فرستد که همهٔ این شرط‌ها برقرار باشد:

1. ‏`igMediaId` به پست `published` خودمان با `autoReplyEnabled=true` برسد.
2. کامنت از خود حساب آژانس نباشد و آژانس suspended نباشد.
3. متن کامنت شامل کلیدواژه باشد. matcher اختلاف «ی/ي»، «ک/ك»، ارقام فارسی/عربی، کشیده،
   ZWNJ، فاصله و بزرگی/کوچکی حروف را normalize می‌کند.
4. متن ثابت پاسخ توسط خود آژانس نوشته شده باشد؛ این مسیر متن یا قیمت را با AI تولید
   نمی‌کند.
5. ‏account هنوز connected و سقف ۷۵۰ private reply در ساعت پر نشده باشد.
6. برای این comment ID قبلاً claim ثبت نشده باشد.
7. از زمان comment بیشتر از هفت روز نگذشته باشد.

سرویس قبل از تماس با Meta عبارت افشای خودکار
«پاسخ خودکار · برای گفت‌وگو پیام بدهید.» را اضافه می‌کند، مگر اینکه از قبل در متن باشد.
متن خود کامنت در DB نگهداری نمی‌شود؛ فقط شناسه‌ها، username عمومی، پست، وضعیت و جزئیات
failure لازم برای audit نگه داشته می‌شود.

## ۷. وضعیت قابلیت‌ها: ساخته‌شده، عملیاتی یا هنوز طراحی

<table dir="rtl">
  <thead>
    <tr>
      <th>قابلیت</th>
      <th>وضعیت فعلی</th>
      <th>توضیح</th>
    </tr>
  </thead>
  <tbody>
    <tr>
      <td>OAuth با Instagram Login</td>
      <td>ساخته‌شده</td>
      <td>بدون نیاز به Facebook Page؛ اتصال حساب professional</td>
    </tr>
    <tr>
      <td>ذخیرهٔ امن long-lived token</td>
      <td>ساخته‌شده</td>
      <td>AES-256-GCM؛ token به frontend برنمی‌گردد</td>
    </tr>
    <tr>
      <td>refresh خودکار token</td>
      <td>ساخته‌نشده</td>
      <td>فعلاً هشدار هفت‌روزه و reconnect؛ انقضا می‌تواند انتشار را failed کند</td>
    </tr>
    <tr>
      <td>deauthorize callback و revoke سمت Meta</td>
      <td>ساخته‌نشده</td>
      <td>disconnect فعلی فقط credential محلی را حذف می‌کند</td>
    </tr>
    <tr>
      <td>انتشار فوری/زمان‌بندی‌شدهٔ تک‌تصویر</td>
      <td>ساخته‌شده؛ proof محیط واقعی مانده</td>
      <td>برای proof، asset URL باید از Meta قابل دسترسی باشد</td>
    </tr>
    <tr>
      <td>carousel / reel / story</td>
      <td>ساخته‌نشده</td>
      <td>transport فعلی فقط feed image است</td>
    </tr>
    <tr>
      <td>کامنت کلیدواژه‌دار → یک private reply</td>
      <td>ساخته‌شده؛ live Meta proof مسدود</td>
      <td>تا انتشار Meta app و دسترسی stage-2، webhook واقعی production نمی‌رسد</td>
    </tr>
    <tr>
      <td>Inbox کامل DM/comment و پاسخ دستی</td>
      <td>ساخته‌نشده</td>
      <td>payloadهای غیرکامنت فعلاً conversation/message نمی‌شوند</td>
    </tr>
    <tr>
      <td>پیش‌نویس AI، تأیید اپراتور و qualification lead</td>
      <td>طراحی‌شده، نه پیاده‌سازی فعلی</td>
      <td>نباید با مسیر ثابت comment auto-reply اشتباه شود</td>
    </tr>
    <tr>
      <td>اتصال پست به تور</td>
      <td>seam در backend موجود؛ UI کامل نیست</td>
      <td>FK و ownership validation و media mapping وجود دارد؛ tour picker/AI caption deferred است</td>
    </tr>
    <tr>
      <td>Insights</td>
      <td>فقط scope و ستون‌های DB آماده‌اند</td>
      <td>collector، snapshot job و UI تحلیلی هنوز ساخته نشده‌اند</td>
    </tr>
  </tbody>
</table>

مهم‌ترین محدودیت بیرونی فعلی این است که Meta app منتشرنشده webhookهای واقعی
production را حتی برای نقش‌های تست app تحویل نمی‌دهد. بنابراین outbound publishing می‌تواند
کار کند، ولی inbound comment/DM برای اثبات زنده به App Review، Business Verification،
دسترسی‌های لازم و active بودن subscription حساب در `subscribed_apps` وابسته است.
ثبت callback به‌تنهایی برای دریافت event کافی نیست؛ این subscription فعلاً از داخل کد
مدیریت نمی‌شود و بخشی از setup عملیاتی Meta است.

## ‏۸. APIهای داخلی مرتبط

<table dir="rtl">
  <thead>
    <tr>
      <th>مسیر</th>
      <th>احراز/مجوز</th>
      <th>کاربرد</th>
    </tr>
  </thead>
  <tbody>
    <tr>
      <td><code dir="ltr">POST /api/v1/instagram/oauth/authorize-url</code></td>
      <td>JWT سایت + <code dir="ltr">instagram:connect</code></td>
      <td>ساخت URL امن شروع OAuth</td>
    </tr>
    <tr>
      <td><code dir="ltr">GET /api/v1/instagram/oauth/callback</code></td>
      <td>عمومی؛ محافظت‌شده با state یک‌بارمصرف و recheck عضویت</td>
      <td>exchange کد، ذخیرهٔ اتصال و redirect به پنل</td>
    </tr>
    <tr>
      <td><code dir="ltr">GET /api/v1/instagram/account</code></td>
      <td>JWT سایت + agency context خواندنی</td>
      <td>وضعیت، username، scope و انقضا؛ بدون token</td>
    </tr>
    <tr>
      <td><code dir="ltr">DELETE /api/v1/instagram/account</code></td>
      <td>JWT سایت + <code dir="ltr">instagram:connect</code></td>
      <td>قطع محلی و حذف credential ذخیره‌شده</td>
    </tr>
    <tr>
      <td><code dir="ltr">GET /api/v1/instagram/webhook</code></td>
      <td>Webhook verify token</td>
      <td>handshake تنظیم Meta callback</td>
    </tr>
    <tr>
      <td><code dir="ltr">POST /api/v1/instagram/webhook</code></td>
      <td>HMAC روی raw body با Meta app secret</td>
      <td>دریافت event و صف‌کردن کامنت</td>
    </tr>
    <tr>
      <td><code dir="ltr">GET/POST/PATCH/DELETE /api/v1/publishing/posts…</code></td>
      <td>JWT سایت + <code dir="ltr">post:write</code> برای mutation</td>
      <td>تقویم، compose، edit، replace asset، retry و حذف قبل از انتشار</td>
    </tr>
  </tbody>
</table>

## ۹. تنظیمات لازم سرور

مقادیر نمونه در [`apps/core-api/.env.example`](../../apps/core-api/.env.example) هستند:

- ‏`INSTAGRAM_APP_ID` و `INSTAGRAM_APP_SECRET`: زوج credential بخش **Instagram Login**؛
  نه app ID/secret مربوط به Facebook Login.
- ‏`INSTAGRAM_REDIRECT_URI`: باید دقیقاً با callback ثبت‌شده در Meta یکسان باشد.
- ‏`INSTAGRAM_WEBHOOK_VERIFY_TOKEN`: رشتهٔ handshake webhook.
- ‏`TOKEN_ENCRYPTION_KEY`: دقیقاً ۳۲ بایت به‌صورت ۶۴ hex یا base64.
- ‏`APP_PUBLIC_URL`: مقصد بازگشت کاربر از callback به پنل.
- ‏`S3_DOMAIN` و تنظیمات storage: URL حاصل باید برای fetcherهای Meta عمومی و قابل دسترس
  باشد.
- ‏Redis: Bull برای jobها استفاده می‌شود و cache manager قرار است state OAuth را shared
  کند. با این حال، وضعیت جاری پروژه ثبت کرده است که پیکربندی cache عملاً به حافظهٔ همان
  process fallback می‌کند. بنابراین **قبل از چند replica باید این تنظیم اصلاح و با یک
  تست رفت‌وبرگشت تأیید شود**؛ وگرنه callback روی replica دیگر `invalid_state` می‌شود.

سمت Meta نیز redirect URI، webhook callback/verify token، fieldهای webhook، mode و access
level برنامه و subscription حساب باید هماهنگ باشند. این‌ها صرفاً با env کد تکمیل نمی‌شوند.

## ۱۰. چک‌لیست عیب‌یابی انتها‌به‌انتها

### اتصال انجام نمی‌شود

1. آیا کاربر owner آژانس و دارای `instagram:connect` است؟
2. آیا `TOKEN_ENCRYPTION_KEY` معتبر است؟ بدون آن endpoint شروع 503 می‌دهد.
3. آیا از credentialهای Instagram Login استفاده شده، نه Facebook app credentials؟
4. آیا `INSTAGRAM_REDIRECT_URI` با Meta dashboard دقیقاً یکسان است؟
5. آیا cache state تا callback باقی می‌ماند و بین replicaها مشترک است؟
6. نتیجهٔ query پنل کدام است: `denied`، `invalid_state`، `account_taken` یا
   `exchange_failed`؟

### پست منتشر نمی‌شود

1. وضعیت account و زمان انقضای token را از `GET /instagram/account` بررسی کنید.
2. ‏`failureReason` را ببینید: `token_invalid`، `quota_exceeded`،
   `media_unreachable`، `container_failed`، `publish_rejected` یا `interrupted`.
3. ‏asset URL را از شبکهٔ عمومی بررسی کنید؛ قابل دیدن بودن از لپ‌تاپ داخل شبکه کافی نیست.
4. ‏JPEG، حجم و aspect ratio را بررسی کنید.
5. در `interrupted` اول خود Instagram را چک کنید و بعد دستی retry کنید؛ retry کور ممکن
   است پست تکراری بسازد.

### کامنت به دایرکت تبدیل نمی‌شود

1. آیا Meta app منتشر و permissionهای comments/messages در دسترس است؟
2. آیا callback verify شده و همان account دارای active `subscribed_apps` است؟
3. آیا POST webhook با signature معتبر می‌رسد؟ raw body نباید در proxy تغییر کند.
4. آیا کامنت برای `igMediaId` پستی است که planner منتشر کرده و rule آن روشن است؟
5. آیا keyword match می‌شود، account connected است، agency suspended نیست و سقف ساعتی
   پر نشده؟
6. آیا برای `igCommentId` قبلاً claim `pending/failed/sent` وجود دارد؟ هر سه جلوی ارسال
   دوباره را می‌گیرند.

## ۱۱. نقشهٔ فایل‌های اصلی

- ‏UI اتصال:
  [`dashboard/agency/instagram`](../../apps/pwa/src/app/%5Blocale%5D/dashboard/agency/instagram/)
- ‏UI و API تقویم:
  [`dashboard/planner`](../../apps/pwa/src/app/%5Blocale%5D/dashboard/planner/)
- ‏controller/service اتصال:
  [`instagram.oauth.controller.ts`](../../apps/core-api/src/instagram/instagram.oauth.controller.ts)،
  [`instagram.oauth.service.ts`](../../apps/core-api/src/instagram/instagram.oauth.service.ts)،
  [`instagram.account.service.ts`](../../apps/core-api/src/instagram/instagram.account.service.ts)
- ‏entity و رمزنگاری token:
  [`instagram-account.entity.ts`](../../apps/core-api/src/instagram/instagram-account.entity.ts)،
  [`crypto.service.token-cipher.ts`](../../apps/core-api/src/libs/crypto/crypto.service.token-cipher.ts)
- ‏webhook و transportهای Meta:
  [`instagram.controller.ts`](../../apps/core-api/src/instagram/instagram.controller.ts)،
  [`instagram.publish.service.ts`](../../apps/core-api/src/instagram/instagram.publish.service.ts)،
  [`instagram.messaging.service.ts`](../../apps/core-api/src/instagram/instagram.messaging.service.ts)
- ‏scheduler و worker انتشار:
  [`publishing.dispatcher.ts`](../../apps/core-api/src/publishing/publishing.dispatcher.ts)،
  [`publishing.processor.ts`](../../apps/core-api/src/publishing/publishing.processor.ts)،
  [`publishing.service.ts`](../../apps/core-api/src/publishing/publishing.service.ts)
- کامنت→دایرکت:
  [`comment-auto-reply.service.ts`](../../apps/core-api/src/publishing/comment-auto-reply.service.ts)،
  [`comment-auto-reply.processor.ts`](../../apps/core-api/src/publishing/comment-auto-reply.processor.ts)

</div>
