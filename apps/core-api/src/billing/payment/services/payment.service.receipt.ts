import { EntityRepository } from '@mikro-orm/core';
import { InjectRepository } from '@mikro-orm/nestjs/mikro-orm.common';
import { Injectable } from '@nestjs/common';
import { BaseRepositoryService } from 'src/libs/orm/orm.repository.service.base';
import { PaymentReceipt } from '../entities/payment-receipt.entity';

@Injectable()
export class PaymentReceiptService extends BaseRepositoryService<PaymentReceipt> {
  constructor(
    @InjectRepository(PaymentReceipt)
    repository: EntityRepository<PaymentReceipt>,
  ) {
    super(repository);
  }
}
