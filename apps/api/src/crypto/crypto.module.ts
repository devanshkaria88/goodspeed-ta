import { Global, Module } from '@nestjs/common';
import { EncryptionService } from './encryption.service';

/** Encryption is needed wherever secrets are stored; expose it globally. */
@Global()
@Module({
  providers: [EncryptionService],
  exports: [EncryptionService],
})
export class CryptoModule {}
