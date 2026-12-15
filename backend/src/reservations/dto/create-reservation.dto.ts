
import {
  IsDateString,
  IsIn,
  IsOptional,
  IsString,
  Length,
  MaxLength,
  ValidateIf,
} from 'class-validator';

export class CreateReservationDto {
  @IsString()
  @Length(1, 150)
  event_name: string;

  @IsOptional()
  @IsString()
  @MaxLength(5000)
  reason?: string;

  @IsDateString()
  reservation_date: string;

  @IsString()
  start_time: string;

  @IsString()
  end_time: string;

  @IsIn(['Staff', 'Instructor', 'Organization'])
  requester_role: string;

  @ValidateIf((dto) => dto.requester_role === 'Organization')
  @IsString()
  @Length(1, 150)
  organization?: string;
}
