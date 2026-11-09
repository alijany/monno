import { ProductCapabilitiesService } from 'src/product-capabilities/product-capabilities.service';
import { CreateRequestContext, MikroORM } from '@mikro-orm/core';
import { Process, Processor } from '@nestjs/bull';
import { Job } from 'bull';
import { INSTAGRAM_MESSAGE_QUEUE } from './engagement.constants';
import { EngagementMessageService } from './engagement-message.service';
import { InstagramMessageEvent } from 'src/instagram/instagram.constants';

/**
 * One webhook messaging event, persisted durably before anything else happens
 * to it. Unlike the comment auto-reply processor, there is no automated
 * decision here — an ordinary DM is answered by a human, so this job's whole
 * job is ingestion: real inbound text, an outgoing echo of our own send, or an
 * unsupported attachment placeholder, all converging on the conversation and
 * message rows the manual inbox reads.
 */
@Processor(INSTAGRAM_MESSAGE_QUEUE)
export class EngagementMessageProcessor {
  constructor(
    // Required by @CreateRequestContext: Bull runs outside the HTTP lifecycle.
    private readonly orm: MikroORM,
    private readonly engagementMessages: EngagementMessageService,
    private readonly availability: ProductCapabilitiesService,
  ) {}

  @Process()
  @CreateRequestContext()
  async handle(job: Job<InstagramMessageEvent>): Promise<void> {
    if (!this.availability.instagram) return; // Deliberately unsupported intake; no content retained.
    await this.engagementMessages.ingestWebhook(job.data);
  }
}
