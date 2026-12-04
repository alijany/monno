import {
  Body,
  Controller,
  DefaultValuePipe,
  Get,
  Param,
  ParseIntPipe,
  Patch,
  PipeTransform,
  Post,
  Query,
  ServiceUnavailableException,
  UseGuards,
} from '@nestjs/common';
import { CurrentUser } from 'src/auth/decorators/current-user.decorator';
import { Roles } from 'src/auth/decorators/roles.decorator';
import { JwtAuthGuard } from 'src/auth/guards/jwt-auth.guard';
import { RolesGuard } from 'src/auth/guards/roles.guard';
import { Role } from 'src/roles/roles.constants';
import { UserEntity } from 'src/user/user.entity';
import { NamadDownloadService } from './namad-download.service';
import {
  NamadReviewRequest,
  NamadSnapshot,
  parseNamadReview,
  parseNamadSnapshot,
} from './namad-import.schema';
import { NamadImportService } from './namad-import.service';
import {
  NamadFilters,
  namadLocalities,
  namadRegions,
  parseNamadFilters,
} from './namad-source';

const snapshotPipe: PipeTransform<unknown, NamadSnapshot> = {
  transform: parseNamadSnapshot,
};
const reviewPipe: PipeTransform<unknown, NamadReviewRequest> = {
  transform: parseNamadReview,
};
const filtersPipe: PipeTransform<unknown, NamadFilters> = {
  transform: parseNamadFilters,
};

@Controller('hotels/admin/namad')
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles(Role.ADMIN)
export class NamadImportController {
  constructor(
    private readonly imports: NamadImportService,
    private readonly downloads: NamadDownloadService,
  ) {}

  @Get('regions')
  regions() {
    return namadRegions().catch(sourceUnavailable);
  }

  @Get('regions/:id/localities')
  localities(@Param('id', ParseIntPipe) id: number) {
    return namadLocalities(String(id)).catch(sourceUnavailable);
  }

  @Post('downloads')
  start(
    @Body(filtersPipe) filters: NamadFilters,
    @CurrentUser() user: UserEntity,
  ) {
    return this.downloads.start(filters, user.id);
  }

  @Get('downloads')
  downloadsHistory() {
    return this.downloads.recent();
  }

  @Get('downloads/:id/runs')
  downloadRuns(
    @Param('id', ParseIntPipe) id: number,
    @Query('before', new DefaultValuePipe(0), ParseIntPipe) before: number,
  ) {
    return this.imports.downloadRuns(id, before || undefined);
  }

  @Post('downloads/:id/retry')
  retryDownload(@Param('id', ParseIntPipe) id: number) {
    return this.downloads.retry(id);
  }

  @Post('preview')
  preview(@Body(snapshotPipe) snapshot: NamadSnapshot) {
    return this.imports.preview(snapshot);
  }

  @Post('runs')
  create(
    @Body(snapshotPipe) snapshot: NamadSnapshot,
    @CurrentUser() user: UserEntity,
  ) {
    return this.imports.create(snapshot, user.id);
  }

  @Get('runs')
  recent() {
    return this.imports.recent();
  }

  @Get('runs/:id')
  get(@Param('id', ParseIntPipe) id: number) {
    return this.imports.get(id);
  }

  @Patch('runs/:id/rows/:index')
  review(
    @Param('id', ParseIntPipe) id: number,
    @Param('index', ParseIntPipe) index: number,
    @Body(reviewPipe) decision: NamadReviewRequest,
    @CurrentUser() user: UserEntity,
  ) {
    return this.imports.review(id, index, decision, user.id);
  }

  @Post('runs/:id/confirm')
  confirm(@Param('id', ParseIntPipe) id: number) {
    return this.imports.confirm(id);
  }

  @Post('runs/:id/cancel')
  cancel(@Param('id', ParseIntPipe) id: number) {
    return this.imports.cancel(id);
  }

  @Post('runs/:id/retry')
  retry(@Param('id', ParseIntPipe) id: number) {
    return this.imports.confirm(id, true);
  }
}

function sourceUnavailable(): never {
  throw new ServiceUnavailableException('The Namad registry is unavailable.');
}
