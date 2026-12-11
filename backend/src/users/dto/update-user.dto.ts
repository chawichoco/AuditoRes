import { IsBoolean, IsInt, IsOptional, Min, IsIn } from 'class-validator';
export class UpdateUserDto {
  @IsOptional() @IsInt() @Min(1) role_id?: number;
  @IsOptional() @IsBoolean() is_active?: boolean;
  @IsOptional() @IsIn(['PENDING', 'APPROVED', 'REJECTED']) account_status?: 'PENDING' | 'APPROVED' | 'REJECTED';
}
