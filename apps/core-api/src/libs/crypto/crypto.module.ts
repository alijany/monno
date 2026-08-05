import { Global, Module } from '@nestjs/common';
import { TokenCipherService } from './crypto.service.token-cipher';

/**
 * Shared crypto primitives. Global because credential encryption is
 * cross-cutting — every module that stores a third-party token must use the
 * same cipher and key, never its own.
 */
@Global()
@Module({
  providers: [TokenCipherService],
  exports: [TokenCipherService],
})
export class CryptoModule {}
