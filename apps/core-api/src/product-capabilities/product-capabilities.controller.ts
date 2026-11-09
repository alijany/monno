import { Controller, Get } from '@nestjs/common';
import { ProductCapabilitiesService } from './product-capabilities.service';

@Controller('product-capabilities')
export class ProductCapabilitiesController {
  constructor(private readonly capabilities: ProductCapabilitiesService) {}

  @Get()
  get(): { instagram: boolean } {
    return { instagram: this.capabilities.instagram };
  }
}
