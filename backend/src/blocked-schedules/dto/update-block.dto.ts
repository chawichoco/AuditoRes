import { IsDateString, IsOptional, IsString, Length } from 'class-validator';
export class UpdateBlockDto {
  @IsOptional() @IsDateString() block_date?: string;
  @IsOptional() @IsString() start_time?: string;
  @IsOptional() @IsString() end_time?: string;
  @IsOptional() @IsString() @Length(1, 255) purpose?: string;
}
