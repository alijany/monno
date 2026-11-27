import { EntityRepository } from '@mikro-orm/core';
import { EventEmitter2 } from '@nestjs/event-emitter';
import { Role } from 'src/roles/roles.constants';
import { InvitationStatus, RolesEntity } from 'src/roles/roles.entity';
import { RolesService } from 'src/roles/roles.service';
import { UserEntity } from './user.entity';
import { UserService } from './user.service';

describe('UserService platform access', () => {
  const persistAndFlush = jest.fn();
  const repository = {
    findOne: jest.fn(),
    create: jest.fn(),
    getEntityManager: jest.fn(() => ({ persistAndFlush })),
  };
  const roles = {
    create: jest.fn(),
    findOne: jest.fn(),
    count: jest.fn(),
    persistAndFlush: jest.fn(),
    remove: jest.fn(),
  };

  let service: UserService;

  beforeEach(() => {
    jest.clearAllMocks();
    service = new UserService(
      repository as unknown as EntityRepository<UserEntity>,
      roles as unknown as RolesService,
      {} as EventEmitter2,
    );
  });

  it('creates a new platform grant as active access', async () => {
    const user = { id: 22, phone: '+989121234567' } as UserEntity;
    const access = {
      id: 7,
      role: Role.ADMIN,
      invitationStatus: InvitationStatus.ACCEPTED,
    } as RolesEntity;
    repository.findOne.mockResolvedValue(null);
    repository.create.mockReturnValue(user);
    roles.create.mockResolvedValue(access);

    await expect(
      service.inviteUserByRole({ phone: '09121234567', role: Role.ADMIN }),
    ).resolves.toBe(access);

    expect(repository.create).toHaveBeenCalledWith({
      phone: '+989121234567',
      firstName: undefined,
      lastName: undefined,
    });
    expect(roles.create).toHaveBeenCalledWith({
      user,
      role: Role.ADMIN,
      invitationStatus: InvitationStatus.ACCEPTED,
    });
  });

  it('grants access to a normalized email identity', async () => {
    const user = { id: 26, email: 'person@example.com' } as UserEntity;
    repository.findOne.mockResolvedValue(null);
    repository.create.mockReturnValue(user);
    roles.create.mockResolvedValue({ user });

    await service.inviteUserByRole({
      email: ' Person@Example.com ',
      role: Role.ADMIN,
    });

    expect(repository.findOne).toHaveBeenCalledWith(
      { email: 'person@example.com' },
      expect.anything(),
    );
    expect(repository.create).toHaveBeenCalledWith({
      email: 'person@example.com',
      firstName: undefined,
      lastName: undefined,
    });
    expect(roles.create).toHaveBeenCalledWith({
      user,
      role: Role.ADMIN,
      invitationStatus: InvitationStatus.ACCEPTED,
    });
  });

  it('rejects missing or multiple identities', async () => {
    await expect(service.inviteUserByRole({})).rejects.toMatchObject({
      status: 400,
    });
    await expect(
      service.inviteUserByRole({
        phone: '+989121234567',
        email: 'person@example.com',
      }),
    ).rejects.toMatchObject({ status: 400 });
    expect(repository.findOne).not.toHaveBeenCalled();
  });

  it('activates a legacy pending platform grant in place', async () => {
    const pendingAccess = {
      id: 8,
      role: Role.USER,
      agency: undefined,
      invitationStatus: InvitationStatus.PENDING,
    } as RolesEntity;
    const user = {
      id: 23,
      roles: { getItems: () => [pendingAccess] },
    } as unknown as UserEntity;
    repository.findOne.mockResolvedValue(user);

    await expect(
      service.inviteUserByRole({ phone: '09121234567', role: Role.USER }),
    ).resolves.toBe(pendingAccess);

    expect(pendingAccess.invitationStatus).toBe(InvitationStatus.ACCEPTED);
    expect(roles.persistAndFlush).toHaveBeenCalledWith(pendingAccess);
    expect(roles.create).not.toHaveBeenCalled();
  });

  it('refuses to remove the current administrator access', async () => {
    roles.findOne.mockResolvedValue({
      id: 9,
      role: Role.ADMIN,
      user: { id: 24 },
      invitationStatus: InvitationStatus.ACCEPTED,
    });

    await expect(service.removePlatformRole(9, 24)).rejects.toMatchObject({
      status: 403,
    });
    expect(roles.remove).not.toHaveBeenCalled();
  });

  it('removes one platform role without deleting the user', async () => {
    const access = {
      id: 10,
      role: Role.USER,
      user: { id: 25 },
      invitationStatus: InvitationStatus.ACCEPTED,
    } as RolesEntity;
    roles.findOne.mockResolvedValue(access);

    await service.removePlatformRole(10, 24);

    expect(roles.remove).toHaveBeenCalledWith(access);
  });

  it('refuses to remove the final active administrator', async () => {
    roles.findOne.mockResolvedValue({
      id: 11,
      role: Role.ADMIN,
      user: { id: 25 },
      invitationStatus: InvitationStatus.ACCEPTED,
    });
    roles.count.mockResolvedValue(1);

    await expect(service.removePlatformRole(11, 24)).rejects.toMatchObject({
      status: 409,
    });
    expect(roles.remove).not.toHaveBeenCalled();
  });
});
