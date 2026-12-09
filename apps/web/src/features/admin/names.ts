// How roles and statuses are written on screen.
import type { Role, Status } from '@hs-ssom/shared';

export const ROLE_NAMES: Record<Role, string> = {
  guest: 'Guest',
  student: 'Student',
  teacher: 'Teacher',
  administrator: 'Administrator',
  support: 'Support',
};

export const STATUS_NAMES: Record<Status, string> = {
  new: 'New',
  waiting: 'Waiting',
  approved: 'Approved',
  declined: 'Declined',
  suspended: 'Suspended',
};
