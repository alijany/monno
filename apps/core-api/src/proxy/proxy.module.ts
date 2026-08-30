import { MikroOrmModule } from '@mikro-orm/nestjs';
import { Module } from '@nestjs/common';
import { ProxyReconcilerService } from './proxy-reconciler.service';
import { ProxyUpstreamEntity } from './proxy-upstream.entity';
import { ProxyUpstreamService } from './proxy-upstream.service';
import { ProxyUriParser } from './proxy-uri.parser';
import { ProxyController } from './proxy.controller';
import { XrayControlService } from './xray-control.service';

/**
 * The control plane for the xray sidecar's upstream pool.
 *
 * It owns *which* upstreams exist; `src/libs/outbound/` owns dialling through
 * them. The two never talk: the API reaches the sidecar's SOCKS inbound, this
 * module reaches its (unauthenticated, internal-network-only) gRPC API, and the
 * only thing they share is the sidecar itself.
 */
@Module({
  imports: [MikroOrmModule.forFeature([ProxyUpstreamEntity])],
  controllers: [ProxyController],
  providers: [
    ProxyUriParser,
    ProxyUpstreamService,
    XrayControlService,
    ProxyReconcilerService,
  ],
  exports: [ProxyUpstreamService],
})
export class ProxyModule {}
