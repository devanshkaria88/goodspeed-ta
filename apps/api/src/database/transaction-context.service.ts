import { AsyncLocalStorage } from 'node:async_hooks';
import { Injectable } from '@nestjs/common';
import { InjectDataSource } from '@nestjs/typeorm';
import { DataSource, type EntityManager } from 'typeorm';

interface TxStore {
  manager: EntityManager;
}

/**
 * Exposes the EntityManager that the current request should use for queries.
 *
 * For authenticated requests the RLS interceptor binds a transaction-scoped
 * manager (with ROLE authenticated + the JWT claims set) into AsyncLocalStorage,
 * so singleton services get the right per-request, RLS-enforced connection
 * without threading it through every call. Outside that context, queries use the
 * default manager (e.g. the public health check).
 */
@Injectable()
export class TransactionContextService {
  private readonly als = new AsyncLocalStorage<TxStore>();

  constructor(@InjectDataSource() private readonly dataSource: DataSource) {}

  run<T>(manager: EntityManager, fn: () => T): T {
    return this.als.run({ manager }, fn);
  }

  get manager(): EntityManager {
    return this.als.getStore()?.manager ?? this.dataSource.manager;
  }
}
