import { IsBoolean, IsNotEmpty, IsString, MaxLength } from 'class-validator';

/** ~200 upstreams of typical length; a paste larger than this is a mistake. */
const MAX_SUBSCRIPTION_CHARS = 200_000;

export class ImportProxyUrisDto {
  /**
   * Raw subscription text, one URI per line.
   *
   * Validated with `validationPipes`, never `formPipes`: numeral normalisation
   * would rewrite digits inside a base64 credential and silently corrupt every
   * Shadowsocks line.
   */
  @IsString()
  @IsNotEmpty()
  @MaxLength(MAX_SUBSCRIPTION_CHARS)
  uris: string;
}

export class UpdateProxyUpstreamDto {
  @IsBoolean()
  enabled: boolean;
}
