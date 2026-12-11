import { IsDateString, IsOptional, IsString, Length, MaxLength } from 'class-validator';
export class UpdateReservationDto {
  @IsOptional() @IsString() @Length(1, 150) event_name?: string;
  @IsOptional() @IsString() @MaxLength(5000) reason?: string;
  @IsOptional() @IsDateString() reservation_date?: string;
  @IsOptional() @IsString() start_time?: string;
  @IsOptional() @IsString() end_time?: string;
}
