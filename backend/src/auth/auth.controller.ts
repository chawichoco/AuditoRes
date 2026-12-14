import { Body, Controller, Get, Post, Req, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiTags, ApiBody, } from '@nestjs/swagger';
import { AuthGuard } from '@nestjs/passport';
import { AuthService } from './auth.service';
import { RegisterDto } from './dto/register.dto';
import { LoginDto } from './dto/login.dto';

@ApiTags('Authentication')
@Controller('auth')
export class AuthController {
  constructor(private service: AuthService) {}
  @Post('register') register(@Body() dto: RegisterDto) { return this.service.register(dto); }
  @Post('login') login(@Body() dto: LoginDto) { return this.service.login(dto.email, dto.password); }
  
@Post('forgot-password')
@ApiBody({
  schema: {
    type: 'object',
    properties: {
      email: {
        type: 'string',
        example: 'yourgmail@gmail.com',
      },
    },
    required: ['email'],
  },
})
forgotPassword(@Body('email') email: string) {
  return this.service.requestPasswordReset(email);
}


@Post('verify-reset-otp')
@ApiBody({
  schema: {
    type: 'object',
    properties: {
      email: {
        type: 'string',
        example: 'user@gmail.com'
      },
      otp: {
        type: 'string',
        example: '123456'
      }
    },
    required: ['email', 'otp']
  }
})
verifyResetOtp(
  @Body('email') email: string,
  @Body('otp') otp: string
) {
  return this.service.verifyPasswordResetOtp(email, otp);
}

@Post('reset-password')
@ApiBody({
  schema: {
    type: 'object',
    properties: {
      email: {
        type: 'string',
        example: 'user@gmail.com'
      },
      resetToken: {
        type: 'string'
      },
      newPassword: {
        type: 'string',
        example: 'NewPassword123'
      }
    },
    required: ['email', 'resetToken', 'newPassword']
  }
})
resetPassword(
  @Body('email') email: string,
  @Body('resetToken') resetToken: string,
  @Body('newPassword') newPassword: string
) {
  return this.service.resetPassword(email, resetToken, newPassword);
}


  @Get('me') @ApiBearerAuth() @UseGuards(AuthGuard('jwt')) me(@Req() req: any) { return this.service.me(req.user.user_id); }
}
