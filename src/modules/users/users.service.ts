import {
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { In, Repository } from 'typeorm';
import { UserStatus, UserType } from 'src/shared/enums/user-type.enum';
import { RoleKey } from 'src/shared/constants/role-keys';
import { EncryptionHelper } from 'src/shared/helpers/encryption.helper';
import { PaginatedResponse } from 'src/shared/pagination/paginated-response';
import { paginateQuery } from 'src/shared/pagination/pagination.util';
import type { AuthenticatedUser } from '../auth/strategies/jwt.strategy';
import { User } from './entities/user.entity';
import { Role } from '../rbac/entities/role.entity';
import { CreateUserDto } from './dto/create-user.dto';
import { ListUsersQueryDto } from './dto/list-users-query.dto';
import { UpdateUserDto } from './dto/update-user.dto';

@Injectable()
export class UsersService {
  constructor(
    @InjectRepository(User) private readonly users: Repository<User>,
    @InjectRepository(Role) private readonly roles: Repository<Role>,
  ) {}

  async list(query: ListUsersQueryDto): Promise<PaginatedResponse<User>> {
    const qb = this.users
      .createQueryBuilder('user')
      .leftJoinAndSelect('user.roles', 'role')
      .orderBy('user.createdAt', query.order === 'ASC' ? 'ASC' : 'DESC');

    if (query.status)
      qb.andWhere('user.status = :status', { status: query.status });
    if (query.userType)
      qb.andWhere('user.userType = :userType', { userType: query.userType });
    if (query.search) {
      qb.andWhere('(user.email ILIKE :q OR user.fullName ILIKE :q)', {
        q: `%${query.search}%`,
      });
    }

    return paginateQuery(qb, query);
  }

  async findByIdOrThrow(id: string): Promise<User> {
    const user = await this.users.findOne({
      where: { id },
      relations: ['roles'],
    });
    if (!user) throw new NotFoundException('User not found');
    return user;
  }

  async create(dto: CreateUserDto, actor: AuthenticatedUser): Promise<User> {
    const userType = dto.userType ?? UserType.USER;
    const roles = await this.resolveRoles(dto.roleIds);
    this.assertMayGrant(actor, userType, roles);

    const email = dto.email.toLowerCase();
    if (await this.users.findOne({ where: { email }, withDeleted: true })) {
      throw new ConflictException('Email already in use');
    }

    const user = this.users.create({
      email,
      password: await EncryptionHelper.hashPassword(dto.password),
      fullName: dto.fullName,
      userType,
      status: UserStatus.ACTIVE,
      roles,
    });
    return this.users.save(user);
  }

  async update(
    id: string,
    dto: UpdateUserDto,
    actor: AuthenticatedUser,
  ): Promise<User> {
    const user = await this.findByIdOrThrow(id);
    this.assertMayManage(actor, user);

    if (dto.fullName !== undefined) user.fullName = dto.fullName;
    if (dto.userType !== undefined) user.userType = dto.userType;
    if (dto.status !== undefined) {
      if (user.id === actor.id && dto.status !== UserStatus.ACTIVE) {
        throw new ForbiddenException('You cannot disable your own account');
      }
      user.status = dto.status;
      user.disabledAt = dto.status === UserStatus.DISABLED ? new Date() : null;
    }
    if (dto.roleIds !== undefined) {
      user.roles = await this.resolveRoles(dto.roleIds);
    }
    this.assertMayGrant(actor, user.userType, user.roles ?? []);
    return this.users.save(user);
  }

  async remove(id: string, actor: AuthenticatedUser): Promise<void> {
    const user = await this.findByIdOrThrow(id);
    this.assertMayManage(actor, user);
    if (user.id === actor.id) {
      throw new ForbiddenException('You cannot delete your own account');
    }
    await this.users.softRemove(user);
  }

  /** Only a super admin may edit, disable or delete a super admin account. */
  private assertMayManage(actor: AuthenticatedUser, target: User): void {
    if (
      target.userType === UserType.SUPER_ADMIN &&
      actor.userType !== UserType.SUPER_ADMIN
    ) {
      throw new ForbiddenException(
        'Only a super admin can manage this account',
      );
    }
  }

  /**
   * Only a super admin may create a super admin or hand out the SUPER_ADMIN
   * role. Without this, anyone holding MANAGE_USERS could promote themselves.
   */
  private assertMayGrant(
    actor: AuthenticatedUser,
    userType: UserType,
    roles: Role[],
  ): void {
    if (actor.userType === UserType.SUPER_ADMIN) return;
    const grantsSuper =
      userType === UserType.SUPER_ADMIN ||
      roles.some((role) => role.code === (RoleKey.SUPER_ADMIN as string));
    if (grantsSuper) {
      throw new ForbiddenException('Only a super admin can grant super admin');
    }
  }

  private async resolveRoles(roleIds?: string[]): Promise<Role[]> {
    if (!roleIds || roleIds.length === 0) return [];
    const roles = await this.roles.find({ where: { id: In(roleIds) } });
    if (roles.length !== roleIds.length) {
      throw new NotFoundException('One or more roles were not found');
    }
    return roles;
  }
}
