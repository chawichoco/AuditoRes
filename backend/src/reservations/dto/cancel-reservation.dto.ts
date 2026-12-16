import { IsString, MaxLength, MinLength } from 'class-validator';

export class CancelReservationDto {
  @IsString()
  @MinLength(3)
  @MaxLength(5000)
  cancellation_reason: string;
}
