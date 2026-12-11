import { IsOptional, IsString, MaxLength } from 'class-validator';
export class RejectReservationDto {
  @IsOptional() @IsString() @MaxLength(5000) rejection_reason?: string;
}
