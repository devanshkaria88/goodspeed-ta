import {
  type CallHandler,
  type ExecutionContext,
  Injectable,
  type NestInterceptor,
} from '@nestjs/common';
import { InjectDataSource } from '@nestjs/typeorm';
import type { JWTPayload } from 'jose';
import { lastValueFrom, Observable } from 'rxjs';
import { DataSource } from 'typeorm';
import { TransactionContextService } from './transaction-context.service';

/**
 * Makes Supabase RLS enforce ownership over our direct TypeORM connection.
 *
 * For each authenticated request it opens a transaction, switches to the
 * `authenticated` role and sets `request.jwt.claims` to the verified JWT, then
 * runs the handler with that transaction's EntityManager bound into the
 * transaction context. Postgres' native auth.uid() then resolves to the caller,
 * and every policy is evaluated as the authenticated role. Commit on success,
 * rollback on error. Public requests (no claims) skip all of this.
 */
@Injectable()
export class RlsInterceptor implements NestInterceptor {
  constructor(
    @InjectDataSource() private readonly dataSource: DataSource,
    private readonly txContext: TransactionContextService,
  ) {}

  async intercept(context: ExecutionContext, next: CallHandler): Promise<Observable<unknown>> {
    const request = context.switchToHttp().getRequest<{ authClaims?: JWTPayload }>();
    const claims = request.authClaims;
    if (!claims) {
      return next.handle();
    }

    const queryRunner = this.dataSource.createQueryRunner();
    await queryRunner.connect();
    await queryRunner.startTransaction();
    await queryRunner.query('SET LOCAL ROLE authenticated');
    await queryRunner.query("SELECT set_config('request.jwt.claims', $1, true)", [
      JSON.stringify(claims),
    ]);

    return new Observable((subscriber) => {
      this.txContext.run(queryRunner.manager, () => {
        lastValueFrom(next.handle())
          .then(async (value) => {
            await queryRunner.commitTransaction();
            await queryRunner.release();
            subscriber.next(value);
            subscriber.complete();
          })
          .catch(async (error) => {
            await queryRunner.rollbackTransaction();
            await queryRunner.release();
            subscriber.error(error);
          });
      });
    });
  }
}
