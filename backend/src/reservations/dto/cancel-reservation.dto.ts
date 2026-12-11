import { IsOptional, IsString, MaxLength } from 'class-validator';
export class CancelReservationDto {
  @IsOptional() @IsString() @MaxLength(5000) cancellation_reason?: string;
}
