import { Global, Module } from '@nestjs/common';
import { APP_GUARD } from '@nestjs/core';
import { AuthController } from './auth.controller';
import { AuthGuard } from './auth.guard';
import { JwtVerifierService } from './jwt-verifier.service';

/**
 * Global so the AuthGuard protects every route by default (opt out with @Public()).
 */
@Global()
@Module({
  controllers: [AuthController],
  providers: [JwtVerifierService, { provide: APP_GUARD, useClass: AuthGuard }],
  exports: [JwtVerifierService],
})
export class AuthModule {}
