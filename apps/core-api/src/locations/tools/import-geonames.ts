/**
 * GeoNames import from a shell: the same importer, run record and exclusion as
 * the dashboard's Cities page (docs/engine/locations.md §Import pipeline).
 * Must be run deliberately — never wired into `onModuleInit`, since
 * `MigrationService` only ever diffs schema DDL, not data (see the doc for why).
 *
 * Usage (from apps/core-api, DB and Redis up):
 *   pnpm exec ts-node -r tsconfig-paths/register \
 *     src/locations/tools/import-geonames.ts [--country=IR]
 *
 * `--country=XX` restricts what is stored to one ISO2 country; the downloads
 * are the same shared files either way.
 */
import { NestFactory } from '@nestjs/core';
import { AppModule } from 'src/app.module';
import { LocationImportService } from '../location-import.service';
import {
  LocationImportStatus,
  LocationImportTrigger,
} from '../locations.constants';

async function main(): Promise<void> {
  const countryIso2 = parseCountryArg(process.argv.slice(2));
  if (countryIso2) console.log(`Restricting import to country=${countryIso2}`);

  const app = await NestFactory.createApplicationContext(AppModule, {
    logger: ['warn', 'error'],
  });
  const imports = app.get(LocationImportService);

  const { run, created } = await imports.claim({
    trigger: LocationImportTrigger.CLI,
    countryIso2,
  });
  if (!created) {
    console.error(
      `Import ${run.id} is already ${run.status}; nothing was started.`,
    );
    process.exit(1);
  }

  const finished = await imports.execute(run.id, (stage) =>
    console.log(`Importing ${stage}...`),
  );
  console.log(`Import ${finished.id} ${finished.status}`, finished.counts);
  if (finished.failure) console.error(`Reason: ${finished.failure}`);

  await app.close();
  process.exit(finished.status === LocationImportStatus.SUCCEEDED ? 0 : 1);
}

function parseCountryArg(argv: string[]): string | undefined {
  const arg = argv.find((a) => a.startsWith('--country='));
  if (!arg) return undefined;
  const iso2 = arg.split('=')[1].toUpperCase();
  if (!/^[A-Z]{2}$/.test(iso2)) throw new Error(`Not an ISO2 code: "${iso2}"`);
  return iso2;
}

void main().catch((err) => {
  console.error(err);
  process.exit(1);
});
