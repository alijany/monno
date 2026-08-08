/**
 * Backfill structured destinations onto tours that predate resolution
 * (docs/engine/tour-destination-resolution.md §7).
 *
 * Dry-run by default — it reports what *would* change and writes nothing until
 * `--apply` is passed. Re-runnable: resolution is a pure function of the
 * destination text and the alias table, so running it twice is a no-op.
 *
 * Usage (from apps/core-api, DB up, after `pnpm locations:import`):
 *   pnpm --filter core-api tours:resolve-destinations [--apply] [--all]
 *
 * By default only tours that have never been resolved (PENDING) are visited.
 * `--all` re-resolves every tour — use it after growing the alias table or
 * changing the normalizer, when previously-unmatched text may now resolve.
 *
 * Sequencing note: some destination values in the DB are known to be wrong
 * (docs/e1-state.md — a کشمیر tour stored as "عمان"). Those surface here as
 * AMBIGUOUS/UNMATCHED, which is the point: the flag is the finding. Fix the
 * tukansafir/mahbantour recipes first if you want the backfill to be final.
 */
import { MikroORM, RequestContext } from '@mikro-orm/core';
import { NestFactory } from '@nestjs/core';
import { AppModule } from 'src/app.module';
import {
  LocationResolutionStatus,
  LocationResolverService,
} from 'src/locations/locations.resolver.service';
import { TourLocationResolution } from '../tour.constants';
import { TourEntity } from '../tour.entity';
import { computeTourFingerprint } from '../tour.fingerprint';

const BATCH_SIZE = 500;

async function main(): Promise<void> {
  const argv = process.argv.slice(2);
  const apply = argv.includes('--apply');
  const all = argv.includes('--all');

  const app = await NestFactory.createApplicationContext(AppModule, {
    logger: ['warn', 'error'],
  });
  const orm = app.get(MikroORM);
  const resolver = app.get(LocationResolverService);

  const where = all
    ? { destination: { $ne: null } }
    : {
        destination: { $ne: null },
        destinationResolution: TourLocationResolution.PENDING,
      };

  const counts = { resolved: 0, ambiguous: 0, unmatched: 0 };
  const samples: string[] = [];
  let processed = 0;

  await RequestContext.create(orm.em, async () => {
    const em = orm.em;
    for (let offset = 0; ; offset += BATCH_SIZE) {
      const tours = await em.find(TourEntity, where, {
        limit: BATCH_SIZE,
        offset,
        orderBy: { id: 'ASC' },
      });
      if (!tours.length) break;

      for (const tour of tours) {
        processed += 1;
        const result = await resolver.resolve(tour.destination);

        switch (result.status) {
          case LocationResolutionStatus.RESOLVED:
            counts.resolved += 1;
            tour.destinationCity = result.city;
            tour.destinationCountry = result.country;
            tour.destinationResolution = TourLocationResolution.RESOLVED;
            tour.destinationResolutionCandidates = undefined;
            break;
          case LocationResolutionStatus.AMBIGUOUS:
            counts.ambiguous += 1;
            tour.destinationCity = undefined;
            tour.destinationCountry = undefined;
            tour.destinationResolution = TourLocationResolution.AMBIGUOUS;
            tour.destinationResolutionCandidates = result.candidates;
            if (samples.length < 10) {
              samples.push(
                `  ambiguous: ${JSON.stringify(
                  tour.destination,
                )} -> ${result.candidates
                  .map((c) => `${c.kind}:${c.name}`)
                  .join(' | ')}`,
              );
            }
            break;
          default:
            counts.unmatched += 1;
            tour.destinationCity = undefined;
            tour.destinationCountry = undefined;
            tour.destinationResolution = TourLocationResolution.UNMATCHED;
            tour.destinationResolutionCandidates = undefined;
            if (samples.length < 10) {
              samples.push(`  unmatched: ${JSON.stringify(tour.destination)}`);
            }
        }

        // The destination key feeds cross-agency dedup, so every touched tour
        // needs its fingerprint recomputed (§5).
        tour.fingerprint = computeTourFingerprint(tour);
      }

      if (apply) await em.flush();
      else em.clear();
    }
  });

  console.log(`${apply ? 'Applied' : 'Dry run'} over ${processed} tours:`);
  console.log(`  resolved:  ${counts.resolved}`);
  console.log(`  ambiguous: ${counts.ambiguous}`);
  console.log(`  unmatched: ${counts.unmatched}`);
  if (samples.length) {
    console.log('\nsamples needing review:');
    for (const sample of samples) console.log(sample);
  }
  if (!apply) console.log('\nNothing written — re-run with --apply.');

  await app.close();
  process.exit(0);
}

void main().catch((err) => {
  console.error(err);
  process.exit(1);
});
