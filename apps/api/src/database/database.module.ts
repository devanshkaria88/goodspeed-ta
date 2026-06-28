import { Global, Module } from '@nestjs/common';
import { APP_INTERCEPTOR } from '@nestjs/core';
import { TypeOrmModule } from '@nestjs/typeorm';
import { buildDataSourceOptions } from './data-source';
import { RlsInterceptor } from './rls.interceptor';
import { TransactionContextService } from './transaction-context.service';

/**
 * Owns the TypeORM connection and the request-scoped RLS context. Global so
 * feature modules can inject the DataSource / TransactionContextService freely.
 */
@Global()
@Module({
  imports: [
    TypeOrmModule.forRootAsync({
      useFactory: () => ({
        ...buildDataSourceOptions(),
        autoLoadEntities: true,
      }),
    }),
  ],
  providers: [
    TransactionContextService,
    { provide: APP_INTERCEPTOR, useClass: RlsInterceptor },
  ],
  exports: [TransactionContextService],
})
export class DatabaseModule {}
