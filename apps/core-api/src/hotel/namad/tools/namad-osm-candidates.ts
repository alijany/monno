import { createReadStream } from 'node:fs';
import { createInterface } from 'node:readline';
import { normalizeLocationName } from 'src/locations/locations.util.normalize';
import type { AdminHotelDetail } from '../../dtos/hotel-admin.dto';
import { normalizeHotelName } from '../../hotel.util.normalize';
import { distanceKm } from '../namad-import.planner';
import { NamadImportRow } from '../namad-import.types';

type Tags = Record<string, string>;
interface OsmFeature {
  properties?: Tags;
  geometry?: { type: string; coordinates: unknown[] };
}

/** Search a local osmium GeoJSON sequence for candidates an operator can compare. */
export async function findOsmCandidates(
  file: string,
  rows: NamadImportRow[],
  getHotel: (id: number) => Promise<AdminHotelDetail>,
) {
  const targets = await Promise.all(
    rows
      .filter(
        (row) =>
          row.city &&
          row.official &&
          (!row.point ||
            row.reasons.some((reason) => reason.startsWith('pin_'))) &&
          (row.appliedHotelId ||
            !row.reasons.some((reason) =>
              /^(country|province|locality|city|county|mapped_city|existing_city)_/.test(
                reason,
              ),
            )),
      )
      .map(async (row) => {
        const hotelId = row.appliedHotelId ?? row.hotel?.id;
        const hotel = hotelId ? await getHotel(hotelId) : undefined;
        const source = row.official.row;
        const names = [
          source.title,
          source.titleEn,
          hotel?.name,
          hotel?.nameFa,
          hotel?.nameEn,
          ...(hotel?.aliases.map(({ name }) => name) ?? []),
        ];
        return {
          row,
          names: new Set(names.map(normalizeHotelName).filter(Boolean)),
          source,
        };
      }),
  );
  const candidates = [];
  const lines = createInterface({
    input: createReadStream(file),
    crlfDelay: Infinity,
  });
  for await (const line of lines) {
    if (!line.trim()) continue;
    const feature = JSON.parse(line.replace(/^\u001e/, '')) as OsmFeature;
    const tags = feature.properties;
    const geometry = feature.geometry;
    const id = Number(tags?.['@id']);
    const osmType = tags?.['@type'];
    if (
      !geometry ||
      tags?.tourism !== 'hotel' ||
      !Number.isSafeInteger(id) ||
      id < 1 ||
      !['node', 'way', 'relation'].includes(osmType)
    )
      continue;
    const point = pointFrom(geometry);
    if (!point) continue;

    const aliases = [
      'name',
      'name:fa',
      'name:en',
      'alt_name',
      'alt_name:fa',
      'alt_name:en',
    ]
      .flatMap((key) => tags[key]?.split(';') ?? [])
      .map(normalizeHotelName)
      .filter(Boolean);
    for (const { row, names, source } of targets) {
      if (
        distanceKm(row.city, point) > 30 ||
        !aliases.some((name) => names.has(name))
      )
        continue;
      const address =
        tags['addr:full'] ??
        [tags['addr:city'], tags['addr:street'], tags['addr:housenumber']]
          .filter(Boolean)
          .join(' ');
      const phone = tags['contact:phone'] ?? tags.phone;
      const website = tags['contact:website'] ?? tags.website;
      candidates.push({
        index: row.index,
        code: row.code,
        locality: row.city.nameEn,
        name: tags.name,
        reference: `https://www.openstreetmap.org/${osmType}/${id}`,
        precision: geometry.type === 'Point' ? 'property' : 'footprint',
        ...point,
        namad: {
          address: source.addr,
          phone: source.tel,
          website: source.webSite,
        },
        osm: { address, phone, website },
        matches: {
          address: matchesAddress(source.addr, tags),
          phone: matchesPhone(source.tel, phone),
          website:
            !!host(source.webSite) && host(source.webSite) === host(website),
        },
      });
    }
  }
  return { attribution: '© OpenStreetMap contributors (ODbL)', candidates };
}

function pointFrom({ type, coordinates }: OsmFeature['geometry']) {
  // An outer boundary vertex is on the footprint, with no implied entrance.
  const pair =
    type === 'Point'
      ? coordinates
      : type === 'Polygon'
      ? coordinates[0]?.[0]
      : type === 'MultiPolygon'
      ? coordinates[0]?.[0]?.[0]
      : undefined;
  if (!Array.isArray(pair)) return undefined;
  const [longitude, latitude] = pair as number[];
  return Number.isFinite(latitude) &&
    Math.abs(latitude) <= 90 &&
    Number.isFinite(longitude) &&
    Math.abs(longitude) <= 180
    ? { latitude, longitude }
    : undefined;
}

function matchesAddress(address: string | null | undefined, tags: Tags) {
  const source = normalizeLocationName(address);
  const street = normalizeLocationName(
    tags['addr:street'] ?? tags['addr:full'],
  );
  return street.length >= 5 && source.includes(street);
}

function matchesPhone(left?: string | null, right?: string) {
  const digits = (value?: string | null) =>
    normalizeLocationName(value).replace(/\D/g, '');
  const a = digits(left);
  const b = digits(right);
  return a.length >= 7 && b.length >= 7 && (a.endsWith(b) || b.endsWith(a));
}

function host(value?: string | null) {
  if (!value) return undefined;
  try {
    return new URL(
      value.includes('://') ? value : `https://${value}`,
    ).hostname.replace(/^www\./, '');
  } catch {
    return undefined;
  }
}
