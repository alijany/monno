import { IsOptional, IsString } from 'class-validator';

export class SubmitTaskDto {
  @IsString()
  prompt: string;

  @IsOptional()
  @IsString()
  model?: string;
}
