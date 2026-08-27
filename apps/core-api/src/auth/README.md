# Authentication Module

The Authentication module provides comprehensive authentication and authorization functionality. It implements JWT-based authentication with OTP (One-Time Password) verification, refresh token functionality, and role-based access control.

## Overview

The authentication system uses a **dual token architecture** for enhanced security:
- **Access tokens**: Short-lived (15 minutes) for API authorization
- **Refresh tokens**: Long-lived (30 days) for automatic token renewal

## Architecture

### Token Management
- **Access tokens** are stored in localStorage and sent via Authorization header
- **Refresh tokens** are stored in httpOnly cookies for security
- **Automatic rotation**: new refresh tokens are issued on each refresh request
- **Stateless design**: no database persistence required for token management

The authentication system is designed to provide secure, user-friendly access to the platform through:
- OTP-based phone and email authentication (passwordless login)
- Google sign-in over server-side OAuth 2.0
- JWT token-based session management
- Role-based access control with admin privileges
- Secure user registration and profile management

## Architecture

### Core Components

#### Controller (`auth.controller.ts`)
Handles HTTP requests for authentication-related operations:
- **`GET /auth/profile`**: Retrieves authenticated user profile
- **`POST /auth/otp/send`**: Sends a 4-digit OTP to a phone number
- **`POST /auth/otp/verify`**: Verifies the phone OTP and returns JWT tokens
- **`POST /auth/email/otp/send`**: Sends a 6-digit OTP to an email address
- **`POST /auth/email/otp/verify`**: Verifies the email OTP and returns JWT tokens
- **`GET /auth/google/authorize`**: Returns the Google consent URL to navigate to
- **`GET /auth/google/callback`**: Where Google returns; redirects back to the panel
- **`POST /auth/google/session`**: Exchanges the callback's one-time code for the tokens
- **`POST /auth/refresh`**: Exchanges a refresh token for a new pair
- **`PATCH /auth/profile/phone`**: Changes the caller's phone number

#### Service (`auth.service.ts`)
Contains the business logic for authentication operations:
- **OTP Management**: Generation, storage, and validation of OTPs
- **Google identity**: `signInWithGoogle` accepts an identity only when Google reports
  `email_verified === true` (see `google.oauth.service.ts`)
- **JWT Token Management**: Creation and validation of JWT tokens
- **User Authentication**: Phone number validation and user creation
- **Role Management**: Handling user roles and permissions

#### Module (`auth.module.ts`)
Configures the authentication module with necessary dependencies and providers.

## Features

### 1. OTP Authentication Flow

The system uses a passwordless approach with OTP verification over **two independent
channels**: a phone number by SMS, and an email address by mail. Neither is linked to the
other — a verified email that matches no row creates its own account (founder decision
2026-08-27: no account linking in v1). Every verify path, Google sign-in included, shares
one sign-in tail (`completeSignIn`), which is what guarantees a person arriving by any
channel claims their pending agency invitations.

1. **Send OTP** (`/auth/otp/send`)
   - Validates phone number format (Iranian format)
   - Generates secure 4-digit OTP using crypto.randomInt
   - Stores OTP in Redis cache with 5-minute TTL
   - Sends OTP via SMS service. In development the code is logged instead

2. **Verify OTP** (`/auth/otp/verify`)
   - Validates phone number and OTP
   - Creates user account if doesn't exist
   - Assigns default USER role to new users
   - Accepts the caller's pending **agency** invitations (`AgencyMemberService`),
     so an invited colleague lands inside the agency on their first login.
     Platform-role invitations still require an explicit accept/reject call.
   - Returns JWT access token, refresh token and user profile
   - Supports optional device fingerprinting

3. **Send email OTP** (`/auth/email/otp/send`)
   - Normalises the address by lowercasing and trimming, nothing else
   - Generates a secure **6-digit** OTP and caches it at `otp:email:<address>`
   - Renders subject and both bodies from `src/libs/i18n/i18n.templates.email.ts`
     in the locale the client reported, and sends it through `MailService`
   - Development logs the code *and* still sends, whenever SMTP is configured

4. **Verify email OTP** (`/auth/email/otp/verify`)
   - Same tail as the phone flow: find-or-create, `Role.USER`, invitation claim, tokens
   - Sets `emailVerifiedAt` the first time an address is confirmed

### 2. Google Sign-In

A third identity channel, and the same rule: a verified Google address that matches an
existing `email` **is** that account, and one that matches nothing creates its own. A
phone-only account for the same person is deliberately neither found nor merged.

Structured after `instagram/instagram.oauth.service.ts`, which is the same dance:

1. **`GET /auth/google/authorize`** mints an unguessable `state` into the cache with a
   600s TTL, carrying the negotiated locale and a validated same-site redirect path — the
   browser reaches Google by navigation, so nothing in the callback query string is
   trusted. Returns the consent URL; the panel navigates to it in the full page.
2. **`GET /auth/google/callback`** consumes the `state` first, whatever else happened, so a
   replayed callback is refused. It exchanges the code server-side, reads the identity from
   `/oauth2/v3/userinfo` rather than from the token response — which is what lets this flow
   skip `id_token` signature verification and the `google-auth-library` dependency — and
   runs the shared sign-in tail.
3. **`POST /auth/google/session`** hands the panel the minted session in exchange for a
   single-use code with a 60s TTL. The redirect carries that code and never the tokens
   themselves: a redirect target is written into browser history, the referrer, and every
   access log in between.

Every failure — a denied consent, a missing or replayed `state`, a failed exchange, an
unverified address — redirects to `/login` with a machine-readable `google_error` the panel
words itself, and never a raw provider message. The Google `access_token` and `id_token`
are used once, server-side, and are never stored, logged or returned to the browser; unlike
Instagram there is nothing to call later.

The redirect URI is one fixed absolute URL on the API origin (`GOOGLE_REDIRECT_URI`),
registered on the Google client and matched exactly. Deriving it from the requesting host
would break the day the site gains per-language hostnames.

### 3. JWT Token Management

- **Access Token Structure**: Contains user ID, phone number, and admin status
- **Refresh Token Structure**: Contains user ID, token type, and optional device ID
- **Security**: Signed using separate configurable secret keys
- **Dual Payload Types**: Access and refresh tokens with different structures

```typescript
interface JwtPayload {
  username: string;  // Phone, else email, else the user id — never undefined
  sub: string;       // User ID
  isAdmin: boolean;  // Admin role flag
  iat?: number;      // Issued at
  exp?: number;      // Expires at
}

interface RefreshJwtPayload {
  sub: string;           // User ID
  type: 'refresh';       // Token type identifier
  deviceId?: string;     // Optional device fingerprinting
  iat: number;          // Issued at
  exp: number;          // Expires at
}
```

### 4. Role-Based Access Control

Roles come in two scopes, in one table (`RolesEntity`): **platform** roles carry no
agency, **agency** roles carry one.

- **User / Admin**: platform roles. `RolesGuard` + `@Roles(Role.ADMIN)` answer only
  these — it ignores agency-scoped rows and throws if an agency role is passed to it,
  because it has no idea *which* agency a request is about.
- **Agency owner / member**: agency-scoped. Enforced by `@AgencyScoped()` and
  `@RequireAgencyPermission()` from `src/agency/` — see
  `docs/engine/e4-agency-shell.md` §2.8.
- **Invitation System**: a pending row grants nothing until it is accepted.

### 5. Security Features

- **Cryptographically Secure OTP**: Uses `crypto.randomInt` for OTP generation
- **Phone Number Validation**: Uses `libphonenumber-js` for international phone validation
- **Password Hashing**: Uses bcrypt for password security (legacy support)
- **Cache-based OTP Storage**: Redis caching with automatic expiration
- **Input Validation**: Comprehensive DTO validation with class-validator

## Directory Structure

```
src/auth/
├── auth.controller.ts       # HTTP request handlers
├── auth.service.ts          # Business logic and authentication operations
├── auth.module.ts          # Module configuration
├── google.oauth.service.ts # Google OAuth state, code exchange, session handoff
├── decorators/
│   ├── current-user.decorator.ts    # Extract current user from request
│   ├── public.decorator.ts          # Mark endpoints as public
│   └── roles.decorator.ts           # Role-based access control
├── dtos/
│   ├── otp.dto.ts          # Phone OTP and refresh-token DTOs
│   ├── email-otp.dto.ts    # Email OTP DTOs (6-digit code)
│   └── google-oauth.dto.ts # Google authorize and session-exchange DTOs
├── guards/
│   ├── jwt-auth.guard.ts   # JWT authentication guard
│   └── roles.guard.ts      # Role-based authorization guard
├── strategies/
│   └── jwt.strategy.ts     # JWT passport strategy
└── types/
    └── jwt-payload.interface.ts  # JWT payload type definitions
```

## Usage Examples

### Protecting Endpoints with Authentication

```typescript
import { UseGuards } from '@nestjs/common';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { CurrentUser } from '../auth/decorators/current-user.decorator';
import { UserEntity } from '../user/user.entity';

@Controller('protected')
export class ProtectedController {
  @UseGuards(JwtAuthGuard)
  @Get('profile')
  getProfile(@CurrentUser() user: UserEntity) {
    return { user };
  }
}
```

### Making Endpoints Public

```typescript
import { Public } from '../auth/decorators/public.decorator';

@Controller('public')
export class PublicController {
  @Public()
  @Get('info')
  getPublicInfo() {
    return { message: 'This is public' };
  }
}
```

### Role-Based Protection

```typescript
import { UseGuards } from '@nestjs/common';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { RolesGuard } from '../auth/guards/roles.guard';
import { Roles } from '../auth/decorators/roles.decorator';
import { Role } from '../roles/roles.constants';

@Controller('admin')
export class AdminController {
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(Role.ADMIN)
  @Get('dashboard')
  getAdminDashboard() {
    return { message: 'Admin only content' };
  }
}
```

## API Endpoints

### Send OTP
```http
POST /api/v1/auth/otp/send
Content-Type: application/json

{
  "phoneNumber": "+989123456789"
}
```

**Response:**
```json
{
  "message": "رمز یکبار مصرف با موفقیت ارسال شد."
}
```

### Verify OTP
```http
POST /api/v1/auth/otp/verify
Content-Type: application/json

{
  "phoneNumber": "+989123456789",
  "otp": "1234",
  "deviceId": "optional-device-fingerprint"
}
```

**Response:**
```json
{
  "access_token": "eyJhbGciOiJIUzI1NiIs...",
  "refresh_token": "eyJhbGciOiJIUzI1NiIs...",
  "user": {
    "id": 1,
    "phone": "+989123456789",
    "name": null,
    "isAdmin": false,
    "created_at": "2025-01-01T00:00:00.000Z"
  }
}
```

### Send Email OTP
```http
POST /api/v1/auth/email/otp/send
Content-Type: application/json

{
  "email": "person@example.com",
  "locale": "fa"
}
```

### Verify Email OTP
```http
POST /api/v1/auth/email/otp/verify
Content-Type: application/json

{
  "email": "person@example.com",
  "otp": "123456",
  "deviceId": "optional-device-fingerprint"
}
```

Returns the same `access_token` / `refresh_token` / `isNewUser` / `user` shape as the phone
verify endpoint. The created row carries the lowercased address and `emailVerifiedAt`.

### Google Sign-In
```http
GET /api/v1/auth/google/authorize?locale=fa&redirect=/dashboard/agency
```

Returns `{ "url": "https://accounts.google.com/o/oauth2/v2/auth?..." }`. The panel performs
a full-page navigation to it. Google then returns the browser to
`/api/v1/auth/google/callback`, which redirects to `<APP_PUBLIC_URL>/login` carrying either
`?google_session=<one-time code>` or `?google_error=<code>`.

```http
POST /api/v1/auth/google/session
Content-Type: application/json

{
  "code": "the google_session value from the redirect"
}
```

Returns the same `access_token` / `refresh_token` / `isNewUser` / `user` shape as the verify
endpoints. The code is single-use and expires after 60 seconds.

### Refresh Token
```http
POST /api/v1/auth/refresh
Content-Type: application/json

{
  "refresh_token": "eyJhbGciOiJIUzI1NiIs...",
  "deviceId": "optional-device-fingerprint"
}
```

**Response:**
```json
{
  "access_token": "eyJhbGciOiJIUzI1NiIs...",
  "refresh_token": "eyJhbGciOiJIUzI1NiIs...",
  "user": {
    "id": 1,
    "phone": "+989123456789",
    "name": null,
    "isAdmin": false,
    "created_at": "2025-01-01T00:00:00.000Z"
  }
}
```

### Get Profile
```http
GET /api/v1/auth/profile
Authorization: Bearer eyJhbGciOiJIUzI1NiIs...
```

## Configuration

The authentication module requires the following environment variables:

```env
# JWT Configuration
JWT_SECRET=your-jwt-secret-key
JWT_REFRESH_SECRET=your-separate-refresh-secret-key
ACCESS_TOKEN_TTL=15m
REFRESH_TOKEN_TTL=30d

# Redis Configuration (for OTP storage)
REDIS_HOST=localhost
REDIS_PORT=6379
REDIS_PASSWORD=optional-password

# SMS and mail delivery — see apps/core-api/.env.example for the full blocks
ASANAK_API_USER=...
ASANAK_API_PASS=...
SMTP_HOST=...
SMTP_USER=...
SMTP_PASS=...
SMTP_FROM=...
```

`SMTP_FROM` must resolve to `SMTP_USER` or one of its aliases; the server rejects any other
sender with `501 5.5.4`. With no SMTP credentials configured, mail sends report failure
instead of opening a connection, so the API still runs.

## Security Considerations

1. **OTP Security**:
   - 4-digit phone OTP and 6-digit email OTP, both cryptographically generated
   - 5-minute expiration time
   - Single-use tokens (deleted after verification)
   - Both send endpoints are throttled at 5/minute, both verify endpoints at 10/minute

2. **JWT Security**:
   - Separate secrets for access and refresh tokens
   - Short-lived access tokens (15 minutes) reduce exposure window
   - Automatic token rotation on refresh
   - Stateless authentication without database overhead

3. **Refresh Token Security**:
   - Dedicated `JWT_REFRESH_SECRET` for signing refresh tokens
   - Optional device binding through `deviceId` claim
   - Automatic invalidation on token refresh

4. **Phone Number Validation**:
   - International format validation
   - Iranian phone number support
   - Consistent formatting across the system

5. **Input Validation**:
   - DTO-based request validation
   - Phone number format verification
   - OTP length and format checks

## Error Handling

The module provides comprehensive error handling with localized Persian messages:

- **Invalid Phone Number**: `فرمت شماره تلفن نامعتبر است.`
- **Invalid OTP**: `رمز یکبار مصرف نامعتبر است.`
- **Expired OTP**: `رمز یکبار مصرف منقضی شده یا یافت نشد.`
- **SMS Failure**: `ارسال رمز یکبار مصرف ناموفق بود.`
- **User Creation Error**: `پردازش حساب کاربری ناموفق بود.`

## Dependencies

- **@nestjs/jwt**: JWT token management
- **@nestjs/passport**: Authentication strategies
- **@nestjs/cache-manager**: OTP caching
- **bcrypt**: Password hashing (legacy support)
- **libphonenumber-js**: Phone number validation
- **class-validator**: Input validation
- **crypto**: Secure OTP generation

## Testing

The authentication module should be tested with:
- OTP generation and validation
- JWT token creation and verification
- Phone number validation
- Role-based access control
- Error handling scenarios

## Future Enhancements

Potential improvements for the authentication system:
- Multi-factor authentication (MFA)
- Linking a Google identity to an existing phone account, and merging two rows for one
  person (explicitly out of v1: founder decision 2026-08-27)
- Biometric authentication support
- Session management and refresh tokens
- Rate limiting for OTP requests
- Audit logging for authentication events
