import { ForbiddenException } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { getRepositoryToken } from '@nestjs/typeorm';
import { RoleKey } from 'src/shared/constants/role-keys';
import { UserStatus, UserType } from 'src/shared/enums/user-type.enum';
import type { AuthenticatedUser } from '../../auth/strategies/jwt.strategy';
import { Role } from '../../rbac/entities/role.entity';
import { User } from '../entities/user.entity';
import { UsersService } from '../users.service';

const actor = (userType: UserType, id = 'actor-1'): AuthenticatedUser => ({
  id,
  email: `${id}@example.com`,
  fullName: 'Actor',
  userType,
  status: UserStatus.ACTIVE,
  permissionCodes: [],
  roleIds: [],
});

describe('UsersService (privilege checks)', () => {
  const users = {
    findOne: jest.fn(),
    create: jest.fn((v: object) => ({ id: 'u-new', ...v })),
    save: jest.fn((v: unknown) => Promise.resolve(v)),
    softRemove: jest.fn(),
  };
  const roles = { find: jest.fn() };
  let service: UsersService;

  beforeEach(async () => {
    jest.clearAllMocks();
    const moduleRef = await Test.createTestingModule({
      providers: [
        UsersService,
        { provide: getRepositoryToken(User), useValue: users },
        { provide: getRepositoryToken(Role), useValue: roles },
      ],
    }).compile();
    service = moduleRef.get(UsersService);
  });

  const superRole = { id: 'r-super', code: RoleKey.SUPER_ADMIN } as Role;
  const input = {
    email: 'new@example.com',
    password: 'Passw0rd!',
    fullName: 'New',
  };

  it('blocks an admin from creating a super admin', async () => {
    users.findOne.mockResolvedValue(null);
    await expect(
      service.create(
        { ...input, userType: UserType.SUPER_ADMIN },
        actor(UserType.ADMIN),
      ),
    ).rejects.toBeInstanceOf(ForbiddenException);
    expect(users.save).not.toHaveBeenCalled();
  });

  it('blocks an admin from handing out the SUPER_ADMIN role', async () => {
    users.findOne.mockResolvedValue(null);
    roles.find.mockResolvedValue([superRole]);
    await expect(
      service.create({ ...input, roleIds: ['r-super'] }, actor(UserType.ADMIN)),
    ).rejects.toBeInstanceOf(ForbiddenException);
  });

  it('blocks an admin from promoting themselves', async () => {
    users.findOne.mockResolvedValue({
      id: 'actor-1',
      userType: UserType.ADMIN,
      roles: [],
    });
    roles.find.mockResolvedValue([superRole]);
    await expect(
      service.update(
        'actor-1',
        { roleIds: ['r-super'] },
        actor(UserType.ADMIN),
      ),
    ).rejects.toBeInstanceOf(ForbiddenException);
    expect(users.save).not.toHaveBeenCalled();
  });

  it('blocks an admin from editing or deleting a super admin', async () => {
    users.findOne.mockResolvedValue({
      id: 'u-super',
      userType: UserType.SUPER_ADMIN,
      roles: [],
    });
    await expect(
      service.update('u-super', { fullName: 'x' }, actor(UserType.ADMIN)),
    ).rejects.toBeInstanceOf(ForbiddenException);
    await expect(
      service.remove('u-super', actor(UserType.ADMIN)),
    ).rejects.toBeInstanceOf(ForbiddenException);
  });

  it('blocks disabling or deleting your own account', async () => {
    users.findOne.mockResolvedValue({
      id: 'actor-1',
      userType: UserType.SUPER_ADMIN,
      roles: [],
    });
    const me = actor(UserType.SUPER_ADMIN);
    await expect(
      service.update('actor-1', { status: UserStatus.DISABLED }, me),
    ).rejects.toBeInstanceOf(ForbiddenException);
    await expect(service.remove('actor-1', me)).rejects.toBeInstanceOf(
      ForbiddenException,
    );
  });

  it('lets a super admin create a super admin', async () => {
    users.findOne.mockResolvedValue(null);
    roles.find.mockResolvedValue([superRole]);
    await expect(
      service.create(
        { ...input, userType: UserType.SUPER_ADMIN, roleIds: ['r-super'] },
        actor(UserType.SUPER_ADMIN),
      ),
    ).resolves.toMatchObject({ userType: UserType.SUPER_ADMIN });
  });
});
