import { Controller, Get } from '@nestjs/common';
import { ApiBearerAuth, ApiOkResponse, ApiTags } from '@nestjs/swagger';
import type { AuthUser } from './auth-user.interface';
import { CurrentUser } from './current-user.decorator';
import { MeDto } from './me.dto';

@ApiTags('auth')
@ApiBearerAuth('supabase')
@Controller('me')
export class AuthController {
  /** Returns the current authenticated user. Proves the token was verified. */
  @Get()
  @ApiOkResponse({ type: MeDto })
  me(@CurrentUser() user: AuthUser): MeDto {
    return { id: user.id, email: user.email, role: user.role };
  }
}
