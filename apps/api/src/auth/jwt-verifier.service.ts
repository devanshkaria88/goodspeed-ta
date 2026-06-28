import { Injectable, Logger } from '@nestjs/common';
import { createRemoteJWKSet, jwtVerify, type JWTPayload, type JWTVerifyOptions } from 'jose';

/**
 * Verifies Supabase access tokens.
 *
 * Preferred: asymmetric signing keys via the JWKS endpoint (the default for new
 * Supabase projects). Fallback: a shared HS256 secret for legacy projects (and
 * for local development without Supabase). Supabase issues the token; we only
 * verify it. We never mint tokens.
 */
@Injectable()
export class JwtVerifierService {
  private readonly logger = new Logger(JwtVerifierService.name);
  private readonly jwks?: ReturnType<typeof createRemoteJWKSet>;
  private readonly secret?: Uint8Array;
  private readonly audience: string;
  private readonly issuer?: string;

  constructor() {
    const jwksUrl = process.env.SUPABASE_JWKS_URL?.trim();
    const secret = process.env.SUPABASE_JWT_SECRET?.trim();
    const supabaseUrl = process.env.SUPABASE_URL?.trim();

    this.audience = process.env.SUPABASE_JWT_AUD?.trim() || 'authenticated';
    this.issuer = supabaseUrl ? `${supabaseUrl.replace(/\/$/, '')}/auth/v1` : undefined;

    if (jwksUrl) {
      this.jwks = createRemoteJWKSet(new URL(jwksUrl));
      this.logger.log('JWT verification: JWKS (asymmetric)');
    } else if (secret) {
      this.secret = new TextEncoder().encode(secret);
      this.logger.warn('JWT verification: HS256 shared secret (set SUPABASE_JWKS_URL for production)');
    } else {
      throw new Error('Configure SUPABASE_JWKS_URL (preferred) or SUPABASE_JWT_SECRET');
    }
  }

  async verify(token: string): Promise<JWTPayload> {
    const options: JWTVerifyOptions = { audience: this.audience };
    if (this.issuer) options.issuer = this.issuer;

    if (this.jwks) {
      const { payload } = await jwtVerify(token, this.jwks, options);
      return payload;
    }
    const { payload } = await jwtVerify(token, this.secret!, options);
    return payload;
  }
}
