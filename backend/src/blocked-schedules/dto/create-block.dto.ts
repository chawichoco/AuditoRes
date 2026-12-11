import { IsDateString, IsString, Length, MaxLength } from 'class-validator';
export class CreateBlockDto {
  @IsDateString() block_date: string;
  @IsString() start_time: string;
  @IsString() end_time: string;
  @IsString() @Length(1, 255) purpose: string;
}
