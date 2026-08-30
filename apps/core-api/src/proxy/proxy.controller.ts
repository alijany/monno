import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  ParseIntPipe,
  Patch,
  Post,
  UseGuards,
} from '@nestjs/common';
import { Roles } from 'src/auth/decorators/roles.decorator';
import { JwtAuthGuard } from 'src/auth/guards/jwt-auth.guard';
import { RolesGuard } from 'src/auth/guards/roles.guard';
import { validationPipes } from 'src/libs/error/error.pipe.validation';
import { Role } from 'src/roles/roles.constants';
import { ImportProxyUrisDto, UpdateProxyUpstreamDto } from './dtos/proxy.dto';
import { ProxyReconcilerService } from './proxy-reconciler.service';
import { ProxyUpstreamEntity } from './proxy-upstream.entity';
import { ProxyUpstreamService } from './proxy-upstream.service';
import { XrayControlService } from './xray-control.service';

/**
 * The operator's view of one upstream.
 *
 * Deliberately built by hand rather than serialising the entity: the URI is a
 * credential, and a hand-written projection is what makes "no endpoint returns
 * it" reviewable in one place instead of resting on a `hidden: true` flag
 * surviving every future refactor.
 */
function toProxyView(row: ProxyUpstreamEntity, selected: string[]) {
  return {
    id: row.id,
    tag: row.tag,
    remark: row.remark,
    protocol: row.protocol,
    host: row.host,
    port: row.port,
    enabled: row.enabled,
    selected: selected.includes(row.tag),
    lastSelectedAt: row.lastSelectedAt ?? null,
    uplinkBytes: Number(row.uplinkBytes ?? 0),
    downlinkBytes: Number(row.downlinkBytes ?? 0),
    statsAt: row.statsAt ?? null,
  };
}

/**
 * Admin control plane for the outbound proxy pool
 * (`docs/engine/e2-engagement-agent.md` §10).
 *
 * `enabled` is desired state, not observed state: a row is only live once the
 * reconciler has pushed it to xray, which every mutation here triggers.
 */
@Controller('proxies')
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles(Role.ADMIN)
export class ProxyController {
  constructor(
    private readonly upstreams: ProxyUpstreamService,
    private readonly reconciler: ProxyReconcilerService,
    private readonly xray: XrayControlService,
  ) {}

  /**
   * Reports only what is actually knowable: `enabled` from the row, `selected`
   * from the balancer, traffic from the last stats snapshot. There is no
   * per-upstream `alive` — this xray version exposes observatory health only in
   * its log, and with `leastPing` one tag being selected proves nothing about
   * the rest. Inventing the field would mislead the operator deciding whether
   * their list needs refreshing.
   */
  @Get()
  async list() {
    const [items] = await this.upstreams.findAll(
      {},
      { orderBy: { id: 'ASC' } },
    );

    // The sidecar may be unreachable; that must not hide the configured rows.
    const selected = await this.xray.balancerInfo().catch(() => [] as string[]);

    return { items: items.map((row) => toProxyView(row, selected)) };
  }

  @Post('import')
  async import(@Body(...validationPipes) dto: ImportProxyUrisDto) {
    const results = await this.upstreams.importUris(dto.uris);
    const reconcile = await this.reconciler.reconcile();

    return {
      results,
      imported: results.filter((result) => result.imported).length,
      failed: results.filter((result) => !result.imported).length,
      reconcile,
    };
  }

  @Patch(':id')
  async update(
    @Param('id', ParseIntPipe) id: number,
    @Body(...validationPipes) dto: UpdateProxyUpstreamDto,
  ) {
    const row = await this.upstreams.setEnabled(id, dto.enabled);
    const reconcile = await this.reconciler.reconcile();

    return { item: toProxyView(row, reconcile.selected), reconcile };
  }

  @Delete(':id')
  async remove(@Param('id', ParseIntPipe) id: number) {
    const row = await this.upstreams.getByIdOrThrow(id);
    await this.upstreams.remove(row);

    return { success: true, reconcile: await this.reconciler.reconcile() };
  }

  @Post('reconcile')
  reconcile() {
    return this.reconciler.reconcile();
  }
}
