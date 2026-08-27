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
- OTP-based phone number authentication (passwordless login)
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
- **`POST /auth/refresh`**: Exchanges a refresh token for a new pair
- **`PATCH /auth/profile/phone`**: Changes the caller's phone number

#### Service (`auth.service.ts`)
Contains the business logic for authentication operations:
- **OTP Management**: Generation, storage, and validation of OTPs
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
2026-08-27: no account linking in v1). Both verify paths share one sign-in tail
(`completeOtpSignIn`), which is what guarantees a person arriving by either channel claims
their pending agency invitations.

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

### 2. JWT Token Management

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

### 3. Role-Based Access Control

Roles come in two scopes, in one table (`RolesEntity`): **platform** roles carry no
agency, **agency** roles carry one.

- **User / Admin**: platform roles. `RolesGuard` + `@Roles(Role.ADMIN)` answer only
  these — it ignores agency-scoped rows and throws if an agency role is passed to it,
  because it has no idea *which* agency a request is about.
- **Agency owner / member**: agency-scoped. Enforced by `@AgencyScoped()` and
  `@RequireAgencyPermission()` from `src/agency/` — see
  `docs/engine/e4-agency-shell.md` §2.8.
- **Invitation System**: a pending row grants nothing until it is accepted.

### 4. Security Features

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
├── decorators/
│   ├── current-user.decorator.ts    # Extract current user from request
│   ├── public.decorator.ts          # Mark endpoints as public
│   └── roles.decorator.ts           # Role-based access control
├── dtos/
│   ├── otp.dto.ts          # Phone OTP and refresh-token DTOs
│   └── email-otp.dto.ts    # Email OTP DTOs (6-digit code)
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
- Google sign-in (`docs/tasks/`)
- Biometric authentication support
- Session management and refresh tokens
- Rate limiting for OTP requests
- Audit logging for authentication events
