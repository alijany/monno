import { IsOptional, IsString, IsUrl, MaxLength } from 'class-validator';

export class PublishImageDto {
  /**
   * Must be a public HTTPS URL to a JPEG — Meta's fetcher pulls the bytes itself,
   * so anything unreachable from Meta's network fails at container creation.
   */
  @IsUrl({ protocols: ['https'], require_protocol: true })
  imageUrl: string;

  @IsOptional()
  @IsString()
  @MaxLength(2200)
  caption?: string;
}
