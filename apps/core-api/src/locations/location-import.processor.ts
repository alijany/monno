import { Process, Processor } from '@nestjs/bull';
import { Job } from 'bull';
import {
  LocationImportPayload,
  LocationImportService,
} from './location-import.service';
import { LOCATION_IMPORTS_QUEUE } from './locations.constants';

/** Runs dashboard-requested imports; the CLI executes its own run in-process. */
@Processor(LOCATION_IMPORTS_QUEUE)
export class LocationImportProcessor {
  constructor(private readonly imports: LocationImportService) {}

  @Process()
  async handle(job: Job<LocationImportPayload>): Promise<void> {
    await this.imports.execute(job.data.runId);
  }
}
