import type { LogicalDate } from '../types';
import type {
  CalendarCategoryKey,
  UnifiedCalendarItemInput,
} from './calendar';
import type {
  InaraAreaKey,
  InaraTaskPriority,
  InaraTaskRecurrence,
  InaraTaskStatus,
  ShoppingCategoryKey,
} from './inara';

export interface HouseholdMemberDto {
  id: string;
  username: string;
  displayName: string;
  role: string;
}

export interface InaraTaskDto {
  id: string;
  title: string;
  description: string;
  area: InaraAreaKey;
  status: InaraTaskStatus;
  priority: InaraTaskPriority;
  dueDate: string | null;
  recurrence: InaraTaskRecurrence;
  assignedToUserId: string | null;
  assignedToName: string | null;
  createdByUserId: string;
  completedByUserId: string | null;
  completedAt: string | null;
  habitEventId: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface InaraShoppingItemDto {
  id: string;
  name: string;
  category: ShoppingCategoryKey;
  quantity: string;
  isChecked: boolean;
  isRecurring: boolean;
  addedByUserId: string;
  checkedByUserId: string | null;
  updatedAt: string;
  createdAt: string;
}

export interface InaraNoteDto {
  id: string;
  title: string;
  body: string;
  pinned: boolean;
  authorUserId: string;
  authorName: string;
  createdAt: string;
  updatedAt: string;
}

import type {
  AvailabilityScheduleInput,
  TimeOffInput,
  UserAvailabilityEvaluation,
} from '../calendar/availabilityEngine';
import type {
  CalendarCategoryColorToken,
  ExpandedRecurringOccurrence,
  RecurrenceType,
} from '../calendar/recurrence';

export interface HouseholdMemberAvailabilityDto {
  userId: string;
  username: string;
  displayName: string;
  role: string;
  availability: UserAvailabilityEvaluation;
}

export interface InaraOverviewResponse {
  ok: true;
  logicalToday: LogicalDate;
  currentUserId: string;
  members: HouseholdMemberDto[];
  householdAvailability?: HouseholdMemberAvailabilityDto[];
  tasks: InaraTaskDto[];
  shoppingItems: InaraShoppingItemDto[];
  notes: InaraNoteDto[];
}

export interface CalendarEventDto {
  id: string;
  title: string;
  eventDate: LogicalDate;
  startTime: string | null;
  category: CalendarCategoryKey;
  notes: string;
  isHousehold: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface CalendarCategoryDto {
  id: string;
  name: string;
  colorToken: CalendarCategoryColorToken;
  createdAt?: string;
  updatedAt?: string;
}

export interface CalendarExternalEventDto {
  id: string;
  externalUid: string;
  title: string;
  eventDate: string;
  startTime: string | null;
  endTime: string | null;
  isAllDay: boolean;
  blocksInara: boolean;
}

export interface CalendarRecurringDefinitionDto {
  id: string;
  title: string;
  categoryId: string | null;
  categoryName: string | null;
  categoryColor: CalendarCategoryColorToken;
  startDate: string;
  endDate: string | null;
  startTime: string | null;
  endTime: string | null;
  recurrenceType: RecurrenceType;
  recurrenceDays: number[];
  recurrenceDayOfMonth: number | null;
  isActionable: boolean;
  blocksInara: boolean;
  isHousehold: boolean;
  notes: string;
}

export interface CalendarMonthResponse {
  ok: true;
  month: string;
  from?: string;
  to?: string;
  logicalToday: LogicalDate;
  items: UnifiedCalendarItemInput[];
  recurringOccurrences?: ExpandedRecurringOccurrence[];
  recurringDefinitions?: CalendarRecurringDefinitionDto[];
  schedules?: AvailabilityScheduleInput[];
  timeOff?: TimeOffInput[];
  categories?: CalendarCategoryDto[];
  externalEvents?: CalendarExternalEventDto[];
  dayStatusMap?: Record<string, 'ideal' | 'floor' | 'protected_time_off'>;
}
