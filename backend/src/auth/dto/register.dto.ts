import { IsEmail, IsString, Length, MaxLength } from 'class-validator';
export class RegisterDto {
  @IsString() @Length(1, 100) first_name: string;
  @IsString() @Length(1, 100) last_name: string;
  @IsEmail() @MaxLength(150) email: string;
  @IsString() @Length(8, 72) password: string;
}
