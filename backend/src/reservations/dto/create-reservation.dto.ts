import { IsDateString, IsOptional, IsString, Length, MaxLength } from 'class-validator';
export class CreateReservationDto {
  @IsString() @Length(1, 150) event_name: string;
  @IsOptional() @IsString() @MaxLength(5000) reason?: string;
  @IsDateString() reservation_date: string;
  @IsString() start_time: string;
  @IsString() end_time: string;
}
