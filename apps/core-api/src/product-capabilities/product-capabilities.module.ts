import { Global, Module } from '@nestjs/common';
import { ProductCapabilitiesController } from './product-capabilities.controller';
import { ProductCapabilitiesService } from './product-capabilities.service';

@Global()
@Module({
  controllers: [ProductCapabilitiesController],
  providers: [ProductCapabilitiesService],
  exports: [ProductCapabilitiesService],
})
export class ProductCapabilitiesModule {}
