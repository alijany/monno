import { Body, Controller, Get, Patch, Post, UseGuards } from '@nestjs/common';
import { Throttle } from '@nestjs/throttler';
import { CodedThrottlerGuard } from 'src/libs/error/error.guard.throttler';
import { UserEntity } from '../user/user.entity';
import { AuthService } from './auth.service';
import { CurrentUser } from './decorators/current-user.decorator';
import { SendEmailOtpDto, VerifyEmailOtpDto } from './dtos/email-otp.dto';
import { RefreshTokenDto, SendOtpDto, VerifyOtpDto } from './dtos/otp.dto'; // Import OTP DTOs and RefreshTokenDto
import { JwtAuthGuard } from './guards/jwt-auth.guard';
import { UpdatePhoneDto } from 'src/user/dtos/update-profile.dto';
import { UserService } from 'src/user/user.service';
import { CodedUnauthorizedException } from 'src/libs/error/error.exception.coded';
import { formPipes } from 'src/libs/error/error.pipe.validation';

@Controller('auth')
export class AuthController {
  constructor(
    private readonly authService: AuthService,
    private readonly userService: UserService,
  ) {}

  @UseGuards(JwtAuthGuard)
  @Get('profile')
  async getProfile(@CurrentUser() user: UserEntity) {
    return user;
  }

  // --- OTP Endpoints ---
  //
  // Explicitly throttled: the app registers ThrottlerModule but wires no global
  // guard, and these two are the unauthenticated front door — one spends SMS
  // credit per call, the other guesses a 4-digit code. Both matter more since
  // E4-1 gave the App Review account a fixed code.

  @Post('otp/send')
  @UseGuards(CodedThrottlerGuard)
  @Throttle({ default: { limit: 5, ttl: 60_000 } })
  async sendOtp(@Body(...formPipes) sendOtpDto: SendOtpDto) {
    return this.authService.sendOtp(sendOtpDto.phoneNumber, sendOtpDto.locale);
  }

  @Post('otp/verify')
  @UseGuards(CodedThrottlerGuard)
  @Throttle({ default: { limit: 10, ttl: 60_000 } })
  async verifyOtp(@Body(...formPipes) verifyOtpDto: VerifyOtpDto) {
    const result = await this.authService.verifyOtp(
      verifyOtpDto.phoneNumber,
      verifyOtpDto.otp,
      verifyOtpDto.deviceId,
    );

    // Return access token, refresh token and user info
    return {
      access_token: result.access_token,
      refresh_token: result.refresh_token,
      isNewUser: result.isNewUser,
      user: result.user,
    };
  }

  // --- Email OTP Endpoints ---
  //
  // The same front door for someone who has no phone number to give us.
  // Throttled like the phone pair: one spends a send, the other guesses a code.

  @Post('email/otp/send')
  @UseGuards(CodedThrottlerGuard)
  @Throttle({ default: { limit: 5, ttl: 60_000 } })
  async sendEmailOtp(@Body(...formPipes) sendEmailOtpDto: SendEmailOtpDto) {
    return this.authService.sendEmailOtp(
      sendEmailOtpDto.email,
      sendEmailOtpDto.locale,
    );
  }

  @Post('email/otp/verify')
  @UseGuards(CodedThrottlerGuard)
  @Throttle({ default: { limit: 10, ttl: 60_000 } })
  async verifyEmailOtp(
    @Body(...formPipes) verifyEmailOtpDto: VerifyEmailOtpDto,
  ) {
    const result = await this.authService.verifyEmailOtp(
      verifyEmailOtpDto.email,
      verifyEmailOtpDto.otp,
      verifyEmailOtpDto.deviceId,
    );

    return {
      access_token: result.access_token,
      refresh_token: result.refresh_token,
      isNewUser: result.isNewUser,
      user: result.user,
    };
  }

  @Post('refresh')
  async refreshToken(@Body(...formPipes) refreshTokenDto: RefreshTokenDto) {
    const refreshToken = refreshTokenDto.refresh_token;

    if (!refreshToken) {
      throw new CodedUnauthorizedException(
        'auth.token.refresh_missing',
        'Refresh token not found',
      );
    }

    const result = await this.authService.refreshTokens(
      refreshToken,
      refreshTokenDto.deviceId,
    );

    // Return new access token, refresh token and user info
    return {
      access_token: result.access_token,
      refresh_token: result.refresh_token,
      user: result.user,
    };
  }

  @Patch('profile/phone')
  @UseGuards(JwtAuthGuard)
  async updatePhoneNumber(
    @CurrentUser() user: UserEntity,
    @Body(...formPipes) updatePhoneDto: UpdatePhoneDto,
  ) {
    // Verify OTP first
    await this.authService.verifyOtpForPhoneChange(
      updatePhoneDto.phoneNumber,
      updatePhoneDto.otp,
    );

    // Update phone number
    const updatedUser = await this.userService.updatePhoneNumber(
      user.id,
      updatePhoneDto.phoneNumber,
    );

    return updatedUser;
  }
}
